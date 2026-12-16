import { createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/server/db/client";
import { getAuthEnv } from "@/lib/env/server";
import { sendGuestOtpEmail } from "@/server/email/service";

export interface GuestLookupResult {
  delivered: boolean;
  message: string;
}

export async function requestGuestOtp(input: {
  reference: string;
  email: string;
  purpose: "BOOKING_LOOKUP" | "CANCELLATION" | "CHECKOUT";
  now?: Date;
  sender?: typeof sendGuestOtpEmail;
}): Promise<GuestLookupResult> {
  const now = input.now ?? new Date();
  const normalizedEmail = input.email.trim().toLowerCase();
  const emailHash = hashGuestValue(normalizedEmail);
  const reservation = await prisma.reservation.findUnique({
    where: { reference: input.reference.trim().toUpperCase() },
    select: {
      id: true,
      reference: true,
      rooms: {
        select: {
          guests: {
            where: { isPrimary: true },
            select: { email: true },
          },
        },
      },
    },
  });
  const registeredEmail = reservation?.rooms
    .flatMap((room) => room.guests)
    .map((guest) => guest.email?.trim().toLowerCase())
    .find((email) => email === normalizedEmail);

  if (reservation && registeredEmail) {
    if (!(await consumeGuestRateLimit(reservation.id, emailHash, "request", now, 3))) {
      return enumerationSafeResult();
    }

    await prisma.guestOtpChallenge.updateMany({
      where: {
        reservationId: reservation.id,
        emailHash,
        purpose: input.purpose,
        usedAt: null,
        invalidatedAt: null,
      },
      data: { invalidatedAt: now },
    });

    const otp = String(randomBytes(4).readUInt32BE(0) % 900000 + 100000);
    const codeHash = hashGuestValue(`${reservation.id}:${emailHash}:${otp}`);
    const expiresAt = new Date(now.getTime() + 10 * 60_000);
    const challenge = await prisma.guestOtpChallenge.create({
      data: {
        reservationId: reservation.id,
        emailHash,
        purpose: input.purpose,
        codeHash,
        expiresAt,
      },
    });

    const delivery = await (input.sender ?? sendGuestOtpEmail)({
      to: registeredEmail,
      reservationReference: reservation.reference,
      otp,
      purpose: input.purpose,
    });
    if (delivery.delivered) {
      await prisma.guestOtpChallenge.update({
        where: { id: challenge.id },
        data: { providerSentAt: now },
      });
    }
  }

  return enumerationSafeResult();
}

export async function requestCheckoutOtp(input: {
  reference: string;
  now?: Date;
  sender?: typeof sendGuestOtpEmail;
}) {
  const reservation = await prisma.reservation.findUnique({
    where: { reference: input.reference.trim().toUpperCase() },
    select: {
      rooms: {
        select: {
          guests: {
            where: { isPrimary: true },
            select: { email: true },
          },
        },
      },
    },
  });
  const email = reservation?.rooms
    .flatMap((room) => room.guests)
    .map((guest) => guest.email)
    .find((value): value is string => Boolean(value));
  if (!email) {
    return enumerationSafeResult();
  }
  return requestGuestOtp({
    reference: input.reference,
    email,
    purpose: "CHECKOUT",
    now: input.now,
    sender: input.sender,
  });
}

export async function verifyCheckoutOtp(input: {
  reference: string;
  otp: string;
  now?: Date;
}) {
  const reservation = await prisma.reservation.findUnique({
    where: { reference: input.reference.trim().toUpperCase() },
    select: {
      rooms: {
        select: {
          guests: {
            where: { isPrimary: true },
            select: { email: true },
          },
        },
      },
    },
  });
  const email = reservation?.rooms
    .flatMap((room) => room.guests)
    .map((guest) => guest.email)
    .find((value): value is string => Boolean(value));
  if (!email) {
    return { verified: false, reservationReference: input.reference };
  }
  return verifyGuestOtp({
    reference: input.reference,
    email,
    otp: input.otp,
    purpose: "CHECKOUT",
    now: input.now,
  });
}

export async function verifyGuestOtp(input: {
  reference: string;
  email: string;
  otp: string;
  purpose: "BOOKING_LOOKUP" | "CANCELLATION" | "CHECKOUT";
  now?: Date;
}): Promise<{ verified: boolean; accessToken?: string; reservationReference: string }> {
  const now = input.now ?? new Date();
  const normalizedEmail = input.email.trim();
  const normalizedEmailSafe = normalizedEmail.toLowerCase();
  const emailHash = hashGuestValue(normalizedEmailSafe);
  const reference = input.reference.trim().toUpperCase();

  const reservation = await prisma.reservation.findUnique({
    where: { reference },
    select: {
      id: true,
      reference: true,
      rooms: {
        select: {
          guests: {
            where: { isPrimary: true },
            select: { email: true },
          },
        },
      },
    },
  });
  if (!reservation) {
    await consumeGuestRateLimit(reference, emailHash, "verify", now, 5);
    return { verified: false, reservationReference: reference };
  }
  if (
    !reservation.rooms
      .flatMap((room) => room.guests)
      .some((guest) => guest.email?.trim().toLowerCase() === normalizedEmailSafe)
  ) {
    await consumeGuestRateLimit(reservation.id, emailHash, "verify", now, 5);
    return { verified: false, reservationReference: reference };
  }
  if (!(await consumeGuestRateLimit(reservation.id, emailHash, "verify", now, 5))) {
    return { verified: false, reservationReference: reference };
  }

  const submittedHash = hashGuestValue(
    `${reservation.id}:${emailHash}:${input.otp.trim()}`,
  );
  const accessToken = await prisma.$transaction(async (transaction) => {
    const [lockedChallenge] = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM guest_otp_challenges
      WHERE reservationId = ${reservation.id}
        AND emailHash = ${emailHash}
        AND purpose = ${input.purpose}
        AND usedAt IS NULL
        AND invalidatedAt IS NULL
        AND expiresAt > ${now}
        AND providerSentAt IS NOT NULL
      ORDER BY createdAt DESC
      LIMIT 1
      FOR UPDATE
    `;
    if (!lockedChallenge) return null;

    const challenge = await transaction.guestOtpChallenge.findUnique({
      where: { id: lockedChallenge.id },
      select: {
        id: true,
        codeHash: true,
        attemptCount: true,
        maxAttempts: true,
      },
    });
    if (!challenge) return null;

    if (challenge.attemptCount >= challenge.maxAttempts) {
      await transaction.guestOtpChallenge.updateMany({
        where: {
          id: challenge.id,
          usedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });
      return null;
    }

    const valid = timingSafeHashEqual(challenge.codeHash, submittedHash);
    const updated = await transaction.guestOtpChallenge.updateMany({
      where: {
        id: challenge.id,
        usedAt: null,
        invalidatedAt: null,
        expiresAt: { gt: now },
        providerSentAt: { not: null },
        attemptCount: { lt: challenge.maxAttempts },
      },
      data: {
        attemptCount: { increment: 1 },
        ...(valid || challenge.attemptCount + 1 >= challenge.maxAttempts
          ? {
              ...(valid ? { usedAt: now } : {}),
              invalidatedAt: now,
            }
          : {}),
      },
    });
    if (updated.count !== 1 || !valid) return null;

    const token = randomBytes(32).toString("base64url");
    await transaction.guestAccessSession.create({
      data: {
        reservationId: reservation.id,
        emailHash,
        tokenHash: hashGuestValue(token),
        expiresAt: new Date(now.getTime() + 15 * 60_000),
      },
    });
    return token;
  });

  if (!accessToken) {
    return { verified: false, reservationReference: reference };
  }

  return { verified: true, accessToken, reservationReference: reference };
}

export async function validateGuestAccess(
  reference: string,
  accessToken: string | undefined,
  now = new Date(),
) {
  if (!accessToken) {
    return null;
  }
  const tokenHash = hashGuestValue(accessToken);
  const session = await prisma.guestAccessSession.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: { gt: now },
      reservation: { reference: reference.trim().toUpperCase() },
    },
    select: { id: true, reservationId: true, emailHash: true },
  });
  return session;
}

export async function revokeGuestAccess(token: string, now = new Date()) {
  await prisma.guestAccessSession.updateMany({
    where: { tokenHash: hashGuestValue(token), revokedAt: null },
    data: { revokedAt: now },
  });
}

function enumerationSafeResult(): GuestLookupResult {
  return {
    delivered: true,
    message:
      "If the reservation code and email match, a verification code has been sent.",
  };
}

async function consumeGuestRateLimit(
  reservationKey: string,
  emailHash: string,
  scope: "request" | "verify",
  now: Date,
  limit: number,
): Promise<boolean> {
  const keyHash = hashGuestValue(`${scope}:${reservationKey}:${emailHash}`);
  await prisma.$executeRaw`
    INSERT INTO guest_booking_rate_limits
      (keyHash, windowStartedAt, attemptCount, updatedAt)
    VALUES
      (${keyHash}, UTC_TIMESTAMP(3), 1, UTC_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE
      attemptCount = IF(
        windowStartedAt <= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE),
        1,
        attemptCount + 1
      ),
      windowStartedAt = IF(
        windowStartedAt <= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE),
        UTC_TIMESTAMP(3),
        windowStartedAt
      ),
      updatedAt = UTC_TIMESTAMP(3)
  `;
  const [bucket] = await prisma.$queryRaw<Array<{ attemptCount: number }>>`
    SELECT attemptCount
    FROM guest_booking_rate_limits
    WHERE keyHash = ${keyHash}
  `;
  return Number(bucket?.attemptCount ?? limit + 1) <= limit;
}

function hashGuestValue(value: string): string {
  return createHmac("sha256", getAuthEnv().BETTER_AUTH_SECRET)
    .update(value)
    .digest("hex");
}

function timingSafeHashEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}
