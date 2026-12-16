import "dotenv/config";
import { safeErrorSummary } from "../src/lib/utils/safe-error-summary";

let prisma: typeof import("../src/server/db/client").prisma | undefined;

try {
  const database = await import("../src/server/db/client");
  prisma = database.prisma;
  const { auth } = await import("../src/server/auth");
  const session = await auth.api.getSession({
    headers: new Headers(),
  });

  if (session !== null) {
    throw new Error("Expected an unauthenticated smoke-test session.");
  }

  console.log(
    "Better Auth smoke test passed: Prisma/MySQL session lookup returned no session.",
  );
} catch (error) {
  console.error(
    `Better Auth smoke test failed (${safeErrorSummary(error)}). Check auth configuration and the local database schema; sensitive details were not printed.`,
  );
  process.exitCode = 1;
} finally {
  await prisma?.$disconnect();
}
