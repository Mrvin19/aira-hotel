import "dotenv/config";
import { safeErrorSummary } from "../src/lib/utils/safe-error-summary";

let prisma: typeof import("../src/server/db/client").prisma | undefined;

try {
  const database = await import("../src/server/db/client");
  prisma = database.prisma;
  const rows = await prisma.$queryRaw<Array<{ result: number }>>`SELECT 1 AS result`;

  if (Number(rows[0]?.result) !== 1) {
    throw new Error("Unexpected result from the database smoke query.");
  }

  console.log("Database smoke test passed: Prisma Client queried MySQL.");
} catch (error) {
  console.error(
    `Database smoke test failed (${safeErrorSummary(error)}). Check the local database and DATABASE_URL; connection details were not printed.`,
  );
  process.exitCode = 1;
} finally {
  await prisma?.$disconnect();
}
