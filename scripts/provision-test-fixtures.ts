import "dotenv/config";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";

loadDotenv();

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required.");
}

process.env.AIRA_TEST_DATABASE_MODE = "1";
process.env.DATABASE_URL = testDatabaseUrl;

const fixturePassword = "AiraTest2026!";

const [
  { getTestDatabaseConnectionOptions },
  { prisma },
  { bootstrapInitialAdmin, provisionStaffAccount },
] = await Promise.all([
  import("../src/server/db/test-database"),
  import("../src/server/db/client"),
  import("../src/server/staff/provision"),
]);

const target = getTestDatabaseConnectionOptions(testDatabaseUrl);
if (target.database !== "aira_hotel_test") {
  throw new Error("Test fixtures may only target aira_hotel_test.");
}

async function ensureFixtureAccounts() {
  const admin = await prisma.user.findUnique({
    where: { email: "admin.test@aira.example" },
  });
  if (!admin) {
    await bootstrapInitialAdmin({
      name: "AIRA Test Admin",
      email: "admin.test@aira.example",
      password: fixturePassword,
    });
  }

  const adminProfile = await prisma.user.findUnique({
    where: { email: "admin.test@aira.example" },
    select: { id: true },
  });
  if (!adminProfile) {
    throw new Error("Test administrator could not be provisioned.");
  }

  const staffFixtures = [
    {
      name: "AIRA Test Manager",
      email: "manager.test@aira.example",
      role: "MANAGER" as const,
    },
    {
      name: "AIRA Test Front Desk",
      email: "frontdesk.test@aira.example",
      role: "FRONT_DESK" as const,
    },
    {
      name: "AIRA Test Housekeeping",
      email: "housekeeping.test@aira.example",
      role: "HOUSEKEEPING" as const,
    },
  ];

  for (const staff of staffFixtures) {
    const existing = await prisma.user.findUnique({
      where: { email: staff.email },
      select: { id: true },
    });
    if (!existing) {
      await provisionStaffAccount(
        adminProfile.id,
        { ...staff, password: fixturePassword, isActive: true },
      );
    }
  }

  return { adminUserId: adminProfile.id };
}

async function ensureRoomDirectory() {
  const roomTypes = [
    {
      slug: "superior",
      name: "Superior",
      baseInventory: 20,
      pricePerNight: 550_000n,
      maxGuests: 2,
      breakfastIncludedFor: 0,
      additionalBreakfastPrice: 75_000n,
    },
    {
      slug: "deluxe",
      name: "Deluxe",
      baseInventory: 18,
      pricePerNight: 750_000n,
      maxGuests: 3,
      breakfastIncludedFor: 2,
      additionalBreakfastPrice: 75_000n,
    },
    {
      slug: "executive",
      name: "Executive",
      baseInventory: 12,
      pricePerNight: 1_000_000n,
      maxGuests: 3,
      breakfastIncludedFor: 2,
      additionalBreakfastPrice: 75_000n,
    },
    {
      slug: "junior-suite",
      name: "Junior Suite",
      baseInventory: 10,
      pricePerNight: 1_500_000n,
      maxGuests: 4,
      breakfastIncludedFor: 2,
      additionalBreakfastPrice: 75_000n,
    },
  ];

  const typeBySlug = new Map<string, string>();
  for (const type of roomTypes) {
    const saved = await prisma.roomType.upsert({
      where: { slug: type.slug },
      create: { id: randomUUID(), ...type },
      update: {
        name: type.name,
        baseInventory: type.baseInventory,
        pricePerNight: type.pricePerNight,
        maxGuests: type.maxGuests,
        breakfastIncludedFor: type.breakfastIncludedFor,
        additionalBreakfastPrice: type.additionalBreakfastPrice,
        isActive: true,
      },
      select: { id: true, slug: true },
    });
    typeBySlug.set(saved.slug, saved.id);
  }

  const distribution: Record<string, string[]> = {
    superior: [
      "101","102","103","104","105","106","107","108",
      "201","202","203","204","205","206",
      "301","302","303","304","401","402",
    ],
    deluxe: [
      "109","110","111","207","208","209","210",
      "305","306","307","308","403","404","405","406","501","502","503",
    ],
    executive: [
      "112","211","212","309","310","407","408","409",
      "504","505","506","507",
    ],
    "junior-suite": ["311","312","410","411","412","508","509","510","511","512"],
  };

  for (const [slug, roomNumbers] of Object.entries(distribution)) {
    for (const roomNumber of roomNumbers) {
      await prisma.room.upsert({
        where: { roomNumber },
        create: {
          id: randomUUID(),
          roomNumber,
          floor: Number(roomNumber[0]),
          roomTypeId: typeBySlug.get(slug),
          isActive: true,
          isOperationalReady: true,
          operationalStatus: "READY",
          housekeepingStatus: "INSPECTED",
          maintenanceStatus: "NONE",
        },
        update: {
          floor: Number(roomNumber[0]),
          roomTypeId: typeBySlug.get(slug),
          isActive: true,
        },
      });
    }
  }

  return typeBySlug;
}

try {
  const { adminUserId } = await ensureFixtureAccounts();
  await ensureRoomDirectory();
  console.log("Test-only fixture accounts and 60-room directory are ready.");
  console.log("Database: aira_hotel_test");
  console.log("Accounts: admin.test@aira.example, manager.test@aira.example, frontdesk.test@aira.example, housekeeping.test@aira.example");
  console.log("Test password: AiraTest2026!");
  console.log(`Admin user ID: ${adminUserId}`);
} finally {
  await prisma.$disconnect();
}
