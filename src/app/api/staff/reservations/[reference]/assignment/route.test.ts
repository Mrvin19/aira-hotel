import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAnyPermissionMock, assignPhysicalRoomMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(readonly statusCode: 401 | 403, message: string) {
        super(message);
        this.name = "AuthorizationError";
      }
    }
    return {
      requireAnyPermissionMock: vi.fn(),
      assignPhysicalRoomMock: vi.fn(),
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/operations/room-service", () => ({
  assignPhysicalRoom: assignPhysicalRoomMock,
  RoomOperationError: class RoomOperationError extends Error {},
}));

import { POST } from "./route";

function request(body: unknown) {
  return new Request(
    "http://localhost:3000/api/staff/reservations/AIRA0000000001/assignment",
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

describe("physical room assignment route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requireAnyPermissionMock.mockReset();
    assignPhysicalRoomMock.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it("requires Front Desk or Admin permission", async () => {
    requireAnyPermissionMock.mockRejectedValueOnce(
      new AuthorizationErrorMock(403, "Insufficient permission."),
    );

    const response = await POST(request({
      reservationRoomId: "reservation-room-1",
      roomId: "room-101",
    }), {
      params: Promise.resolve({ reference: "AIRA0000000001" }),
    });

    expect(response.status).toBe(403);
    expect(assignPhysicalRoomMock).not.toHaveBeenCalled();
  });

  it("passes the physical room assignment to the transactional service", async () => {
    requireAnyPermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });
    assignPhysicalRoomMock.mockResolvedValue({ roomNumber: "101" });

    const response = await POST(request({
      reservationRoomId: "reservation-room-1",
      roomId: "room-101",
      reason: "Guest chose room 101.",
    }), {
      params: Promise.resolve({ reference: "AIRA0000000001" }),
    });

    expect(response.status).toBe(200);
    expect(assignPhysicalRoomMock).toHaveBeenCalledWith({
      reservationReference: "AIRA0000000001",
      reservationRoomId: "reservation-room-1",
      roomId: "room-101",
      reason: "Guest chose room 101.",
      actorUserId: "front-desk-user",
    });
  });
});
