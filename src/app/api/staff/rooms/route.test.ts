import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAnyPermissionMock, listOperationalRoomsMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(readonly statusCode: 401 | 403, message: string) {
        super(message);
        this.name = "AuthorizationError";
      }
    }
    return {
      requireAnyPermissionMock: vi.fn(),
      listOperationalRoomsMock: vi.fn(),
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/operations/room-service", () => ({
  listOperationalRooms: listOperationalRoomsMock,
  updateRoomDirectory: vi.fn(),
  RoomOperationError: class RoomOperationError extends Error {},
}));

import { GET } from "./route";

describe("staff room directory endpoint", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requireAnyPermissionMock.mockReset();
    listOperationalRoomsMock.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("allows operational roles to read room status for the floor plan", async () => {
    requireAnyPermissionMock.mockResolvedValue({
      userId: "staff-user",
      role: "FRONT_DESK",
    });
    listOperationalRoomsMock.mockResolvedValue([]);

    const response = await GET(new Request("http://localhost:3000/api/staff/rooms"));

    expect(response.status).toBe(200);
    expect(requireAnyPermissionMock).toHaveBeenCalledWith(
      [
        "rooms.manage",
        "occupancy.view",
        "reservations.view",
        "housekeeping.view",
        "maintenance.report",
      ],
      expect.any(Headers),
    );
  });
});
