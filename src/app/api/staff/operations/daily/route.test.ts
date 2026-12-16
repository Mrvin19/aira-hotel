import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAnyPermissionMock, getDailyOperationsMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(
        readonly statusCode: 401 | 403,
        message: string,
      ) {
        super(message);
        this.name = "AuthorizationError";
      }
    }

    return {
      requireAnyPermissionMock: vi.fn(),
      getDailyOperationsMock: vi.fn(),
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/reports/service", () => ({
  getDailyOperations: getDailyOperationsMock,
}));

import { GET } from "./route";

describe("daily operations endpoint", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(48));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    requireAnyPermissionMock.mockReset();
    getDailyOperationsMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("does not grant reservation and payment summaries to dashboard-only roles", async () => {
    requireAnyPermissionMock.mockRejectedValue(
      new AuthorizationErrorMock(403, "Insufficient permission."),
    );
    const request = new Request("http://localhost:3000/api/staff/operations/daily", {
      headers: { origin: "http://localhost:3000" },
    });

    const response = await GET(request);

    expect(response.status).toBe(403);
    expect(requireAnyPermissionMock).toHaveBeenCalledWith(
      ["occupancy.view", "reservations.view", "reservations.manage"],
      expect.any(Headers),
    );
    expect(getDailyOperationsMock).not.toHaveBeenCalled();
  });
});
