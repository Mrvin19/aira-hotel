import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { verifyGuestOtpMock } = vi.hoisted(() => ({
  verifyGuestOtpMock: vi.fn(),
}));

vi.mock("@/server/guest/otp", () => ({
  verifyGuestOtp: verifyGuestOtpMock,
}));

import { POST } from "./route";

function request(origin: string) {
  return new Request("http://localhost:3000/api/public/guest-bookings/verify-otp", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      reference: "AIRA123",
      email: "guest@example.test",
      otp: "123456",
    }),
  });
}

describe("guest booking OTP access cookie", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    verifyGuestOtpMock.mockReset().mockResolvedValue({
      verified: true,
      accessToken: "test-access-token",
      reservationReference: "AIRA123",
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("marks the guest access cookie Secure when the configured URL uses HTTPS", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://hotel.example");

    const response = await POST(request("https://hotel.example"));

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(await response.json()).not.toHaveProperty("accessToken");
  });

  it("keeps local HTTP development cookies usable without Secure", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");

    const response = await POST(request("http://localhost:3000"));

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).not.toContain("Secure");
  });
});
