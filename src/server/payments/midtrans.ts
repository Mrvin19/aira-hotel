import { createHmac } from "node:crypto";
import { getMidtransEnv } from "@/lib/env/server";

export interface MidtransNotification {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  transaction_status?: string;
  fraud_status?: string;
  transaction_id?: string;
  payment_type?: string;
  signature_key?: string;
}

export interface MidtransSnapRequest {
  order_id: string;
  gross_amount: number;
  customer_details: {
    first_name: string;
    email: string;
    phone?: string;
  };
  item_details: Array<{
    id: string;
    price: number;
    quantity: number;
    name: string;
  }>;
  callbacks: {
    finish: string;
    unfinish: string;
    error: string;
  };
}

export interface MidtransSnapResponse {
  token: string;
  redirect_url: string;
}

export function verifyMidtransSignature(
  notification: MidtransNotification,
): boolean {
  let MIDTRANS_SERVER_KEY: string;
  try {
    ({ MIDTRANS_SERVER_KEY } = getMidtransEnv());
  } catch {
    return false;
  }
  const orderId = notification.order_id ?? "";
  const statusCode = notification.status_code ?? "";
  const grossAmount = notification.gross_amount ?? "";
  const signature = notification.signature_key ?? "";
  if (!orderId || !statusCode || !grossAmount || !signature) {
    return false;
  }

  const expected = createHmac("sha512", MIDTRANS_SERVER_KEY)
    .update(`${orderId}${statusCode}${grossAmount}${MIDTRANS_SERVER_KEY}`)
    .digest("hex");

  return timingSafeEqual(expected, signature);
}

export function parseMidtransGrossAmount(
  value: string | undefined,
): bigint | null {
  if (!value) {
    return null;
  }
  if (!/^\d+(?:\.0{1,2})?$/.test(value)) {
    return null;
  }
  const [whole] = value.split(".");
  if (!/^\d+$/.test(whole)) {
    return null;
  }
  return BigInt(whole);
}

export function isSuccessfulMidtransTransaction(
  notification: MidtransNotification,
): boolean {
  if (notification.status_code !== "200") {
    return false;
  }
  if (
    notification.transaction_status !== "settlement" &&
    notification.transaction_status !== "capture"
  ) {
    return false;
  }
  return notification.fraud_status === "accept";
}

export function midtransSnapApiUrl(): string {
  return getMidtransEnv().MIDTRANS_IS_PRODUCTION === "true"
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";
}

export async function createMidtransSnapTransaction(
  payload: MidtransSnapRequest,
): Promise<MidtransSnapResponse> {
  const { MIDTRANS_SERVER_KEY } = getMidtransEnv();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(midtransSnapApiUrl(), {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${MIDTRANS_SERVER_KEY}:`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const result = (await response.json()) as
      | MidtransSnapResponse
      | { error_messages?: string[] };

    if (!response.ok || !("redirect_url" in result) || !("token" in result)) {
      throw new Error(
        "Midtrans Snap transaction could not be created.",
      );
    }

    return result;
  } finally {
    clearTimeout(timeout);
  }
}

function timingSafeEqual(expected: string, received: string): boolean {
  if (expected.length !== received.length) {
    return false;
  }

  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) {
    mismatch |= expected.charCodeAt(index) ^ received.charCodeAt(index);
  }
  return mismatch === 0;
}
