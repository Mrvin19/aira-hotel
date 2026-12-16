import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { activateTestDatabase } from "@/server/db/test-database";

vi.mock("@/server/auth", () => ({ auth: {} }));

let prisma: PrismaClient;
let withInitialAdminBootstrapLock: typeof import("./provision").withInitialAdminBootstrapLock;

describe("initial administrator bootstrap lock", () => {
  beforeAll(async () => {
    activateTestDatabase();
    const [database, provision] = await Promise.all([
      import("@/server/db/client"),
      import("./provision"),
    ]);
    prisma = database.prisma;
    withInitialAdminBootstrapLock = provision.withInitialAdminBootstrapLock;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it("allows only one concurrent bootstrap attempt to create the initial admin", async () => {
    const lockName = `aira_hotel_admin_test_${randomUUID().replaceAll("-", "")}`;
    let adminExists = false;
    let successfulBootstraps = 0;
    let activeOperations = 0;
    let maximumConcurrentOperations = 0;

    async function attemptBootstrap() {
      return withInitialAdminBootstrapLock(async () => {
        if (adminExists) {
          throw new Error("An administrator already exists.");
        }

        activeOperations += 1;
        maximumConcurrentOperations = Math.max(
          maximumConcurrentOperations,
          activeOperations,
        );

        try {
          await new Promise((resolve) => setTimeout(resolve, 75));
          adminExists = true;
          successfulBootstraps += 1;
        } finally {
          activeOperations -= 1;
        }
      }, lockName);
    }

    const results = await Promise.allSettled([
      attemptBootstrap(),
      attemptBootstrap(),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(successfulBootstraps).toBe(1);
    expect(maximumConcurrentOperations).toBe(1);
  });
});
