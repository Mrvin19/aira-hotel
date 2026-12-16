import "dotenv/config";
import { safeErrorSummary } from "../src/lib/utils/safe-error-summary";

async function main() {
  const [{ runReservationMaintenance }, { prisma }] = await Promise.all([
    import("../src/server/reservations/expiry"),
    import("../src/server/db/client"),
  ]);

  try {
    const result = await runReservationMaintenance();
    console.log(
      `Reservation maintenance completed: ${result.expiredReservations} expired reservation(s); ${result.removedRateLimitBuckets} old rate-limit bucket(s) removed.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    `Reservation maintenance failed (${safeErrorSummary(error)}).`,
  );
  process.exitCode = 1;
});
