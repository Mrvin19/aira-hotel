import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requirePermissionMock, verifyCheckoutOtpMock, checkOutMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(readonly statusCode: 401 | 403, message: string) {
        super(message);
        this.name = "AuthorizationError";
      }
    }
    return {
      requirePermissionMock: vi.fn(),
      verifyCheckoutOtpMock: vi.fn(),
      checkOutMock: vi.fn(),
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requirePermission: requirePermissionMock,
}));

vi.mock("@/server/guest/otp", () => ({
  verifyCheckoutOtp: verifyCheckoutOtpMock,
}));

vi.mock("@/server/operations/lifecycle-service", () => ({
  checkOutReservation: checkOutMock,
}));

vi.mock("@/server/operations/room-service", () => ({
  RoomOperationError: class RoomOperationError extends Error {},
}));

import { POST } from "./route";

function request(body: unknown) {
  return new Request(
    "http://localhost:3000/api/staff/reservations/AIRA1234567890/check-out",
    {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
}

describe("checkout OTP route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requirePermissionMock.mockReset();
    verifyCheckoutOtpMock.mockReset();
    checkOutMock.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("rejects checkout without a valid OTP payload", async () => {
    requirePermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });

    const response = await POST(request({}), {
      params: Promise.resolve({ reference: "AIRA1234567890" }),
    });

    expect(response.status).toBe(400);
    expect(verifyCheckoutOtpMock).not.toHaveBeenCalled();
    expect(checkOutMock).not.toHaveBeenCalled();
  });

  it("rejects checkout when server OTP verification fails", async () => {
    requirePermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });
    verifyCheckoutOtpMock.mockResolvedValue({ verified: false });

    const response = await POST(request({ checkoutOtp: "123456" }), {
      params: Promise.resolve({ reference: "AIRA1234567890" }),
    });

    expect(response.status).toBe(403);
    expect(checkOutMock).not.toHaveBeenCalled();
  });

  it("allows checkout only after server OTP verification succeeds", async () => {
    requirePermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });
    verifyCheckoutOtpMock.mockResolvedValue({ verified: true });
    checkOutMock.mockResolvedValue({
      reference: "AIRA1234567890",
      checkedOutAt: "2026-12-14T12:00:00.000Z",
    });

    const response = await POST(
      request({ checkoutOtp: "123456", lateReason: "Guest requested late checkout." }),
      { params: Promise.resolve({ reference: "AIRA1234567890" }) },
    );

    expect(response.status).toBe(200);
    expect(verifyCheckoutOtpMock).toHaveBeenCalledWith({
      reference: "AIRA1234567890",
      otp: "123456",
    });
    expect(checkOutMock).toHaveBeenCalledWith(
      expect.objectContaining({
        reservationReference: "AIRA1234567890",
        actorUserId: "front-desk-user",
      }),
    );
  });
});
