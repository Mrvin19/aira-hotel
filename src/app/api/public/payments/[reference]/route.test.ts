import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createReservationPaymentMock, getPublicPaymentStatusMock } =
  vi.hoisted(() => ({
    createReservationPaymentMock: vi.fn(),
    getPublicPaymentStatusMock: vi.fn(),
  }));

vi.mock("@/lib/env/server", () => ({
  getAuthEnv: () => ({ BETTER_AUTH_URL: "http://localhost:3000" }),
}));

vi.mock("@/server/payments/service", () => ({
  createReservationPayment: createReservationPaymentMock,
  getPublicPaymentStatus: getPublicPaymentStatusMock,
  PaymentUnavailableError: class PaymentUnavailableError extends Error {},
}));

import { GET, POST } from "./route";

function createRequest(
  method: "GET" | "POST",
  headers: Record<string, string> = {},
) {
  return new Request("http://localhost:3000/api/public/payments/AIRA1234567890", {
    method,
    headers,
  });
}

describe("public payment status endpoint", () => {
  beforeEach(() => {
    createReservationPaymentMock.mockReset().mockResolvedValue({
      reference: "AIRA1234567890",
    });
    getPublicPaymentStatusMock.mockReset().mockResolvedValue({
      reference: "AIRA1234567890",
      paymentStatus: "PENDING",
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("allows same-origin browser GETs without an Origin header", async () => {
    const response = await GET(
      createRequest("GET", { "sec-fetch-site": "same-origin" }),
      { params: Promise.resolve({ reference: "AIRA1234567890" }) },
    );

    expect(response.status).toBe(200);
    expect(getPublicPaymentStatusMock).toHaveBeenCalledWith(
      "AIRA1234567890",
    );
  });

  it("rejects cross-origin payment status requests", async () => {
    const response = await GET(
      createRequest("GET", {
        origin: "https://untrusted.example",
        "sec-fetch-site": "same-origin",
      }),
      { params: Promise.resolve({ reference: "AIRA1234567890" }) },
    );

    expect(response.status).toBe(403);
    expect(getPublicPaymentStatusMock).not.toHaveBeenCalled();
  });

  it("continues to require an Origin header before starting payment", async () => {
    const response = await POST(
      createRequest("POST", { "sec-fetch-site": "same-origin" }),
      { params: Promise.resolve({ reference: "AIRA1234567890" }) },
    );

    expect(response.status).toBe(403);
    expect(createReservationPaymentMock).not.toHaveBeenCalled();
  });
});
