import { randomUUID } from "node:crypto";
import { prisma } from "@/server/db/client";
import {
  calculateLineAmount,
  calculateOutstandingBalance,
  calculateAdditionalBreakfast,
} from "@/features/folios/calculation";

export class FolioUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FolioUnavailableError";
  }
}

export async function ensureReservationFolio(
  reservationReference: string,
  actorUserId?: string,
) {
  const reservation = await prisma.reservation.findUnique({
    where: { reference: reservationReference.trim().toUpperCase() },
    select: {
      id: true,
      currency: true,
      folio: { select: { id: true } },
      rooms: {
        select: {
          roomTypeName: true,
          nightlyRate: true,
          nightAllocations: { select: { stayDate: true } },
        },
      },
    },
  });
  if (!reservation) {
    throw new FolioUnavailableError("Reservation was not found.");
  }
  if (reservation.folio) {
    return reservation.folio.id;
  }

  return prisma.$transaction(async (transaction) => {
    const folio = await transaction.guestFolio.upsert({
      where: { reservationId: reservation.id },
      create: {
        id: randomUUID(),
        reservationId: reservation.id,
        currency: reservation.currency,
      },
      update: {},
    });
    const allocations = reservation.rooms.flatMap((room) =>
      room.nightAllocations.map((allocation) => ({
        id: randomUUID(),
        folioId: folio.id,
        type: "ROOM" as const,
        description: `${room.roomTypeName} room charge`,
        serviceDate: allocation.stayDate,
        quantity: 1,
        unitAmount: room.nightlyRate,
        amount: room.nightlyRate,
        status: "POSTED" as const,
        actorUserId: actorUserId ?? null,
      })),
    );
    if (allocations.length) {
      await transaction.guestFolioCharge.createMany({ data: allocations });
    }
    await transaction.guestFolioAuditLog.create({
      data: {
        folioId: folio.id,
        actorUserId: actorUserId ?? null,
        action: "FOLIO_OPENED",
        detail: "Reservation folio and room charges initialized.",
      },
    });
    return folio.id;
  });
}

export async function addFolioCharge(input: {
  reservationReference: string;
  type: "ADDITIONAL_BREAKFAST" | "ADDITIONAL_SERVICE" | "ADJUSTMENT";
  description: string;
  serviceDate: string;
  quantity: number;
  unitAmount: number;
  actorUserId: string;
}) {
  if (!input.description.trim()) {
    throw new FolioUnavailableError("Provide a folio charge description.");
  }
  let quantity = input.quantity;
  let unitAmount = input.unitAmount;
  let amount: number;
  if (input.type === "ADDITIONAL_BREAKFAST") {
    const reservation = await prisma.reservation.findUnique({
      where: { reference: input.reservationReference.trim().toUpperCase() },
      select: {
        nights: true,
        rooms: {
          select: {
            guestCount: true,
            roomType: { select: { additionalBreakfastPrice: true } },
          },
        },
      },
    });
    if (!reservation) {
      throw new FolioUnavailableError("Reservation was not found.");
    }
    const configuredPrice = reservation.rooms
      .map((room) => room.roomType.additionalBreakfastPrice)
      .find((price) => price !== null);
    if (configuredPrice === null || configuredPrice === undefined) {
      throw new FolioUnavailableError(
        "Additional breakfast price is not configured.",
      );
    }
    unitAmount = Number(configuredPrice);
    quantity = 1;
    amount = calculateAdditionalBreakfast({
      nights: reservation.nights,
      rooms: reservation.rooms.length,
      guestCount: reservation.rooms.reduce(
        (sum, room) => sum + room.guestCount,
        0,
      ),
      unitAmount,
    });
  } else {
    amount = calculateLineAmount(quantity, unitAmount);
  }
  const folioId = await ensureReservationFolio(
    input.reservationReference,
    input.actorUserId,
  );

  return prisma.$transaction(async (transaction) => {
    const folio = await transaction.guestFolio.findUnique({
      where: { id: folioId },
      select: { id: true, status: true },
    });
    if (!folio || folio.status !== "OPEN") {
      throw new FolioUnavailableError("The reservation folio is not open.");
    }
    const charge = await transaction.guestFolioCharge.create({
      data: {
        id: randomUUID(),
        folioId,
        type: input.type,
        description: input.description.trim(),
        serviceDate: new Date(`${input.serviceDate}T00:00:00.000Z`),
        quantity,
        unitAmount: BigInt(unitAmount),
        amount: BigInt(amount),
        status: "POSTED",
        actorUserId: input.actorUserId,
      },
    });
    await transaction.guestFolioAuditLog.create({
      data: {
        folioId,
        actorUserId: input.actorUserId,
        action: "FOLIO_CHARGE_POSTED",
        detail: `${input.type}; ${input.description.trim()}; amount ${amount}.`,
      },
    });
    return {
      id: charge.id,
      type: charge.type,
      amount,
      serviceDate: input.serviceDate,
    };
  });
}

export async function allocatePaidPaymentToFolio(input: {
  reservationReference: string;
  paymentId: string;
  amount: number;
  actorUserId: string | null;
  externalReference?: string;
}) {
  if (!Number.isSafeInteger(input.amount) || input.amount < 0) {
    throw new FolioUnavailableError("Payment allocation amount is invalid.");
  }
  const folioId = await ensureReservationFolio(
    input.reservationReference,
    input.actorUserId ?? undefined,
  );
  await prisma.guestFolioPaymentAllocation.create({
    data: {
      id: randomUUID(),
      folioId,
      paymentId: input.paymentId,
      amount: BigInt(input.amount),
      actorUserId: input.actorUserId,
      externalReference: input.externalReference ?? null,
    },
  });
  await prisma.guestFolioAuditLog.create({
    data: {
      folioId,
      actorUserId: input.actorUserId,
      action: "FOLIO_PAYMENT_ALLOCATED",
      detail: `Paid payment allocated to folio: ${input.amount}.`,
    },
  });
}

export async function getFolioSummary(reservationReference: string) {
  const folioId = await ensureReservationFolio(reservationReference);
  const folio = await prisma.guestFolio.findUnique({
    where: { id: folioId },
    select: {
      id: true,
      status: true,
      currency: true,
      charges: {
        where: { status: "POSTED" },
        select: {
          id: true,
          type: true,
          description: true,
          serviceDate: true,
          quantity: true,
          unitAmount: true,
          amount: true,
        },
      },
      allocations: {
        select: {
          amount: true,
          externalReference: true,
          payment: { select: { status: true } },
        },
      },
      reservation: {
        select: {
          refunds: {
            where: { status: "COMPLETED" },
            select: { amount: true },
          },
        },
      },
    },
  });
  if (!folio) {
    throw new FolioUnavailableError("Folio was not found.");
  }
  const charges = folio.charges.reduce(
    (sum, charge) => sum + charge.amount,
    0n,
  );
  const paidAllocations = folio.allocations
    .filter((allocation) => allocation.payment.status === "PAID")
    .reduce((sum, allocation) => sum + allocation.amount, 0n);
  const completedRefunds = folio.reservation.refunds.reduce(
    (sum, refund) => sum + refund.amount,
    0n,
  );
  const outstanding = calculateOutstandingBalance({
    charges: Number(charges),
    paidAllocations: Number(paidAllocations),
    completedRefunds: Number(completedRefunds),
  });
  return {
    status: folio.status,
    currency: folio.currency,
    charges: folio.charges.map((charge) => ({
      ...charge,
      unitAmount: Number(charge.unitAmount),
      amount: Number(charge.amount),
      serviceDate: charge.serviceDate.toISOString().slice(0, 10),
    })),
    paidAllocations: Number(paidAllocations),
    completedRefunds: Number(completedRefunds),
    totalCharges: Number(charges),
    outstandingBalance: outstanding,
  };
}
