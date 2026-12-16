import { createHash, createHmac, randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { activateTestDatabase } from "@/server/db/test-database";

const fixtureRoomTypeIds = new Set<string>();
const fixturePlannedRooms = new Map<string, Set<string>>();
const fixtureRateLimitKeyHashes = new Set<string>();
const integrationAuthSecret = `integration-test-only-${"x".repeat(32)}`;

const dates = {
  checkIn: "2027-04-10",
  checkOut: "2027-04-12",
};
const testNow = new Date("2026-12-04T04:00:00.000Z");
let prisma: PrismaClient | undefined;
let searchAvailability: typeof import("./availability").searchAvailability;
let expirePendingReservation: typeof import("./expiry").expirePendingReservation;
let blockPhysicalRoomNight: typeof import("./inventory").blockPhysicalRoomNight;
let removePhysicalRoomNightBlock: typeof import("./inventory").removePhysicalRoomNightBlock;
let InventoryUnavailableError: typeof import("./inventory").InventoryUnavailableError;
let createReservation: typeof import("./service").createReservation;
let InvalidReservationInputError: typeof import("./service").InvalidReservationInputError;
let consumePublicBookingAttempt: typeof import("./rate-limit").consumePublicBookingAttempt;
let processMidtransWebhook: typeof import("@/server/payments/service").processMidtransWebhook;
let requestGuestOtp: typeof import("@/server/guest/otp").requestGuestOtp;
let verifyGuestOtp: typeof import("@/server/guest/otp").verifyGuestOtp;
let assignPhysicalRoom: typeof import("@/server/operations/room-service").assignPhysicalRoom;
let checkInReservation: typeof import("@/server/operations/lifecycle-service").checkInReservation;
let checkOutReservation: typeof import("@/server/operations/lifecycle-service").checkOutReservation;
let bulkGenerateHotelRooms: typeof import("@/server/operations/room-service").bulkGenerateHotelRooms;
let transitionHousekeepingTask: typeof import("@/server/operations/hotel-service").transitionHousekeepingTask;
let createMaintenanceReport: typeof import("@/server/operations/hotel-service").createMaintenanceReport;
let resolveMaintenanceReport: typeof import("@/server/operations/hotel-service").resolveMaintenanceReport;
let ensureReservationFolio: typeof import("@/server/folios/service").ensureReservationFolio;
let addFolioCharge: typeof import("@/server/folios/service").addFolioCharge;
let allocatePaidPaymentToFolio: typeof import("@/server/folios/service").allocatePaidPaymentToFolio;
let getFolioSummary: typeof import("@/server/folios/service").getFolioSummary;
let getManagementSummary: typeof import("@/server/reports/service").getManagementSummary;

describe("MySQL reservation engine integration", () => {
  beforeAll(async () => {
    activateTestDatabase();
    vi.stubEnv("BETTER_AUTH_SECRET", integrationAuthSecret);
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    const [database, availability, expiry, inventory, service, rateLimit, paymentService, guestOtp, roomOperations, lifecycleOperations, folioService, hotelOperations, reports] =
      await Promise.all([
        import("@/server/db/client"),
        import("./availability"),
        import("./expiry"),
        import("./inventory"),
        import("./service"),
        import("./rate-limit"),
        import("@/server/payments/service"),
        import("@/server/guest/otp"),
        import("@/server/operations/room-service"),
        import("@/server/operations/lifecycle-service"),
        import("@/server/folios/service"),
        import("@/server/operations/hotel-service"),
        import("@/server/reports/service"),
      ]);
    prisma = database.prisma;
    searchAvailability = availability.searchAvailability;
    expirePendingReservation = expiry.expirePendingReservation;
    blockPhysicalRoomNight = inventory.blockPhysicalRoomNight;
    removePhysicalRoomNightBlock = inventory.removePhysicalRoomNightBlock;
    InventoryUnavailableError = inventory.InventoryUnavailableError;
    createReservation = service.createReservation;
    InvalidReservationInputError = service.InvalidReservationInputError;
    consumePublicBookingAttempt = rateLimit.consumePublicBookingAttempt;
    processMidtransWebhook = paymentService.processMidtransWebhook;
    requestGuestOtp = guestOtp.requestGuestOtp;
    verifyGuestOtp = guestOtp.verifyGuestOtp;
    assignPhysicalRoom = roomOperations.assignPhysicalRoom;
    checkInReservation = lifecycleOperations.checkInReservation;
    checkOutReservation = lifecycleOperations.checkOutReservation;
    bulkGenerateHotelRooms = roomOperations.bulkGenerateHotelRooms;
    transitionHousekeepingTask = hotelOperations.transitionHousekeepingTask;
    createMaintenanceReport = hotelOperations.createMaintenanceReport;
    resolveMaintenanceReport = hotelOperations.resolveMaintenanceReport;
    ensureReservationFolio = folioService.ensureReservationFolio;
    addFolioCharge = folioService.addFolioCharge;
    allocatePaidPaymentToFolio = folioService.allocatePaidPaymentToFolio;
    getFolioSummary = folioService.getFolioSummary;
    getManagementSummary = reports.getManagementSummary;
  });

  afterEach(async () => {
    if (!prisma) {
      return;
    }

    if (fixtureRateLimitKeyHashes.size > 0) {
      await prisma.publicBookingRateLimit.deleteMany({
        where: { keyHash: { in: [...fixtureRateLimitKeyHashes] } },
      });
      fixtureRateLimitKeyHashes.clear();
    }

    for (const roomTypeId of fixtureRoomTypeIds) {
      await prisma.refund.deleteMany({
        where: { reservation: { rooms: { some: { roomTypeId } } } },
      });
      await prisma.paymentWebhookEvent.deleteMany({
        where: {
          payment: { reservation: { rooms: { some: { roomTypeId } } } },
        },
      });
      await prisma.guestFolioPaymentAllocation.deleteMany({
        where: {
          folio: { reservation: { rooms: { some: { roomTypeId } } } },
        },
      });
      await prisma.guestFolioAuditLog.deleteMany({
        where: {
          folio: { reservation: { rooms: { some: { roomTypeId } } } },
        },
      });
      await prisma.guestFolioCharge.deleteMany({
        where: {
          folio: { reservation: { rooms: { some: { roomTypeId } } } },
        },
      });
      await prisma.guestFolio.deleteMany({
        where: { reservation: { rooms: { some: { roomTypeId } } } },
      });
      await prisma.payment.deleteMany({
        where: { reservation: { rooms: { some: { roomTypeId } } } },
      });
      await prisma.reservation.deleteMany({
        where: { rooms: { some: { roomTypeId } } },
      });
      await prisma.roomNightBlock.deleteMany({ where: { roomTypeId } });
      await prisma.roomTypeNightAllocation.deleteMany({ where: { roomTypeId } });
      await prisma.roomTypeNightCapacity.deleteMany({ where: { roomTypeId } });
      await prisma.room.deleteMany({ where: { roomTypeId } });
      await prisma.roomType.deleteMany({ where: { id: roomTypeId } });
    }
    fixtureRoomTypeIds.clear();

    if (fixturePlannedRooms.size > 0) {
      const roomNumbers = [...fixturePlannedRooms.keys()];
      const existingRooms = await prisma.room.findMany({
        where: { roomNumber: { in: roomNumbers } },
        select: { id: true, roomNumber: true },
      });
      const createdRoomIds = existingRooms
        .filter(
          (room) => !fixturePlannedRooms.get(room.roomNumber)?.has(room.id),
        )
        .map((room) => room.id);
      if (createdRoomIds.length > 0) {
        await prisma.room.deleteMany({
          where: { id: { in: createdRoomIds } },
        });
      }
      fixturePlannedRooms.clear();
    }
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    vi.unstubAllEnvs();
  });

  it("creates website and walk-in bookings through the public API on shared inventory", async () => {
    const roomType = await createRoomType({ baseInventory: 2 });
    const { POST } = await import("@/app/api/public/reservations/route");
    const websiteAddress = `integration-${randomUUID()}`;
    const walkInAddress = `integration-${randomUUID()}`;
    const websiteKeyHash = createHmac("sha256", integrationAuthSecret)
      .update(`create:${websiteAddress}`)
      .digest("hex");
    const walkInKeyHash = createHmac("sha256", integrationAuthSecret)
      .update(`create:${walkInAddress}`)
      .digest("hex");
    fixtureRateLimitKeyHashes.add(websiteKeyHash);
    fixtureRateLimitKeyHashes.add(walkInKeyHash);

    const createApiRequest = (body: unknown, clientAddress: string) =>
      new Request("http://localhost:3000/api/public/reservations", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          "x-forwarded-for": clientAddress,
        },
        body: JSON.stringify(body),
      });

    const websiteResponse = await POST(
      createApiRequest(createRequest(roomType.slug, 1), websiteAddress),
    );
    expect(websiteResponse.status).toBe(201);
    const websiteResult = await websiteResponse.json();

    const walkInResponse = await POST(
      createApiRequest(
        {
          ...createRequest(roomType.slug, 1),
          channel: "WALK_IN",
          paymentPreference: "CASH",
        },
        walkInAddress,
      ),
    );
    expect(walkInResponse.status).toBe(201);
    const walkInResult = await walkInResponse.json();

    const reservations = await prisma!.reservation.findMany({
      where: {
        reference: {
          in: [
            websiteResult.reservation.reference,
            walkInResult.reservation.reference,
          ],
        },
      },
      select: {
        reference: true,
        channel: true,
        status: true,
        paymentPreference: true,
        totalAmount: true,
        payment: { select: { status: true } },
        rooms: {
          select: {
            guestCount: true,
            guests: { select: { isPrimary: true } },
            nightAllocations: { select: { stayDate: true } },
          },
        },
      },
    });

    expect(reservations).toHaveLength(2);
    expect(reservations.find((reservation) => reservation.channel === "WEBSITE"))
      .toMatchObject({
        status: "PENDING_PAYMENT",
        paymentPreference: null,
        totalAmount: 200_000n,
        payment: null,
        rooms: [
          {
            guestCount: 2,
            guests: expect.arrayContaining([
              { isPrimary: true },
              { isPrimary: false },
            ]),
            nightAllocations: expect.arrayContaining([
              { stayDate: new Date("2027-04-10T00:00:00.000Z") },
              { stayDate: new Date("2027-04-11T00:00:00.000Z") },
            ]),
          },
        ],
      });
    expect(reservations.find((reservation) => reservation.channel === "WALK_IN"))
      .toMatchObject({
        status: "PENDING_PAYMENT",
        paymentPreference: "CASH",
        totalAmount: 200_000n,
        payment: null,
      });

    const capacities = await prisma!.roomTypeNightCapacity.findMany({
      where: {
        roomTypeId: roomType.id,
        stayDate: {
          in: [
            new Date("2027-04-10T00:00:00.000Z"),
            new Date("2027-04-11T00:00:00.000Z"),
          ],
        },
      },
      select: { capacityUnits: true, reservedUnits: true },
    });
    expect(capacities).toHaveLength(2);
    expect(
      capacities.every((capacity) => capacity.capacityUnits === 2),
    ).toBe(true);
    expect(
      capacities.every((capacity) => capacity.reservedUnits === 2),
    ).toBe(true);
  });

  it("does not duplicate a booking or inventory when the same request is retried", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const { POST } = await import("@/app/api/public/reservations/route");
    const clientAddress = `integration-${randomUUID()}`;
    const rateLimitKeyHash = createHmac("sha256", integrationAuthSecret)
      .update(`create:${clientAddress}`)
      .digest("hex");
    fixtureRateLimitKeyHashes.add(rateLimitKeyHash);
    const requestBody = createRequest(roomType.slug, 1);
    const makeRequest = () =>
      new Request("http://localhost:3000/api/public/reservations", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          "x-forwarded-for": clientAddress,
        },
        body: JSON.stringify(requestBody),
      });

    const firstResponse = await POST(makeRequest());
    expect(firstResponse.status).toBe(201);
    const firstResult = await firstResponse.json();

    const retryResponse = await POST(makeRequest());
    expect(retryResponse.status).toBe(409);

    const stored = await prisma!.reservation.findMany({
      where: { idempotencyKey: requestBody.idempotencyKey },
      select: { id: true, reference: true, status: true },
    });
    expect(stored).toEqual([
      {
        id: expect.any(String),
        reference: firstResult.reservation.reference,
        status: "PENDING_PAYMENT",
      },
    ]);

    const allocations = await prisma!.roomTypeNightAllocation.findMany({
      where: {
        reservationRoom: { reservationId: stored[0].id },
        releasedAt: null,
      },
      select: { stayDate: true },
    });
    expect(allocations).toHaveLength(2);

    const capacities = await prisma!.roomTypeNightCapacity.findMany({
      where: {
        roomTypeId: roomType.id,
        stayDate: {
          in: [new Date("2027-04-10T00:00:00Z"), new Date("2027-04-11T00:00:00Z")],
        },
      },
      select: { capacityUnits: true, reservedUnits: true },
    });
    expect(capacities).toHaveLength(2);
    expect(
      capacities.every(
        (capacity) => capacity.capacityUnits === 1 && capacity.reservedUnits === 1,
      ),
    ).toBe(true);
  });

  it("creates a multi-room hold with price and breakfast snapshots", async () => {
    const roomType = await createRoomType({ baseInventory: 2 });
    const result = await createReservation({
      request: createRequest(roomType.slug, 2),
      channel: "WEBSITE",
      now: testNow,
    });

    expect(result.status).toBe("PENDING_PAYMENT");
    expect(result.channel).toBe("WEBSITE");
    expect(result.nights).toBe(2);
    expect(result.totalAmount).toBe(400_000);
    expect(result.holdExpiresAt).toBe(
      new Date(testNow.getTime() + 30 * 60_000).toISOString(),
    );
    expect(result.rooms).toHaveLength(2);
    expect(result.rooms[0]).toMatchObject({
      nightlyRate: 100_000,
      subtotal: 200_000,
      breakfastIncludedFor: 2,
    });

    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: result.reference },
      select: {
        rooms: {
          select: {
            nightlyRate: true,
            breakfastIncludedFor: true,
            nightAllocations: { select: { stayDate: true, nightlyRate: true } },
          },
        },
      },
    });
    expect(stored.rooms[0].nightlyRate).toBe(100_000n);
    expect(stored.rooms[0].breakfastIncludedFor).toBe(2);
    expect(stored.rooms[0].nightAllocations).toHaveLength(2);
    expect(stored.rooms[0].nightAllocations[0].nightlyRate).toBe(100_000n);
  });

  it("stores an on-site payment preference without recording a payment", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const result = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WALK_IN",
      paymentPreference: "QRIS_MANUAL",
      now: testNow,
    });

    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: result.reference },
      select: {
        paymentPreference: true,
        status: true,
        payment: { select: { status: true } },
      },
    });
    expect(stored.paymentPreference).toBe("QRIS_MANUAL");
    expect(stored.status).toBe("PENDING_PAYMENT");
    expect(stored.payment).toBeNull();
  });

  it("serializes concurrent bookings for the final room and never makes inventory negative", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const results = await Promise.allSettled([
      createReservation({
        request: createRequest(roomType.slug, 1),
        channel: "WALK_IN",
        now: testNow,
      }),
      createReservation({
        request: createRequest(roomType.slug, 1),
        channel: "PHONE",
        now: testNow,
      }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    const capacity = await prisma!.roomTypeNightCapacity.findMany({
      where: {
        roomTypeId: roomType.id,
        stayDate: {
          in: [new Date("2027-04-10T00:00:00Z"), new Date("2027-04-11T00:00:00Z")],
        },
      },
      select: { capacityUnits: true, blockedUnits: true, reservedUnits: true },
    });
    expect(capacity).toHaveLength(2);
    for (const night of capacity) {
      expect(night.reservedUnits).toBe(1);
      expect(night.reservedUnits + night.blockedUnits).toBeLessThanOrEqual(
        night.capacityUnits,
      );
    }
  });

  it("expires a pending hold once and leaves a confirmed reservation allocated", async () => {
    const roomType = await createRoomType({ baseInventory: 2 });
    const pending = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    const pendingRow = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: pending.reference },
      select: { id: true },
    });
    await prisma!.reservation.update({
      where: { id: pendingRow.id },
      data: { holdExpiresAt: new Date(testNow.getTime() - 1) },
    });

    await expect(
      expirePendingReservation(pendingRow.id, testNow),
    ).resolves.toBe(true);
    await expect(
      expirePendingReservation(pendingRow.id, testNow),
    ).resolves.toBe(false);
    expect(
      await prisma!.roomTypeNightCapacity.findMany({
        where: { roomTypeId: roomType.id },
        select: { reservedUnits: true },
      }),
    ).toEqual([{ reservedUnits: 0 }, { reservedUnits: 0 }]);

    const confirmed = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "PHONE",
      now: testNow,
    });
    const confirmedRow = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: confirmed.reference },
      select: { id: true },
    });
    await prisma!.reservation.update({
      where: { id: confirmedRow.id },
      data: {
        status: "CONFIRMED",
        holdExpiresAt: new Date(testNow.getTime() - 1),
      },
    });

    await expect(
      expirePendingReservation(confirmedRow.id, testNow),
    ).resolves.toBe(false);
    expect(
      await prisma!.roomTypeNightCapacity.findMany({
        where: { roomTypeId: roomType.id },
        select: { reservedUnits: true },
      }),
    ).toEqual([{ reservedUnits: 1 }, { reservedUnits: 1 }]);
  });

  it("releases expired holds before availability while keeping active holds reserved", async () => {
    const roomType = await createRoomType({ baseInventory: 2 });
    const expired = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    const active = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WALK_IN",
      now: testNow,
    });
    const expiredReservation = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: expired.reference },
      select: { id: true },
    });
    const activeReservation = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: active.reference },
      select: { id: true },
    });

    await prisma!.reservation.update({
      where: { id: expiredReservation.id },
      data: { holdExpiresAt: new Date(testNow.getTime() - 1) },
    });

    const availability = await searchAvailability(dates, testNow);
    expect(
      availability.roomTypes.find((type) => type.slug === roomType.slug)
        ?.availableRooms,
    ).toBe(1);
    await expect(
      prisma!.reservation.findUniqueOrThrow({
        where: { id: expiredReservation.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "EXPIRED" });
    await expect(
      prisma!.reservation.findUniqueOrThrow({
        where: { id: activeReservation.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "PENDING_PAYMENT" });

    const newReservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    expect(newReservation.status).toBe("PENDING_PAYMENT");
    await expect(
      createReservation({
        request: createRequest(roomType.slug, 1),
        channel: "WEBSITE",
        now: testNow,
      }),
    ).rejects.toBeInstanceOf(InventoryUnavailableError);

    const capacityRows = await prisma!.roomTypeNightCapacity.findMany({
      where: { roomTypeId: roomType.id },
      select: { reservedUnits: true },
    });
    expect(capacityRows).toHaveLength(2);
    expect(capacityRows.every((night) => night.reservedUnits === 2)).toBe(true);
  });

  it("only offers same-day rooms that are ready and inspected", async () => {
    const roomType = await createRoomType({ baseInventory: 2 });
    await prisma!.room.create({
      data: {
        roomNumber: `TEST-${randomUUID().slice(0, 8)}`,
        roomTypeId: roomType.id,
        isOperationalReady: true,
        operationalStatus: "READY",
        housekeepingStatus: "INSPECTED",
      },
    });
    await prisma!.room.create({
      data: {
        roomNumber: `TEST-${randomUUID().slice(0, 8)}`,
        roomTypeId: roomType.id,
        isOperationalReady: true,
        operationalStatus: "BLOCKED",
        housekeepingStatus: "DIRTY",
      },
    });

    const sameDayNow = new Date("2026-12-04T07:00:00.000Z");
    const sameDayStay = {
      checkIn: "2026-12-04",
      checkOut: "2026-12-05",
    };
    const availability = await searchAvailability(sameDayStay, sameDayNow);
    expect(
      availability.roomTypes.find((type) => type.slug === roomType.slug)
        ?.availableRooms,
    ).toBe(1);

    await expect(
      createReservation({
        request: {
          ...createRequest(roomType.slug, 1),
          ...sameDayStay,
        },
        channel: "WALK_IN",
        now: sameDayNow,
      }),
    ).resolves.toMatchObject({ status: "PENDING_PAYMENT" });

    const afterBooking = await searchAvailability(sameDayStay, sameDayNow);
    expect(
      afterBooking.roomTypes.find((type) => type.slug === roomType.slug)
        ?.availableRooms,
    ).toBe(0);
  });

  it("uses room-night blocks to reduce availability and releases a block once", async () => {
    const roomType = await createRoomType({ baseInventory: 3 });
    const room = await prisma!.room.create({
      data: {
        roomNumber: `TEST-${randomUUID().slice(0, 8)}`,
        roomTypeId: roomType.id,
        isOperationalReady: true,
      },
    });
    const blockDate = "2027-04-10";
    await blockPhysicalRoomNight({
      roomId: room.id,
      stayDate: blockDate,
      reason: "Integration test maintenance",
    });

    const availability = await searchAvailability(
      { checkIn: blockDate, checkOut: "2027-04-11" },
      testNow,
    );
    expect(
      availability.roomTypes.find((type) => type.slug === roomType.slug)
        ?.availableRooms,
    ).toBe(2);

    const block = await prisma!.roomNightBlock.findUniqueOrThrow({
      where: {
        roomId_stayDate: {
          roomId: room.id,
          stayDate: new Date(`${blockDate}T00:00:00Z`),
        },
      },
      select: { id: true },
    });
    await expect(removePhysicalRoomNightBlock(block.id)).resolves.toBe(true);
    await expect(removePhysicalRoomNightBlock(block.id)).resolves.toBe(false);
    await expect(
      blockPhysicalRoomNight({
        roomId: room.id,
        stayDate: blockDate,
        reason: "Integration test maintenance",
      }),
    ).resolves.toBeUndefined();
  });

  it("rolls back multi-room inventory and rejects guests above per-room capacity", async () => {
    const availableType = await createRoomType({ baseInventory: 2 });
    const soldOutType = await createRoomType({ baseInventory: 0 });

    await expect(
      createReservation({
        request: {
          ...createRequest(availableType.slug, 1),
          rooms: [
            ...createRequest(availableType.slug, 1).rooms,
            ...createRequest(soldOutType.slug, 1).rooms,
          ],
        },
        channel: "WEBSITE",
        now: testNow,
      }),
    ).rejects.toBeInstanceOf(InventoryUnavailableError);
    await expect(
      prisma!.roomTypeNightCapacity.count({
        where: { roomTypeId: availableType.id },
      }),
    ).resolves.toBe(0);
    await expect(
      prisma!.reservation.count({
        where: { rooms: { some: { roomTypeId: availableType.id } } },
      }),
    ).resolves.toBe(0);

    await expect(
      createReservation({
        request: {
          ...createRequest(availableType.slug, 1),
          rooms: [
            {
              roomTypeSlug: availableType.slug,
              primaryGuest: {
                name: "Test Guest",
                email: "guest@example.test",
              },
              companions: [
                { name: "Guest Two" },
                { name: "Guest Three" },
              ],
            },
          ],
        },
        channel: "WEBSITE",
        now: testNow,
      }),
    ).rejects.toBeInstanceOf(InvalidReservationInputError);
    await expect(
      prisma!.reservation.count({
        where: { rooms: { some: { roomTypeId: availableType.id } } },
      }),
    ).resolves.toBe(0);
  });

  it("applies a persistent public booking rate limit without storing raw addresses", async () => {
    const address = `203.0.113.${1 + Math.floor(Math.random() * 250)}`;
    const request = new Request("http://localhost:3000/api/public/reservations", {
      headers: { "x-forwarded-for": address },
    });
    const { getAuthEnv } = await import("@/lib/env/server");
    const keyHash = createHmac(
      "sha256",
      getAuthEnv().BETTER_AUTH_SECRET,
    )
      .update(`create:${address}`)
      .digest("hex");

    try {
      await expect(
        consumePublicBookingAttempt(request, "create", 2),
      ).resolves.toBe(true);
      await expect(
        consumePublicBookingAttempt(request, "create", 2),
      ).resolves.toBe(true);
      await expect(
        consumePublicBookingAttempt(request, "create", 2),
      ).resolves.toBe(false);
    } finally {
      await prisma!.publicBookingRateLimit.deleteMany({ where: { keyHash } });
    }
  });

  it("issues hashed single-use guest OTP and blocks reuse and cross-reservation access", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    let deliveredOtp = "";
    await requestGuestOtp({
      reference: reservation.reference,
      email: "guest@example.test",
      purpose: "BOOKING_LOOKUP",
      now: testNow,
      sender: async (payload) => {
        deliveredOtp = payload.otp;
        return { delivered: true };
      },
    });

    await expect(
      verifyGuestOtp({
        reference: reservation.reference,
        email: "guest@example.test",
        otp: deliveredOtp,
        purpose: "BOOKING_LOOKUP",
        now: testNow,
      }),
    ).resolves.toMatchObject({ verified: true });
    await expect(
      verifyGuestOtp({
        reference: reservation.reference,
        email: "guest@example.test",
        otp: deliveredOtp,
        purpose: "BOOKING_LOOKUP",
        now: testNow,
      }),
    ).resolves.toMatchObject({ verified: false });

    const secondRoomType = await createRoomType({ baseInventory: 1 });
    const second = await createReservation({
      request: createRequest(secondRoomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    await expect(
      verifyGuestOtp({
        reference: second.reference,
        email: "guest@example.test",
        otp: deliveredOtp,
        purpose: "BOOKING_LOOKUP",
        now: testNow,
      }),
    ).resolves.toMatchObject({ verified: false });

    deliveredOtp = "";
    await requestGuestOtp({
      reference: reservation.reference,
      email: "guest@example.test",
      purpose: "CHECKOUT",
      now: testNow,
      sender: async (payload) => {
        deliveredOtp = payload.otp;
        return { delivered: true };
      },
    });
    await expect(
      verifyGuestOtp({
        reference: reservation.reference,
        email: "guest@example.test",
        otp: deliveredOtp,
        purpose: "CHECKOUT",
        now: testNow,
      }),
    ).resolves.toMatchObject({ verified: true });
    await expect(
      verifyGuestOtp({
        reference: reservation.reference,
        email: "guest@example.test",
        otp: deliveredOtp,
        purpose: "CHECKOUT",
        now: testNow,
      }),
    ).resolves.toMatchObject({ verified: false });
    await expect(
      verifyGuestOtp({
        reference: reservation.reference,
        email: "guest@example.test",
        otp: "000000",
        purpose: "CHECKOUT",
        now: testNow,
      }),
    ).resolves.toMatchObject({ verified: false });

    const challenge = await prisma!.guestOtpChallenge.findFirst({
      where: { reservation: { reference: reservation.reference } },
      select: { codeHash: true, usedAt: true, providerSentAt: true },
    });
    expect(challenge?.usedAt).not.toBeNull();
    expect(challenge?.providerSentAt).not.toBeNull();
    expect(challenge?.codeHash).not.toBe(deliveredOtp);

    const secret = process.env.BETTER_AUTH_SECRET;
    if (secret) {
      const emailHash = createHmac("sha256", secret)
        .update("guest@example.test")
        .digest("hex");
      const firstStored = await prisma!.reservation.findUniqueOrThrow({
        where: { reference: reservation.reference },
        select: { id: true },
      });
      const secondStored = await prisma!.reservation.findUniqueOrThrow({
        where: { reference: second.reference },
        select: { id: true },
      });
      const keys = [
        createHmac("sha256", secret)
          .update(`request:${firstStored.id}:${emailHash}`)
          .digest("hex"),
        createHmac("sha256", secret)
          .update(`verify:${firstStored.id}:${emailHash}`)
          .digest("hex"),
        createHmac("sha256", secret)
          .update(`verify:${secondStored.id}:${emailHash}`)
          .digest("hex"),
      ];
      await prisma!.guestBookingRateLimit.deleteMany({
        where: { keyHash: { in: keys } },
      });
    }
  });

  it("allows only one successful verification when the same OTP is submitted concurrently", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    let deliveredOtp = "";
    await requestGuestOtp({
      reference: reservation.reference,
      email: "guest@example.test",
      purpose: "BOOKING_LOOKUP",
      now: testNow,
      sender: async (payload) => {
        deliveredOtp = payload.otp;
        return { delivered: true };
      },
    });

    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true },
    });
    try {
      const results = await Promise.all([
        verifyGuestOtp({
          reference: reservation.reference,
          email: "guest@example.test",
          otp: deliveredOtp,
          purpose: "BOOKING_LOOKUP",
          now: testNow,
        }),
        verifyGuestOtp({
          reference: reservation.reference,
          email: "guest@example.test",
          otp: deliveredOtp,
          purpose: "BOOKING_LOOKUP",
          now: testNow,
        }),
      ]);

      expect(results.filter((result) => result.verified)).toHaveLength(1);
      await expect(
        prisma!.guestAccessSession.count({
          where: { reservationId: stored.id },
        }),
      ).resolves.toBe(1);
    } finally {
      const secret = process.env.BETTER_AUTH_SECRET;
      if (secret) {
        const emailHash = createHmac("sha256", secret)
          .update("guest@example.test")
          .digest("hex");
        const keys = ["request", "verify"].map((scope) =>
          createHmac("sha256", secret)
            .update(`${scope}:${stored.id}:${emailHash}`)
            .digest("hex"),
        );
        await prisma!.guestBookingRateLimit.deleteMany({
          where: { keyHash: { in: keys } },
        });
      }
    }
  });

  it("rejects dirty, maintenance-blocked, and duplicate check-in operations", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const room = await prisma!.room.create({
      data: {
        roomNumber: `G-${randomUUID().slice(0, 8)}`,
        floor: 2,
        roomTypeId: roomType.id,
        isActive: true,
        isOperationalReady: true,
        operationalStatus: "READY",
        housekeepingStatus: "INSPECTED",
        maintenanceStatus: "NONE",
      },
    });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WALK_IN",
      now: testNow,
    });
    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true, totalAmount: true, rooms: { select: { id: true } } },
    });
    await prisma!.reservation.update({
      where: { id: stored.id },
      data: { status: "CONFIRMED" },
    });
    const payment = await prisma!.payment.create({
      data: {
        reservationId: stored.id,
        provider: "MANUAL",
        method: "CASH",
        status: "PAID",
        grossAmount: stored.totalAmount,
        paidAt: testNow,
        recordedByUserId: "GTEST-ACTOR",
      },
    });
    await allocatePaidPaymentToFolio({
      reservationReference: reservation.reference,
      paymentId: payment.id,
      amount: Number(stored.totalAmount),
      actorUserId: "GTEST-ACTOR",
    });
    await assignPhysicalRoom({
      reservationReference: reservation.reference,
      reservationRoomId: stored.rooms[0].id,
      roomId: room.id,
      actorUserId: "GTEST-ACTOR",
      now: testNow,
    });
    await prisma!.room.update({
      where: { id: room.id },
      data: { housekeepingStatus: "DIRTY", operationalStatus: "BLOCKED" },
    });

    await expect(
      checkInReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-10T15:00:00+07:00"),
      }),
    ).rejects.toThrow(/not operationally ready/i);

    await prisma!.room.update({
      where: { id: room.id },
      data: {
        housekeepingStatus: "INSPECTED",
        operationalStatus: "READY",
        maintenanceStatus: "REPORTED",
      },
    });
    await expect(
      checkInReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-10T15:00:00+07:00"),
      }),
    ).rejects.toThrow(/not operationally ready/i);
  });

  it("creates room folio charges, posts services, allocates paid payments, and calculates outstanding balance", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WALK_IN",
      now: testNow,
    });
    await ensureReservationFolio(reservation.reference, "GTEST-ACTOR");

    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true, totalAmount: true, rooms: { select: { id: true } } },
    });
    const payment = await prisma!.payment.create({
      data: {
        reservationId: stored.id,
        provider: "MANUAL",
        method: "CASH",
        status: "PAID",
        grossAmount: stored.totalAmount,
        paidAt: testNow,
        recordedByUserId: "GTEST-ACTOR",
      },
    });
    await allocatePaidPaymentToFolio({
      reservationReference: reservation.reference,
      paymentId: payment.id,
      amount: Number(stored.totalAmount),
      actorUserId: "GTEST-ACTOR",
    });
    await addFolioCharge({
      reservationReference: reservation.reference,
      type: "ADDITIONAL_SERVICE",
      description: "Airport transfer",
      serviceDate: "2027-04-11",
      quantity: 1,
      unitAmount: 50_000,
      actorUserId: "GTEST-ACTOR",
    });

    const summary = await getFolioSummary(reservation.reference);
    expect(summary.totalCharges).toBe(Number(stored.totalAmount) + 50_000);
    expect(summary.paidAllocations).toBe(Number(stored.totalAmount));
    expect(summary.outstandingBalance).toBe(50_000);
  });

  it("bulk-generates the 60 planned room numbers idempotently without assigning room types", async () => {
    const plannedNumbers = Array.from({ length: 60 }, (_, index) => {
      const floor = Math.floor(index / 12) + 1;
      const number = (index % 12) + 1;
      return `${floor}${number.toString().padStart(2, "0")}`;
    });
    const before = await prisma!.room.findMany({
      where: { roomNumber: { in: plannedNumbers } },
      select: { id: true, roomNumber: true, roomTypeId: true },
    });
    const originalRoomTypes = new Map(
      before.map((room) => [room.id, room.roomTypeId]),
    );
    for (const roomNumber of plannedNumbers) {
      fixturePlannedRooms.set(
        roomNumber,
        new Set(
          before
            .filter((room) => room.roomNumber === roomNumber)
            .map((room) => room.id),
        ),
      );
    }

    await bulkGenerateHotelRooms({
      confirm: true,
      actorUserId: "GTEST-ACTOR",
    });
    const afterFirst = await prisma!.room.findMany({
      where: { roomNumber: { in: plannedNumbers } },
      select: { id: true, roomNumber: true, roomTypeId: true },
    });
    await bulkGenerateHotelRooms({
      confirm: true,
      actorUserId: "GTEST-ACTOR",
    });
    const afterSecond = await prisma!.room.findMany({
      where: { roomNumber: { in: plannedNumbers } },
      select: { id: true, roomNumber: true, roomTypeId: true },
    });

    expect(afterSecond.map((room) => room.id).sort()).toEqual(
      afterFirst.map((room) => room.id).sort(),
    );
    expect(
      afterSecond.every((room) => {
        const existingRoomType = originalRoomTypes.get(room.id);
        return originalRoomTypes.has(room.id)
          ? room.roomTypeId === existingRoomType
          : room.roomTypeId === null;
      }),
    ).toBe(true);
  });

  it("assigns, checks in, and checks out a ready physical room with one housekeeping task", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const room = await prisma!.room.create({
      data: {
        roomNumber: `G-${randomUUID().slice(0, 8)}`,
        floor: 1,
        roomTypeId: roomType.id,
        isActive: true,
        isOperationalReady: true,
        operationalStatus: "READY",
        housekeepingStatus: "INSPECTED",
        maintenanceStatus: "NONE",
      },
    });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WALK_IN",
      now: testNow,
    });
    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true, totalAmount: true, rooms: { select: { id: true } } },
    });
    await prisma!.reservation.update({
      where: { id: stored.id },
      data: { status: "CONFIRMED" },
    });
    const payment = await prisma!.payment.create({
      data: {
        reservationId: stored.id,
        provider: "MANUAL",
        method: "CASH",
        status: "PAID",
        grossAmount: stored.totalAmount,
        paidAt: testNow,
        recordedByUserId: "GTEST-ACTOR",
      },
    });
    await allocatePaidPaymentToFolio({
      reservationReference: reservation.reference,
      paymentId: payment.id,
      amount: Number(stored.totalAmount),
      actorUserId: "GTEST-ACTOR",
    });

    await expect(
      assignPhysicalRoom({
        reservationReference: reservation.reference,
        reservationRoomId: stored.rooms[0].id,
        roomId: room.id,
        actorUserId: "GTEST-ACTOR",
        reason: "Integration test assignment",
        now: testNow,
      }),
    ).resolves.toMatchObject({ roomId: room.id });

    await expect(
      checkInReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-10T15:00:00+07:00"),
      }),
    ).resolves.toMatchObject({ reference: reservation.reference });
    await expect(
      prisma!.room.findUniqueOrThrow({
        where: { id: room.id },
        select: { operationalStatus: true },
      }),
    ).resolves.toEqual({ operationalStatus: "OCCUPIED" });
    await expect(
      checkInReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-10T15:10:00+07:00"),
      }),
    ).rejects.toThrow(/already been checked in/i);

    const checkOutResults = await Promise.allSettled([
      checkOutReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-12T12:00:00+07:00"),
      }),
      checkOutReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-12T12:00:00+07:00"),
      }),
    ]);
    expect(checkOutResults.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(checkOutResults.filter((result) => result.status === "rejected")).toHaveLength(1);
    await expect(
      prisma!.reservation.findUniqueOrThrow({
        where: { id: stored.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "CHECKED_OUT" });
    await expect(
      checkOutReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-12T12:10:00+07:00"),
      }),
    ).rejects.toThrow(/already been checked out/i);
    await expect(
      prisma!.housekeepingTask.count({
        where: { roomId: room.id, reservationId: stored.id },
      }),
    ).resolves.toBe(1);
    const task = await prisma!.housekeepingTask.findFirstOrThrow({
      where: { roomId: room.id, reservationId: stored.id },
      select: { id: true },
    });
    await transitionHousekeepingTask({
      taskId: task.id,
      targetStatus: "IN_PROGRESS",
      actorUserId: "GTEST-ACTOR",
      now: new Date("2027-04-12T12:10:00+07:00"),
    });
    await expect(
      transitionHousekeepingTask({
        taskId: task.id,
        targetStatus: "CLEAN",
        actorUserId: "GTEST-OTHER-ACTOR",
        now: new Date("2027-04-12T12:15:00+07:00"),
      }),
    ).rejects.toThrow(/assigned to another staff member/i);
    await transitionHousekeepingTask({
      taskId: task.id,
      targetStatus: "CLEAN",
      actorUserId: "GTEST-ACTOR",
      now: new Date("2027-04-12T12:20:00+07:00"),
    });
    await transitionHousekeepingTask({
      taskId: task.id,
      targetStatus: "INSPECTED",
      actorUserId: "GTEST-ACTOR",
      now: new Date("2027-04-12T12:30:00+07:00"),
    });
    await expect(
      prisma!.room.findUniqueOrThrow({
        where: { id: room.id },
        select: { operationalStatus: true, housekeepingStatus: true },
      }),
    ).resolves.toEqual({
      operationalStatus: "READY",
      housekeepingStatus: "INSPECTED",
    });
  });

  it("keeps maintenance severity, readiness, and check-in eligibility consistent", async () => {
    const roomType = await createRoomType({ baseInventory: 1 });
    const roomSuffix =
      Number.parseInt(randomUUID().replaceAll("-", "").slice(0, 4), 16) % 90 + 10;
    const room = await prisma!.room.create({
      data: {
        roomNumber: `9${roomSuffix}`,
        floor: 9,
        roomTypeId: roomType.id,
        isActive: true,
        isOperationalReady: true,
        operationalStatus: "READY",
        housekeepingStatus: "INSPECTED",
        maintenanceStatus: "NONE",
      },
    });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WALK_IN",
      now: testNow,
    });
    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true, totalAmount: true, rooms: { select: { id: true } } },
    });
    await prisma!.reservation.update({
      where: { id: stored.id },
      data: { status: "CONFIRMED" },
    });
    await prisma!.payment.create({
      data: {
        reservationId: stored.id,
        provider: "MANUAL",
        method: "CASH",
        status: "PAID",
        grossAmount: stored.totalAmount,
        paidAt: testNow,
        recordedByUserId: "GTEST-ACTOR",
      },
    });

    const lowPriorityReport = await createMaintenanceReport({
      roomId: room.id,
      category: "AC",
      description: "Routine air conditioning check.",
      priority: "LOW",
      actorUserId: "GTEST-ACTOR",
      now: testNow,
    });
    expect(lowPriorityReport.roomBlocked).toBe(false);
    await assignPhysicalRoom({
      reservationReference: reservation.reference,
      reservationRoomId: stored.rooms[0].id,
      roomId: room.id,
      actorUserId: "GTEST-ACTOR",
      now: testNow,
    });
    const checkInResults = await Promise.allSettled([
      checkInReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-10T15:00:00+07:00"),
      }),
      checkInReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-10T15:00:00+07:00"),
      }),
    ]);
    expect(checkInResults.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(checkInResults.filter((result) => result.status === "rejected")).toHaveLength(1);
    await prisma!.guestFolioPaymentAllocation.deleteMany({
      where: { folio: { reservationId: stored.id } },
    });
    await prisma!.guestFolioAuditLog.deleteMany({
      where: { folio: { reservationId: stored.id } },
    });
    await prisma!.guestFolioCharge.deleteMany({
      where: { folio: { reservationId: stored.id } },
    });
    await prisma!.guestFolio.deleteMany({
      where: { reservationId: stored.id },
    });
    await expect(
      checkOutReservation({
        reservationReference: reservation.reference,
        actorUserId: "GTEST-ACTOR",
        now: new Date("2027-04-12T12:00:00+07:00"),
      }),
    ).rejects.toThrow(/open guest folio/i);

    const criticalReport = await createMaintenanceReport({
      roomId: room.id,
      category: "Electrical",
      description: "Critical electrical fault.",
      priority: "CRITICAL",
      actorUserId: "GTEST-ACTOR",
      now: testNow,
    });
    expect(criticalReport.roomBlocked).toBe(false);
    await prisma!.room.update({
      where: { id: room.id },
      data: {
        operationalStatus: "BLOCKED",
        housekeepingStatus: "DIRTY",
        isOperationalReady: false,
      },
    });
    const task = await prisma!.housekeepingTask.create({
      data: { roomId: room.id, reservationId: stored.id, status: "DIRTY" },
      select: { id: true },
    });
    await transitionHousekeepingTask({
      taskId: task.id,
      targetStatus: "IN_PROGRESS",
      actorUserId: "GTEST-ACTOR",
    });
    await transitionHousekeepingTask({
      taskId: task.id,
      targetStatus: "CLEAN",
      actorUserId: "GTEST-ACTOR",
    });
    await transitionHousekeepingTask({
      taskId: task.id,
      targetStatus: "INSPECTED",
      actorUserId: "GTEST-ACTOR",
    });
    await expect(
      prisma!.room.findUniqueOrThrow({
        where: { id: room.id },
        select: { operationalStatus: true },
      }),
    ).resolves.toEqual({ operationalStatus: "BLOCKED" });

    await resolveMaintenanceReport({
      reportId: criticalReport.reportId,
      actorUserId: "GTEST-ACTOR",
      resolutionNote: "Electrical fault resolved and verified.",
      now: testNow,
    });
    await expect(
      prisma!.room.findUniqueOrThrow({
        where: { id: room.id },
        select: {
          operationalStatus: true,
          housekeepingStatus: true,
          maintenanceStatus: true,
          isOperationalReady: true,
        },
      }),
    ).resolves.toEqual({
      operationalStatus: "READY",
      housekeepingStatus: "INSPECTED",
      maintenanceStatus: "NONE",
      isOperationalReady: true,
    });
  });

  it("reports current open folio balances without treating pending bookings as collections", async () => {
    const before = await getManagementSummary({
      startDate: dates.checkIn,
      endDate: dates.checkOut,
    });
    const roomType = await createRoomType({ baseInventory: 1 });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    await ensureReservationFolio(reservation.reference, "GTEST-ACTOR");

    const after = await getManagementSummary({
      startDate: dates.checkIn,
      endDate: dates.checkOut,
    });
    expect(
      after.summary.outstandingFolioBalance -
        before.summary.outstandingFolioBalance,
    ).toBe(200_000);
    expect(after.summary.cashCollection).toBe(before.summary.cashCollection);
  });

  it("confirms only a verified Midtrans settlement before the hold expires", async () => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "integration-sandbox-key");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
    const roomType = await createRoomType({ baseInventory: 1 });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true, totalAmount: true },
    });
    const payment = await prisma!.payment.create({
      data: {
        reservationId: stored.id,
        provider: "MIDTRANS",
        method: "MIDTRANS_SNAP",
        status: "PENDING",
        grossAmount: stored.totalAmount,
        expiresAt: new Date(testNow.getTime() + 30 * 60_000),
      },
    });
    const providerOrderId = `AIRA-${reservation.reference}-settlement`;
    await prisma!.paymentAttempt.create({
      data: {
        paymentId: payment.id,
        providerOrderId,
        status: "PENDING",
        expiresAt: new Date(testNow.getTime() + 30 * 60_000),
      },
    });

    const notification = {
      order_id: providerOrderId,
      status_code: "200",
      gross_amount: String(stored.totalAmount),
      transaction_status: "settlement",
      fraud_status: "accept",
      transaction_id: "integration-mock-transaction",
    };
    const signature = createHmac("sha512", "integration-sandbox-key")
      .update(
        `${providerOrderId}200${String(stored.totalAmount)}integration-sandbox-key`,
      )
      .digest("hex");
    const rawBody = JSON.stringify({ ...notification, signature_key: signature });
    const invalidSignature = "0".repeat(signature.length);

    await expect(
      processMidtransWebhook(
        { ...notification, signature_key: invalidSignature },
        JSON.stringify({ ...notification, signature_key: invalidSignature }),
        testNow,
      ),
    ).resolves.toEqual({ status: "failed" });

    const eventKey = createHash("sha256")
      .update([
        notification.order_id,
        notification.status_code,
        notification.gross_amount,
        notification.transaction_status,
        notification.fraud_status,
        notification.transaction_id,
        signature,
      ].join("|"))
      .digest("hex");
    await prisma!.paymentWebhookEvent.create({
      data: {
        provider: "MIDTRANS",
        eventKey,
        providerOrderId,
        statusCode: notification.status_code,
        transactionStatus: notification.transaction_status,
        fraudStatus: notification.fraud_status,
        grossAmount: stored.totalAmount,
        signatureValid: true,
        status: "RECEIVED",
      },
    });

    await expect(
      processMidtransWebhook(
        { ...notification, signature_key: signature },
        rawBody,
        testNow,
      ),
    ).resolves.toEqual({ status: "processed" });
    await expect(
      processMidtransWebhook(
        { ...notification, signature_key: signature },
        rawBody,
        testNow,
      ),
    ).resolves.toEqual({ status: "duplicate" });

    const mismatchedAmount = String(Number(stored.totalAmount) + 1_000);
    const mismatchNotification = {
      ...notification,
      gross_amount: mismatchedAmount,
      transaction_id: "integration-mismatched-amount",
    };
    const mismatchSignature = createHmac("sha512", "integration-sandbox-key")
      .update(
        `${providerOrderId}200${mismatchedAmount}integration-sandbox-key`,
      )
      .digest("hex");
    await expect(
      processMidtransWebhook(
        { ...mismatchNotification, signature_key: mismatchSignature },
        JSON.stringify({
          ...mismatchNotification,
          signature_key: mismatchSignature,
        }),
        testNow,
      ),
    ).resolves.toEqual({ status: "failed" });

    await expect(
      prisma!.reservation.findUniqueOrThrow({
        where: { id: stored.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "CONFIRMED" });
    await expect(
      prisma!.payment.findUniqueOrThrow({
        where: { id: payment.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "PAID" });
    await prisma!.paymentWebhookEvent.deleteMany({
      where: { providerOrderId },
    });
    vi.unstubAllEnvs();
  });

  it("marks late Midtrans settlement as expired without confirming inventory", async () => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "integration-sandbox-key");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
    const roomType = await createRoomType({ baseInventory: 1 });
    const reservation = await createReservation({
      request: createRequest(roomType.slug, 1),
      channel: "WEBSITE",
      now: testNow,
    });
    const stored = await prisma!.reservation.findUniqueOrThrow({
      where: { reference: reservation.reference },
      select: { id: true, totalAmount: true },
    });
    await prisma!.reservation.update({
      where: { id: stored.id },
      data: {
        status: "EXPIRED",
        holdExpiresAt: new Date(testNow.getTime() - 1),
      },
    });
    const payment = await prisma!.payment.create({
      data: {
        reservationId: stored.id,
        provider: "MIDTRANS",
        method: "MIDTRANS_SNAP",
        status: "PENDING",
        grossAmount: stored.totalAmount,
        expiresAt: new Date(testNow.getTime() - 1),
      },
    });
    const providerOrderId = `AIRA-${reservation.reference}-late`;
    await prisma!.paymentAttempt.create({
      data: {
        paymentId: payment.id,
        providerOrderId,
        status: "PENDING",
        expiresAt: new Date(testNow.getTime() - 1),
      },
    });

    const notification = {
      order_id: providerOrderId,
      status_code: "200",
      gross_amount: String(stored.totalAmount),
      transaction_status: "settlement",
      fraud_status: "accept",
    };
    const signature = createHmac("sha512", "integration-sandbox-key")
      .update(
        `${providerOrderId}200${String(stored.totalAmount)}integration-sandbox-key`,
      )
      .digest("hex");

    await processMidtransWebhook(
      { ...notification, signature_key: signature },
      JSON.stringify({ ...notification, signature_key: signature }),
      testNow,
    );

    await expect(
      prisma!.reservation.findUniqueOrThrow({
        where: { id: stored.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "EXPIRED" });
    await expect(
      prisma!.payment.findUniqueOrThrow({
        where: { id: payment.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: "EXPIRED" });
    await prisma!.paymentWebhookEvent.deleteMany({
      where: { providerOrderId },
    });
    vi.unstubAllEnvs();
  });
});

async function createRoomType(input: { baseInventory: number }) {
  const suffix = randomUUID();
  const roomType = await prisma!.roomType.create({
    data: {
      id: `test-room-type-${suffix}`,
      slug: `test-${suffix}`,
      name: "Test Room",
      baseInventory: input.baseInventory,
      pricePerNight: 100_000n,
      maxGuests: 2,
      breakfastIncludedFor: 2,
      additionalBreakfastPrice: null,
    },
  });
  fixtureRoomTypeIds.add(roomType.id);
  return roomType;
}

function createRequest(roomTypeSlug: string, count: number) {
  return {
    checkIn: dates.checkIn,
    checkOut: dates.checkOut,
    idempotencyKey: randomUUID(),
    rooms: Array.from({ length: count }, () => ({
      roomTypeSlug,
      primaryGuest: {
        name: "Test Guest",
        email: "guest@example.test",
        phone: "628123456789",
      },
      companions: [{ name: "Test Companion" }],
    })),
  };
}
