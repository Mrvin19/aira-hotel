import "dotenv/config";
import { getDatabaseConnectionOptions } from "../src/server/db/test-database";

if (
  process.env.NODE_ENV === "test" ||
  process.env.AIRA_TEST_DATABASE_MODE === "1"
) {
  throw new Error("Pre-migration snapshot must use normal development configuration.");
}

const configuredTarget = getDatabaseConnectionOptions(process.env);
if (
  configuredTarget.database !== "aira_hotel" ||
  configuredTarget.host !== "127.0.0.1" ||
  configuredTarget.port !== 3306
) {
  throw new Error("Snapshot is restricted to local 127.0.0.1:3306/aira_hotel.");
}

const { prisma } = await import("../src/server/db/client");

try {
  const [connectedTarget] = await prisma.$queryRaw<
    Array<{ db_name: string; server_host: string; port: number }>
  >`SELECT DATABASE() AS db_name, @@hostname AS server_host, @@port AS port`;
  if (
    connectedTarget.db_name !== "aira_hotel" ||
    Number(connectedTarget.port) !== 3306
  ) {
    throw new Error("MySQL connection did not match the guarded target.");
  }

  const [counts] = await prisma.$queryRaw<
    Array<Record<string, bigint | number>>
  >`SELECT
    (SELECT COUNT(*) FROM reservations) AS reservations,
    (SELECT COUNT(*) FROM payments) AS payments,
    (SELECT COUNT(*) FROM reservation_room_guests) AS guests,
    (SELECT COUNT(*) FROM rooms) AS rooms,
    (SELECT COUNT(*) FROM reservation_audit_log) AS reservation_audit_logs,
    (SELECT COUNT(*) FROM payment_audit_log) AS payment_audit_logs,
    (SELECT COUNT(*) FROM payment_webhook_events) AS payment_webhook_events,
    (SELECT COUNT(*) FROM room_type_night_capacity) AS capacity_rows,
    (SELECT COALESCE(SUM(capacityUnits), 0) FROM room_type_night_capacity) AS capacity_units,
    (SELECT COALESCE(SUM(blockedUnits), 0) FROM room_type_night_capacity) AS blocked_units,
    (SELECT COALESCE(SUM(reservedUnits), 0) FROM room_type_night_capacity) AS reserved_units,
    (SELECT COUNT(*) FROM room_type_night_capacity
      WHERE capacityUnits < 0 OR blockedUnits < 0 OR reservedUnits < 0
        OR blockedUnits + reservedUnits > capacityUnits) AS inventory_violations`;

  const roomDistribution = await prisma.$queryRaw<
    Array<{ room_type: string; room_count: bigint | number }>
  >`SELECT COALESCE(room_types.name, 'UNASSIGNED') AS room_type,
      COUNT(rooms.id) AS room_count
    FROM rooms
    LEFT JOIN room_types ON room_types.id = rooms.roomTypeId
    GROUP BY room_types.name
    ORDER BY room_types.name`;

  const schema = await prisma.$queryRaw<
    Array<{ TABLE_NAME: string; COLUMN_NAME: string; COLUMN_TYPE: string }>
  >`SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND (
        (TABLE_NAME = 'reservations' AND COLUMN_NAME = 'paymentPreference')
        OR (TABLE_NAME = 'guest_otp_challenges' AND COLUMN_NAME = 'purpose')
      )
    ORDER BY TABLE_NAME, COLUMN_NAME`;

  const folioTables = await prisma.$queryRaw<
    Array<{ TABLE_NAME: string }>
  >`SELECT TABLE_NAME
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN (
        'guest_folios',
        'guest_folio_charges',
        'guest_folio_payment_allocations',
        'guest_folio_audit_log'
      )
    ORDER BY TABLE_NAME`;

  const folioConstraints = await prisma.$queryRaw<
    Array<{
      TABLE_NAME: string;
      CONSTRAINT_NAME: string;
      CONSTRAINT_TYPE: string;
    }>
  >`SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN (
        'guest_folios',
        'guest_folio_charges',
        'guest_folio_payment_allocations',
        'guest_folio_audit_log'
      )
    ORDER BY TABLE_NAME, CONSTRAINT_TYPE, CONSTRAINT_NAME`;

  const folioIndexes = await prisma.$queryRaw<
    Array<{ TABLE_NAME: string; INDEX_NAME: string; NON_UNIQUE: number }>
  >`SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN (
        'guest_folios',
        'guest_folio_charges',
        'guest_folio_payment_allocations',
        'guest_folio_audit_log'
      )
    ORDER BY TABLE_NAME, INDEX_NAME`;

  const migrationRows = await prisma.$queryRaw<
    Array<{
      migration_name: string;
      finished_at: Date | null;
      rolled_back_at: Date | null;
    }>
  >`SELECT migration_name, finished_at, rolled_back_at
    FROM _prisma_migrations`;
  const appliedMigrations = new Set(
    migrationRows
      .filter((migration) => migration.finished_at && !migration.rolled_back_at)
      .map((migration) => migration.migration_name),
  );
  const approvedMigrations = [
    "20261214093000_checkout_folio",
    "20261216184500_reservation_payment_preference",
  ];
  const migrationStatus = {
    appliedCount: appliedMigrations.size,
    approvedPending: approvedMigrations.filter(
      (migration) => !appliedMigrations.has(migration),
    ),
  };

  console.log(JSON.stringify({
    target: {
      database: connectedTarget.db_name,
      configuredHost: configuredTarget.host,
      configuredPort: configuredTarget.port,
      serverHost: connectedTarget.server_host,
    },
    counts,
    roomDistribution,
    schema,
    folioTables,
    folioConstraints,
    folioIndexes,
    migrationStatus,
  }, (_key, value: unknown) => typeof value === "bigint" ? Number(value) : value, 2));
} finally {
  await prisma.$disconnect();
}
