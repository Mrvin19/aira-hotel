import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@/generated/prisma/client";
import { getDatabaseConnectionOptions } from "./test-database";

function createAdapter() {
  return new PrismaMariaDb({
    ...getDatabaseConnectionOptions(process.env),
    connectionLimit: 5,
    acquireTimeout: 10_000,
    connectTimeout: 5_000,
    idleTimeout: 300,
  });
}

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: createAdapter(),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
