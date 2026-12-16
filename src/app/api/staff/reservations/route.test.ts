import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireAnyPermissionMock,
  createReservationMock,
  listReservationsMock,
  AuthorizationErrorMock,
} = vi.hoisted(() => {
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
    createReservationMock: vi.fn(),
    listReservationsMock: vi.fn(),
    AuthorizationErrorMock,
  };
});

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/reservations/service", () => ({
  createReservation: createReservationMock,
  listReservationSummaries: listReservationsMock,
  InvalidReservationInputError: class InvalidReservationInputError extends Error {},
  UnknownRoomTypeError: class UnknownRoomTypeError extends Error {},
}));

vi.mock("@/server/reservations/inventory", () => ({
  InventoryUnavailableError: class InventoryUnavailableError extends Error {},
}));

import { POST } from "./route";

function createRequest(body: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/staff/reservations", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("Front Desk reservation endpoint", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(48));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    requireAnyPermissionMock.mockReset();
    createReservationMock.mockReset().mockResolvedValue({
      reference: "AIRA1234567890",
      channel: "WALK_IN",
      status: "PENDING_PAYMENT",
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects anonymous and Housekeeping calls before creating a reservation", async () => {
    requireAnyPermissionMock.mockRejectedValueOnce(
      new AuthorizationErrorMock(401, "Authentication required."),
    );
    const anonymous = await POST(createRequest({ channel: "WALK_IN" }));
    expect(anonymous.status).toBe(401);

    requireAnyPermissionMock.mockRejectedValueOnce(
      new AuthorizationErrorMock(403, "Insufficient permission."),
    );
    const housekeeping = await POST(createRequest({ channel: "WALK_IN" }));
    expect(housekeeping.status).toBe(403);
    expect(createReservationMock).not.toHaveBeenCalled();
  });

  it("allows Front Desk to create WALK_IN and PHONE bookings through the shared engine", async () => {
    requireAnyPermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });

    const requestBody = {
      channel: "PHONE",
      checkIn: "2027-01-10",
      checkOut: "2027-01-11",
      idempotencyKey: "7205765c-19db-4c12-8f31-f6301ea63072",
      rooms: [],
    };
    const response = await POST(createRequest(requestBody));

    expect(response.status).toBe(201);
    expect(requireAnyPermissionMock).toHaveBeenCalledWith(
      ["reservations.create", "reservations.manage"],
      expect.any(Headers),
    );
    expect(createReservationMock).toHaveBeenCalledWith({
      request: expect.objectContaining({ checkIn: "2027-01-10" }),
      channel: "PHONE",
      createdByUserId: "front-desk-user",
    });
  });

  it("does not allow the caller to choose WEBSITE or another payment/status", async () => {
    requireAnyPermissionMock.mockResolvedValue({
      userId: "front-desk-user",
      role: "FRONT_DESK",
    });

    const response = await POST(
      createRequest({
        channel: "WEBSITE",
        status: "CONFIRMED",
        paymentStatus: "PAID",
      }),
    );

    expect(response.status).toBe(400);
    expect(createReservationMock).not.toHaveBeenCalled();
  });
});
