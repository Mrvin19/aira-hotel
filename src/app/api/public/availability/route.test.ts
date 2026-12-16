import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { consumeAttemptMock, searchAvailabilityMock, InvalidStayDatesErrorMock } =
  vi.hoisted(() => {
    class InvalidStayDatesErrorMock extends Error {}

    return {
      consumeAttemptMock: vi.fn(),
      searchAvailabilityMock: vi.fn(),
      InvalidStayDatesErrorMock,
    };
  });

vi.mock("@/server/reservations/rate-limit", () => ({
  consumePublicBookingAttempt: consumeAttemptMock,
}));

vi.mock("@/server/reservations/availability", () => ({
  searchAvailability: searchAvailabilityMock,
  InvalidStayDatesError: InvalidStayDatesErrorMock,
}));

import { GET } from "./route";

function createRequest(
  query = "checkIn=2027-01-10&checkOut=2027-01-11",
  headers: Record<string, string> = { origin: "http://localhost:3000" },
) {
  return new Request(
    `http://localhost:3000/api/public/availability?${query}`,
    { headers },
  );
}

describe("public availability endpoint", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(48));
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    consumeAttemptMock.mockReset().mockResolvedValue(true);
    searchAvailabilityMock.mockReset().mockResolvedValue({
      checkIn: "2027-01-10",
      checkOut: "2027-01-11",
      nights: 1,
      roomTypes: [],
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects cross-origin searches before consuming the rate limit", async () => {
    const response = await GET(
      createRequest(undefined, { origin: "https://untrusted.example" }),
    );

    expect(response.status).toBe(403);
    expect(consumeAttemptMock).not.toHaveBeenCalled();
    expect(searchAvailabilityMock).not.toHaveBeenCalled();
  });

  it("accepts same-origin fetch metadata and returns non-cacheable inventory", async () => {
    const response = await GET(
      createRequest(undefined, { "sec-fetch-site": "same-origin" }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(consumeAttemptMock).toHaveBeenCalledWith(
      expect.any(Request),
      "availability",
      60,
    );
    expect(searchAvailabilityMock).toHaveBeenCalledWith({
      checkIn: "2027-01-10",
      checkOut: "2027-01-11",
    });
  });

  it("rejects excessive searches before querying availability", async () => {
    consumeAttemptMock.mockResolvedValueOnce(false);

    const response = await GET(createRequest());

    expect(response.status).toBe(429);
    expect(searchAvailabilityMock).not.toHaveBeenCalled();
  });

  it("maps invalid stay dates to a client error", async () => {
    searchAvailabilityMock.mockRejectedValueOnce(
      new InvalidStayDatesErrorMock(),
    );

    const response = await GET(createRequest());

    expect(response.status).toBe(400);
    expect(searchAvailabilityMock).toHaveBeenCalledTimes(1);
  });
});
