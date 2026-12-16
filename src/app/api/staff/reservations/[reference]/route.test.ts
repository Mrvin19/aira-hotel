import { describe, expect, it, vi } from "vitest";

const { requireAnyPermissionMock, findReservationMock, findRoomsMock } = vi.hoisted(
  () => ({
    requireAnyPermissionMock: vi.fn(),
    findReservationMock: vi.fn(),
    findRoomsMock: vi.fn(),
  }),
);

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
  requireAnyPermission: requireAnyPermissionMock,
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    reservation: { findUnique: findReservationMock },
    room: { findMany: findRoomsMock },
  },
}));

import { GET } from "./route";

describe("staff reservation detail endpoint", () => {
  it("does not return cancellation request emails or reasons to managers", async () => {
    requireAnyPermissionMock.mockResolvedValue({
      userId: "manager-id",
      role: "MANAGER",
    });
    findReservationMock.mockResolvedValue({
      reference: "AIRA1234567890",
      status: "PENDING_PAYMENT",
      channel: "WEBSITE",
      paymentPreference: null,
      checkIn: new Date("2027-04-10T00:00:00.000Z"),
      checkOut: new Date("2027-04-11T00:00:00.000Z"),
      nights: 1,
      totalAmount: 100_000n,
      holdExpiresAt: null,
      rooms: [],
      payment: null,
    });

    const response = await GET(
      new Request("http://localhost:3000/api/staff/reservations/AIRA1234567890"),
      { params: Promise.resolve({ reference: "AIRA1234567890" }) },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(findReservationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ cancellations: false }),
      }),
    );
    expect(body.reservation).not.toHaveProperty("cancellations");
    expect(findRoomsMock).not.toHaveBeenCalled();
  });
});
