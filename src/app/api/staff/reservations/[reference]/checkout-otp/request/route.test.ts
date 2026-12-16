import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requirePermissionMock, requestCheckoutOtpMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(readonly statusCode: 401 | 403, message: string) {
        super(message);
        this.name = "AuthorizationError";
      }
    }
    return {
      requirePermissionMock: vi.fn(),
      requestCheckoutOtpMock: vi.fn(),
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requirePermission: requirePermissionMock,
}));

vi.mock("@/server/guest/otp", () => ({
  requestCheckoutOtp: requestCheckoutOtpMock,
}));

import { POST } from "./route";

describe("checkout OTP request route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requirePermissionMock.mockReset();
    requestCheckoutOtpMock.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("requires checkout permission and requests OTP through the existing provider abstraction", async () => {
    requirePermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });
    requestCheckoutOtpMock.mockResolvedValue({
      delivered: true,
      message: "If eligible, checkout code sent.",
    });

    const response = await POST(
      new Request(
        "http://localhost:3000/api/staff/reservations/AIRA1234567890/checkout-otp/request",
        {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            "content-type": "application/json",
          },
        },
      ),
      { params: Promise.resolve({ reference: "AIRA1234567890" }) },
    );

    expect(response.status).toBe(200);
    expect(requestCheckoutOtpMock).toHaveBeenCalledWith({
      reference: "AIRA1234567890",
    });
  });
});
