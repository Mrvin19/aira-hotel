import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requirePermissionMock, decideStaffCancellationMock } = vi.hoisted(() => ({
  requirePermissionMock: vi.fn(),
  decideStaffCancellationMock: vi.fn(),
}));

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {
    constructor(readonly statusCode: 401 | 403, message: string) {
      super(message);
      this.name = "AuthorizationError";
    }
  },
  requirePermission: requirePermissionMock,
}));

vi.mock("@/server/guest/cancellation", () => ({
  GuestCancellationError: class GuestCancellationError extends Error {},
  decideStaffCancellation: decideStaffCancellationMock,
}));

import { POST } from "./route";

function request(options: {
  origin?: string;
  contentType?: string;
} = {}) {
  return new Request("http://localhost:3000/api/staff/reservations/AIRA123/cancellation", {
    method: "POST",
    headers: {
      ...(options.origin ? { origin: options.origin } : {}),
      ...(options.contentType ? { "content-type": options.contentType } : {}),
    },
    body: JSON.stringify({ action: "deny" }),
  });
}

describe("staff cancellation decision origin checks", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requirePermissionMock.mockReset().mockResolvedValue({ userId: "staff-user" });
    decideStaffCancellationMock.mockReset().mockResolvedValue({ status: "CANCELLED" });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("rejects cross-origin requests before authorizing or applying a decision", async () => {
    const response = await POST(request({
      origin: "https://evil.example",
      contentType: "application/json",
    }), { params: Promise.resolve({ reference: "AIRA123" }) });

    expect(response.status).toBe(403);
    expect(requirePermissionMock).not.toHaveBeenCalled();
    expect(decideStaffCancellationMock).not.toHaveBeenCalled();
  });

  it("rejects non-JSON requests before authorizing or applying a decision", async () => {
    const response = await POST(request({
      origin: "http://localhost:3000",
      contentType: "text/plain",
    }), { params: Promise.resolve({ reference: "AIRA123" }) });

    expect(response.status).toBe(415);
    expect(requirePermissionMock).not.toHaveBeenCalled();
    expect(decideStaffCancellationMock).not.toHaveBeenCalled();
  });

  it("accepts a trusted JSON decision from an authorized staff member", async () => {
    const response = await POST(request({
      origin: "http://localhost:3000",
      contentType: "application/json; charset=utf-8",
    }), { params: Promise.resolve({ reference: "AIRA123" }) });

    expect(response.status).toBe(200);
    expect(decideStaffCancellationMock).toHaveBeenCalledWith({
      reference: "AIRA123",
      action: "deny",
      actorUserId: "staff-user",
      note: undefined,
    });
  });
});
