import { afterEach, describe, expect, it, vi } from "vitest";

import { sendGuestOtpEmail } from "./service";

const payload = {
  to: "guest@example.test",
  reservationReference: "AIRA123",
  otp: "123456",
  purpose: "CHECKOUT" as const,
};

describe("guest OTP email delivery", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns a delivery failure on provider network errors without logging the OTP", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "test-api-key");
    vi.stubEnv("EMAIL_FROM", "reservations@example.test");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(payload.otp)));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(sendGuestOtpEmail(payload)).resolves.toEqual({ delivered: false });

    expect(log).toHaveBeenCalledWith("Email OTP provider request failed.");
    expect(log.mock.calls.flat().join(" ")).not.toContain(payload.otp);
  });

  it("aborts provider requests that exceed the delivery timeout", async () => {
    vi.useFakeTimers();
    vi.stubEnv("EMAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "test-api-key");
    vi.stubEnv("EMAIL_FROM", "reservations@example.test");
    vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        }, { once: true });
      }),
    ));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const delivery = sendGuestOtpEmail(payload);
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(delivery).resolves.toEqual({ delivered: false });
    expect(log).toHaveBeenCalledWith("Email OTP provider request timed out.");
  });

  it("does not allow the test provider to report delivery in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("EMAIL_PROVIDER", "test");

    await expect(sendGuestOtpEmail(payload)).rejects.toThrow(
      "The test email provider cannot be used in production.",
    );
  });
});
