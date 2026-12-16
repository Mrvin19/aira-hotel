import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { consumeAttemptMock, createReservationMock } = vi.hoisted(() => ({
  consumeAttemptMock: vi.fn(),
  createReservationMock: vi.fn(),
}));

vi.mock("@/server/reservations/rate-limit", () => ({
  consumePublicBookingAttempt: consumeAttemptMock,
}));

vi.mock("@/server/reservations/service", () => ({
  createReservation: createReservationMock,
  InvalidReservationInputError: class InvalidReservationInputError extends Error {},
  UnknownRoomTypeError: class UnknownRoomTypeError extends Error {},
}));

vi.mock("@/server/reservations/inventory", () => ({
  InventoryUnavailableError: class InventoryUnavailableError extends Error {},
}));

import { POST } from "./route";

const reservationSummary = {
  reference: "AIRA1234567890",
  channel: "WEBSITE",
  status: "PENDING_PAYMENT",
  checkIn: "2027-01-10",
  checkOut: "2027-01-11",
  nights: 1,
  totalAmount: 550_000,
  currency: "IDR",
  holdExpiresAt: "2027-01-10T00:30:00.000Z",
  rooms: [
    {
      roomTypeName: "Superior",
      guestCount: 1,
      nightlyRate: 550_000,
      subtotal: 550_000,
      breakfastIncludedFor: 0,
    },
  ],
};

function createRequest(
  body: unknown,
  origin = "http://localhost:3000",
) {
  return new Request("http://localhost:3000/api/public/reservations", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("public reservation endpoint", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(48));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    consumeAttemptMock.mockReset().mockResolvedValue(true);
    createReservationMock.mockReset().mockResolvedValue(reservationSummary);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects untrusted origins before accepting a booking", async () => {
    const response = await POST(
      createRequest({}, "https://untrusted.example"),
    );

    expect(response.status).toBe(403);
    expect(consumeAttemptMock).not.toHaveBeenCalled();
    expect(createReservationMock).not.toHaveBeenCalled();
  });

  it("creates a website pending hold through the shared engine without exposing guest data", async () => {
    const response = await POST(
      createRequest({
        checkIn: "2027-01-10",
        checkOut: "2027-01-11",
        idempotencyKey: "7205765c-19db-4c12-8f31-f6301ea63072",
        rooms: [
          {
            roomTypeSlug: "superior",
            primaryGuest: {
              name: "Guest Name",
              email: "private@example.test",
            },
            companions: [],
          },
        ],
      }),
    );
    const result = await response.json();

    expect(response.status).toBe(201);
    expect(createReservationMock).toHaveBeenCalledWith(
      expect.objectContaining({ channel: "WEBSITE" }),
    );
    expect(result.reservation.status).toBe("PENDING_PAYMENT");
    expect(JSON.stringify(result)).not.toContain("private@example.test");
    expect(JSON.stringify(result)).not.toContain("Guest Name");
    expect(result.message).toContain("Payment has not been collected");
  });

  it("creates an on-site WALK_IN pending hold through the shared engine", async () => {
    const response = await POST(
      createRequest({
        channel: "WALK_IN",
        paymentPreference: "CASH",
        checkIn: "2027-01-10",
        checkOut: "2027-01-11",
        idempotencyKey: "7205765c-19db-4c12-8f31-f6301ea63072",
        rooms: [
          {
            roomTypeSlug: "superior",
            primaryGuest: {
              name: "Guest Name",
              email: "private@example.test",
            },
            companions: [],
          },
        ],
      }),
    );

    expect(response.status).toBe(201);
    expect(createReservationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: "WALK_IN",
        paymentPreference: "CASH",
      }),
    );
  });

  it("rejects a rate-limited public booking before creating the reservation", async () => {
    consumeAttemptMock.mockResolvedValueOnce(false);

    const response = await POST(createRequest({}));

    expect(response.status).toBe(429);
    expect(createReservationMock).not.toHaveBeenCalled();
  });
});
