import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import {
  isSuccessfulMidtransTransaction,
  midtransSnapApiUrl,
  parseMidtransGrossAmount,
  verifyMidtransSignature,
} from "./midtrans";

describe("Midtrans notification verification", () => {
  beforeEach(() => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "sandbox-server-key");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts only the exact Midtrans HMAC signature", () => {
    const notification = {
      order_id: "AIRA-TEST1234-abcd",
      status_code: "200",
      gross_amount: "550000",
      transaction_status: "settlement",
    };
    const signature = createHmac("sha512", "sandbox-server-key")
      .update("AIRA-TEST1234-abcd200550000sandbox-server-key")
      .digest("hex");

    expect(
      verifyMidtransSignature({ ...notification, signature_key: signature }),
    ).toBe(true);
    expect(
      verifyMidtransSignature({
        ...notification,
        signature_key: "0".repeat(signature.length),
      }),
    ).toBe(false);
  });

  it("fails closed when the Midtrans server key is not configured", () => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "");

    expect(
      verifyMidtransSignature({
        order_id: "AIRA-TEST1234-abcd",
        status_code: "200",
        gross_amount: "550000",
        transaction_status: "settlement",
        signature_key: "0".repeat(128),
      }),
    ).toBe(false);
  });

  it("uses the sandbox Snap endpoint while production is disabled", () => {
    expect(midtransSnapApiUrl()).toBe(
      "https://app.sandbox.midtrans.com/snap/v1/transactions",
    );
  });

  it("accepts only integer IDR gross amounts and Midtrans success fields", () => {
    expect(parseMidtransGrossAmount("550000")).toBe(550000n);
    expect(parseMidtransGrossAmount("550000.00")).toBe(550000n);
    expect(parseMidtransGrossAmount("550000.50")).toBeNull();
    expect(parseMidtransGrossAmount("abc")).toBeNull();

    expect(isSuccessfulMidtransTransaction({
      status_code: "200",
      transaction_status: "settlement",
      fraud_status: "accept",
    })).toBe(true);
    expect(isSuccessfulMidtransTransaction({
      status_code: "200",
      transaction_status: "capture",
      fraud_status: "accept",
    })).toBe(true);
    expect(isSuccessfulMidtransTransaction({
      status_code: "201",
      transaction_status: "settlement",
      fraud_status: "accept",
    })).toBe(false);
    expect(isSuccessfulMidtransTransaction({
      status_code: "200",
      transaction_status: "pending",
      fraud_status: "accept",
    })).toBe(false);
    expect(isSuccessfulMidtransTransaction({
      status_code: "200",
      transaction_status: "settlement",
      fraud_status: "challenge",
    })).toBe(false);
  });
});
