import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAnyPermissionMock, recordOfflineMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(readonly statusCode: 401 | 403, message: string) {
        super(message);
        this.name = "AuthorizationError";
      }
    }
    return {
      requireAnyPermissionMock: vi.fn(),
      recordOfflineMock: vi.fn(),
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/payments/service", () => ({
  PaymentUnavailableError: class PaymentUnavailableError extends Error {},
  recordOfflinePayment: recordOfflineMock,
}));

import { POST } from "./route";

function request(body: unknown) {
  return new Request("http://localhost:3000/api/staff/payments/offline", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("offline payment route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requireAnyPermissionMock.mockReset();
    recordOfflineMock.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects cross-origin requests", async () => {
    const response = await POST(new Request(
      "http://localhost:3000/api/staff/payments/offline",
      { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" },
    ));
    expect(response.status).toBe(403);
  });

  it("requires offline payment permission before validating the operator action", async () => {
    requireAnyPermissionMock.mockRejectedValueOnce(
      new AuthorizationErrorMock(403, "Insufficient permission."),
    );
    const response = await POST(request({
      reference: "AIRA1234567890",
      amount: 550000,
      method: "CASH",
    }));
    expect(response.status).toBe(403);
    expect(recordOfflineMock).not.toHaveBeenCalled();
  });

  it("records exact full payment amount for authorized Front Desk", async () => {
    requireAnyPermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });
    recordOfflineMock.mockResolvedValue({
      reference: "AIRA1234567890",
      status: "PAID",
      paidAt: "2026-12-08T00:00:00.000Z",
    });
    const response = await POST(request({
      reference: "AIRA1234567890",
      amount: 550000,
      method: "BANK_TRANSFER",
      offlineReference: "TRANSFER-REFERENCE",
    }));
    expect(response.status).toBe(200);
    expect(recordOfflineMock).toHaveBeenCalledWith({
      reference: "AIRA1234567890",
      amount: 550000,
      method: "BANK_TRANSFER",
      offlineReference: "TRANSFER-REFERENCE",
      recordedByUserId: "front-desk-user",
    });
  });
});
