import "dotenv/config";
import { getDatabaseConnectionOptions } from "../src/server/db/test-database";

if (process.env.NODE_ENV === "test" || process.env.AIRA_TEST_DATABASE_MODE === "1") {
  throw new Error("This read-only baseline check requires the development database mode.");
}

const configuredTarget = getDatabaseConnectionOptions(process.env);
if (
  configuredTarget.database !== "aira_hotel" ||
  !["localhost", "127.0.0.1", "::1"].includes(configuredTarget.host) ||
  configuredTarget.port !== 3306
) {
  throw new Error("Read-only verification is restricted to local aira_hotel on port 3306.");
}

const { prisma } = await import("../src/server/db/client");

try {
  const [connectedTarget] = await prisma.$queryRaw<
    Array<{ databaseName: string; port: number }>
  >`SELECT DATABASE() AS databaseName, @@port AS port`;
  if (
    connectedTarget.databaseName !== "aira_hotel" ||
    Number(connectedTarget.port) !== 3306
  ) {
    throw new Error("The live connection does not match the approved read-only target.");
  }

  const [rooms, capacities, qaReservations] = await Promise.all([
    prisma.room.findMany({
      select: { roomType: { select: { name: true } } },
    }),
    prisma.$queryRaw<
      Array<{ violations: number }>
    >`SELECT COUNT(*) AS violations
      FROM room_type_night_capacity
      WHERE capacityUnits < 0
         OR blockedUnits < 0
         OR reservedUnits < 0
         OR blockedUnits + reservedUnits > capacityUnits`,
    prisma.reservation.findMany({
      where: {
        reference: {
          in: ["AIRAC5BA644CEDFA", "AIRA579F6EF3AD74"],
        },
      },
      select: {
        id: true,
        reference: true,
        channel: true,
        status: true,
        paymentPreference: true,
        payment: { select: { status: true } },
        folio: { select: { status: true } },
      },
      orderBy: { reference: "asc" },
    }),
  ]);

  const distribution = new Map<string, number>();
  for (const room of rooms) {
    const name = room.roomType?.name ?? "UNASSIGNED";
    distribution.set(name, (distribution.get(name) ?? 0) + 1);
  }
  const expectedDistribution = {
    Superior: 20,
    Deluxe: 18,
    Executive: 12,
    "Junior Suite": 10,
    UNASSIGNED: 0,
  };
  const actualDistribution = Object.fromEntries(
    Object.keys(expectedDistribution).map((name) => [
      name,
      distribution.get(name) ?? 0,
    ]),
  );
  const isExpectedQaBaseline =
    qaReservations.length === 2 &&
    qaReservations.some(
      (reservation) =>
        reservation.reference === "AIRAC5BA644CEDFA" &&
        reservation.channel === "WEBSITE" &&
        reservation.status === "PENDING_PAYMENT",
    ) &&
    qaReservations.some(
      (reservation) =>
        reservation.reference === "AIRA579F6EF3AD74" &&
        reservation.channel === "WALK_IN" &&
        reservation.status === "PENDING_PAYMENT",
    );

  console.log(JSON.stringify({
    database: connectedTarget.databaseName,
    port: Number(connectedTarget.port),
    rooms: rooms.length,
    roomDistribution: actualDistribution,
    inventoryViolationRows: Number(capacities[0].violations),
    v27QaReservations: qaReservations.map((reservation) => ({
      id: reservation.id,
      reference: reservation.reference,
      source: reservation.channel,
      status: reservation.status,
      paymentPreference: reservation.paymentPreference,
      paymentStatus: reservation.payment?.status ?? null,
      folioStatus: reservation.folio?.status ?? null,
    })),
    baselineMatches: rooms.length === 60 &&
      Object.entries(expectedDistribution).every(
        ([name, count]) => actualDistribution[name as keyof typeof expectedDistribution] === count,
      ) &&
      Number(capacities[0].violations) === 0 &&
      isExpectedQaBaseline,
  }, null, 2));
  if (
    rooms.length !== 60 ||
    Object.entries(expectedDistribution).some(
      ([name, count]) => actualDistribution[name as keyof typeof expectedDistribution] !== count,
    ) ||
    Number(capacities[0].violations) !== 0 ||
    !isExpectedQaBaseline
  ) {
    throw new Error("The read-only development baseline check did not match V2.7.");
  }
} finally {
  await prisma.$disconnect();
}
