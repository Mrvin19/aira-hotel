import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthorizationError,
  requirePermission,
} from "@/server/auth/authorization";
import {
  previewOrApplyBulkRoomMapping,
  previewOrApplyRoomMappingRules,
} from "@/server/operations/room-service";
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

vi.mock("@/server/operations/room-service", () => ({
  previewOrApplyBulkRoomMapping: vi.fn(),
  previewOrApplyRoomMappingRules: vi.fn(),
  RoomOperationError: class RoomOperationError extends Error {},
}));

const mappings = Array.from({ length: 60 }, (_, index) => ({
  roomNumber: `${Math.floor(index / 12) + 1}${String((index % 12) + 1).padStart(2, "0")}`,
  roomTypeSlug: "superior" as string | null,
}));

function createRequest(confirm = false) {
  return new Request("http://localhost:3000/api/staff/rooms/bulk-map", {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      "content-type": "application/json",
    },
    body: JSON.stringify({ mappings, confirm }),
  });
}

describe("bulk room mapping route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(48));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.mocked(requirePermission).mockReset();
    vi.mocked(previewOrApplyBulkRoomMapping).mockReset();
    vi.mocked(previewOrApplyRoomMappingRules).mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires Admin room-management permission", async () => {
    vi.mocked(requirePermission).mockRejectedValueOnce(
      new AuthorizationError(403, "Insufficient permission."),
    );
    const response = await POST(createRequest(false));
    expect(response.status).toBe(403);
    expect(previewOrApplyBulkRoomMapping).not.toHaveBeenCalled();
  });

  it("previews mapping and applies it only with confirm true", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      userId: "admin-id",
      name: "AIRA Admin",
      email: "admin@example.test",
      role: "ADMIN",
    });
    vi.mocked(previewOrApplyBulkRoomMapping).mockResolvedValue({
      preview: [],
      applied: false,
      distribution: [],
    });

    const previewResponse = await POST(createRequest(false));
    expect(previewResponse.status).toBe(200);
    expect(previewOrApplyBulkRoomMapping).toHaveBeenCalledWith(
      expect.objectContaining({ confirm: false, actorUserId: "admin-id" }),
    );

    vi.mocked(previewOrApplyBulkRoomMapping).mockResolvedValue({
      preview: [],
      applied: true,
      distribution: [],
    });
    const applyResponse = await POST(createRequest(true));
    expect(applyResponse.status).toBe(200);
    expect(previewOrApplyBulkRoomMapping).toHaveBeenCalledWith(
      expect.objectContaining({ confirm: true, actorUserId: "admin-id" }),
    );
  });

  it("accepts floor and room-range rules through the same endpoint", async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      userId: "admin-id",
      name: "AIRA Admin",
      email: "admin@example.test",
      role: "ADMIN",
    });
    vi.mocked(previewOrApplyRoomMappingRules).mockResolvedValue({
      preview: [],
      applied: false,
      distribution: [],
    });
    const request = new Request(
      "http://localhost:3000/api/staff/rooms/bulk-map",
      {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          rules: [
            { kind: "floor", floor: 1, roomTypeSlug: "superior" },
            {
              kind: "range",
              startRoomNumber: "201",
              endRoomNumber: "206",
              roomTypeSlug: "deluxe",
            },
          ],
          confirm: false,
        }),
      },
    );
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(previewOrApplyRoomMappingRules).toHaveBeenCalledWith(
      expect.objectContaining({
        confirm: false,
        actorUserId: "admin-id",
        rules: expect.arrayContaining([
          expect.objectContaining({ kind: "floor", floor: 1 }),
          expect.objectContaining({ kind: "range", startRoomNumber: "201" }),
        ]),
      }),
    );
  });

  it("rejects untrusted origins before permission checks", async () => {
    const response = await POST(
      new Request("http://localhost:3000/api/staff/rooms/bulk-map", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ mappings, confirm: false }),
      }),
    );
    expect(response.status).toBe(403);
    expect(requirePermission).not.toHaveBeenCalled();
  });
});
