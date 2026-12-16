import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  reservationFindUnique: vi.fn(),
  challengeFindUnique: vi.fn(),
  challengeUpdateMany: vi.fn(),
  challengeCreate: vi.fn(),
  challengeUpdate: vi.fn(),
  accessCreate: vi.fn(),
  executeRaw: vi.fn(),
  queryRaw: vi.fn(),
  lockRaw: vi.fn(),
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    reservation: { findUnique: mocks.reservationFindUnique },
    guestOtpChallenge: {
      findUnique: mocks.challengeFindUnique,
      updateMany: mocks.challengeUpdateMany,
      create: mocks.challengeCreate,
      update: mocks.challengeUpdate,
    },
    guestAccessSession: { create: mocks.accessCreate },
    $executeRaw: mocks.executeRaw,
    $queryRaw: mocks.queryRaw,
    $transaction: vi.fn((callback: (transaction: object) => unknown) =>
      callback({
        $queryRaw: mocks.lockRaw,
        guestOtpChallenge: {
          findUnique: mocks.challengeFindUnique,
          updateMany: mocks.challengeUpdateMany,
        },
        guestAccessSession: { create: mocks.accessCreate },
      }),
    ),
  },
}));

import { requestCheckoutOtp, verifyCheckoutOtp } from "./otp";

const secret = "a".repeat(48);

function hash(value: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

describe("checkout guest OTP", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.clearAllMocks();
    mocks.executeRaw.mockResolvedValue(1);
    mocks.queryRaw.mockResolvedValue([{ attemptCount: 1 }]);
    mocks.lockRaw.mockResolvedValue([{ id: "challenge-1" }]);
    mocks.challengeUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("accepts a valid unexpired single-use checkout OTP", async () => {
    mocks.reservationFindUnique.mockResolvedValue({
      id: "reservation-1",
      reference: "AIRA123",
      rooms: [{
        guests: [{ email: "guest@example.test" }],
      }],
    });
    const otp = "123456";
    mocks.challengeFindUnique.mockResolvedValue({
      id: "challenge-1",
      attemptCount: 0,
      maxAttempts: 5,
      codeHash: hash(`reservation-1:${hash("guest@example.test")}:${otp}`),
    });

    const result = await verifyCheckoutOtp({
      reference: "AIRA123",
      otp,
      now: new Date("2026-12-14T10:00:00Z"),
    });

    expect(result.verified).toBe(true);
    expect(mocks.challengeUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          usedAt: expect.any(Date),
          invalidatedAt: expect.any(Date),
        }),
      }),
    );
    expect(mocks.accessCreate).toHaveBeenCalledOnce();
  });

  it("rejects invalid and expired or reused checkout OTP challenges", async () => {
    mocks.reservationFindUnique.mockResolvedValue({
      id: "reservation-1",
      reference: "AIRA123",
      rooms: [{ guests: [{ email: "guest@example.test" }] }],
    });
    mocks.challengeFindUnique.mockResolvedValue({
      id: "challenge-1",
      attemptCount: 0,
      maxAttempts: 5,
      codeHash: hash(`reservation-1:${hash("guest@example.test")}:654321`),
    });
    await expect(verifyCheckoutOtp({
      reference: "AIRA123",
      otp: "123456",
    })).resolves.toMatchObject({ verified: false });

    mocks.lockRaw.mockResolvedValueOnce([]);
    await expect(verifyCheckoutOtp({
      reference: "AIRA123",
      otp: "654321",
    })).resolves.toMatchObject({ verified: false });
  });

  it("invalidates the challenge on the final incorrect attempt", async () => {
    mocks.reservationFindUnique.mockResolvedValue({
      id: "reservation-1",
      reference: "AIRA123",
      rooms: [{ guests: [{ email: "guest@example.test" }] }],
    });
    mocks.challengeFindUnique.mockResolvedValue({
      id: "challenge-1",
      attemptCount: 4,
      maxAttempts: 5,
      codeHash: hash(`reservation-1:${hash("guest@example.test")}:654321`),
    });

    await expect(verifyCheckoutOtp({
      reference: "AIRA123",
      otp: "123456",
    })).resolves.toMatchObject({ verified: false });

    expect(mocks.challengeUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          attemptCount: { increment: 1 },
          invalidatedAt: expect.any(Date),
        }),
      }),
    );
    expect(mocks.accessCreate).not.toHaveBeenCalled();
  });

  it("invalidates previous challenge and requests a new checkout OTP through the provider", async () => {
    mocks.reservationFindUnique.mockResolvedValue({
      id: "reservation-1",
      reference: "AIRA123",
      rooms: [{ guests: [{ email: "guest@example.test" }] }],
    });
    mocks.challengeCreate.mockResolvedValue({ id: "challenge-2" });
    const sender = vi.fn().mockResolvedValue({ delivered: true });

    const result = await requestCheckoutOtp({
      reference: "AIRA123",
      sender,
      now: new Date("2026-12-14T10:00:00Z"),
    });

    expect(result.delivered).toBe(true);
    expect(mocks.challengeUpdateMany).toHaveBeenCalled();
    expect(sender).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "guest@example.test",
        reservationReference: "AIRA123",
        purpose: "CHECKOUT",
      }),
    );
  });
});
