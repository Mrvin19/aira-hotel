import { createHmac } from "node:crypto";
import { getAuthEnv } from "@/lib/env/server";
import { prisma } from "@/server/db/client";

export async function consumePublicBookingAttempt(
  request: Request,
  scope: "availability" | "create",
  limit: number,
): Promise<boolean> {
  const secret = getAuthEnv().BETTER_AUTH_SECRET;
  const clientAddress = getClientAddress(request);
  const keyHash = createHmac("sha256", secret)
    .update(`${scope}:${clientAddress}`)
    .digest("hex");

  await prisma.$executeRaw`
    INSERT INTO public_booking_rate_limits
      (keyHash, windowStartedAt, attemptCount, updatedAt)
    VALUES
      (${keyHash}, UTC_TIMESTAMP(3), 1, UTC_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE
      attemptCount = IF(
        windowStartedAt <= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 10 MINUTE),
        1,
        attemptCount + 1
      ),
      windowStartedAt = IF(
        windowStartedAt <= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 10 MINUTE),
        UTC_TIMESTAMP(3),
        windowStartedAt
      ),
      updatedAt = UTC_TIMESTAMP(3)
  `;

  const [bucket] = await prisma.$queryRaw<Array<{ attemptCount: number }>>`
    SELECT attemptCount
    FROM public_booking_rate_limits
    WHERE keyHash = ${keyHash}
  `;

  return Number(bucket?.attemptCount ?? limit + 1) <= limit;
}

export async function removeOldPublicBookingRateLimits(
  before: Date,
): Promise<number> {
  const result = await prisma.publicBookingRateLimit.deleteMany({
    where: { updatedAt: { lt: before } },
  });
  return result.count;
}

function getClientAddress(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const address = forwardedFor?.split(",")[0]?.trim();
  return (
    address ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown-client-address"
  );
}
