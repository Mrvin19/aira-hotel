import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthorizationError,
  requirePermission,
} from "@/server/auth/authorization";
import { provisionStaffAccount } from "@/server/staff/provision";
import { POST } from "./route";

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: class AuthorizationError extends Error {
    constructor(
      readonly statusCode: 401 | 403,
      message: string,
    ) {
      super(message);
      this.name = "AuthorizationError";
    }
  },
  requirePermission: vi.fn(),
}));

vi.mock("@/server/staff/provision", () => ({
  provisionStaffAccount: vi.fn(),
  StaffEmailAlreadyExistsError: class StaffEmailAlreadyExistsError extends Error {},
}));

const validPayload = {
  name: "Front Desk Staff",
  email: "frontdesk@example.test",
  password: "A sufficiently long staff password",
  role: "FRONT_DESK",
  isActive: true,
};

function createRequest(
  payload: unknown = validPayload,
  origin = "http://localhost:3000",
) {
  return new Request("http://localhost:3000/api/staff/provision", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

describe("staff provisioning route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(48));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.mocked(requirePermission).mockReset();
    vi.mocked(provisionStaffAccount).mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects requests without the trusted browser origin", async () => {
    const response = await POST(createRequest(validPayload, "https://evil.test"));

    expect(response.status).toBe(403);
    expect(requirePermission).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated and unauthorized direct endpoint calls", async () => {
    vi.mocked(requirePermission).mockRejectedValueOnce(
      new AuthorizationError(401, "Authentication required."),
    );
    const anonymousResponse = await POST(createRequest());
    expect(anonymousResponse.status).toBe(401);

    vi.mocked(requirePermission).mockRejectedValueOnce(
      new AuthorizationError(403, "Insufficient permission."),
    );
    const managerResponse = await POST(createRequest());
    expect(managerResponse.status).toBe(403);
    expect(provisionStaffAccount).not.toHaveBeenCalled();
  });

  it("provisions only validated staff data after the permission check", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      userId: "admin-id",
      name: "AIRA Admin",
      email: "admin@example.test",
      role: "ADMIN",
    });

    const response = await POST(createRequest());

    expect(response.status).toBe(201);
    expect(requirePermission).toHaveBeenCalledWith(
      "staff.manage",
      expect.any(Headers),
    );
    expect(provisionStaffAccount).toHaveBeenCalledWith(
      "admin-id",
      expect.objectContaining({
        email: "frontdesk@example.test",
        role: "FRONT_DESK",
        isActive: true,
      }),
    );
  });

  it("rejects unrecognized roles before calling the provisioning service", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      userId: "admin-id",
      name: "AIRA Admin",
      email: "admin@example.test",
      role: "ADMIN",
    });

    const response = await POST(
      createRequest({ ...validPayload, role: "OWNER" }),
    );

    expect(response.status).toBe(400);
    expect(provisionStaffAccount).not.toHaveBeenCalled();
  });

  it("rejects oversized provisioning payloads before parsing or creating an account", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      userId: "admin-id",
      name: "AIRA Admin",
      email: "admin@example.test",
      role: "ADMIN",
    });
    const request = new Request("http://localhost:3000/api/staff/provision", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify({ ...validPayload, name: "x".repeat(70_000) }),
    });

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(provisionStaffAccount).not.toHaveBeenCalled();
  });
});
