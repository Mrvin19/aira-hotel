import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAnyPermissionMock, getManagementSummaryMock } = vi.hoisted(() => ({
  requireAnyPermissionMock: vi.fn(),
  getManagementSummaryMock: vi.fn(),
}));

vi.mock("@/lib/env/server", () => ({
  getAuthEnv: () => ({ BETTER_AUTH_URL: "http://localhost:3000" }),
}));

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {},
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/reports/service", () => ({
  getManagementSummary: getManagementSummaryMock,
  reportRangeSchema: {
    safeParse: (value: unknown) => ({ success: true, data: value }),
  },
}));

import { GET } from "./route";

describe("manager report summary origin check", () => {
  beforeEach(() => {
    requireAnyPermissionMock.mockReset().mockResolvedValue({
      userId: "manager",
      role: "MANAGER",
    });
    getManagementSummaryMock.mockReset().mockResolvedValue({
      summary: { recognizedRevenue: 0 },
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("allows same-origin fetch metadata without an Origin header", async () => {
    const response = await GET(
      new Request(
        "http://localhost:3000/api/staff/reports/summary?startDate=2026-12-01&endDate=2026-12-14",
        { headers: { "sec-fetch-site": "same-origin" } },
      ),
    );

    expect(response.status).toBe(200);
    expect(requireAnyPermissionMock).toHaveBeenCalled();
  });

  it("rejects cross-origin summary requests", async () => {
    const response = await GET(
      new Request(
        "http://localhost:3000/api/staff/reports/summary?startDate=2026-12-01&endDate=2026-12-14",
        { headers: { origin: "https://untrusted.example" } },
      ),
    );

    expect(response.status).toBe(403);
    expect(requireAnyPermissionMock).not.toHaveBeenCalled();
  });
});
