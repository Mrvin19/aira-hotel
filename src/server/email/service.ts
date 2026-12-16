import { getEmailEnv } from "@/lib/env/server";

const EMAIL_BRAND_EMERALD = "#0F5C45";

export interface GuestOtpEmailPayload {
  to: string;
  reservationReference: string;
  otp: string;
  purpose: "BOOKING_LOOKUP" | "CANCELLATION" | "CHECKOUT";
}

export async function sendGuestOtpEmail(
  payload: GuestOtpEmailPayload,
): Promise<{ delivered: boolean }> {
  const env = getEmailEnv();
  if (env.EMAIL_PROVIDER === "test") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("The test email provider cannot be used in production.");
    }
    return { delivered: true };
  }
  if (
    env.EMAIL_PROVIDER !== "resend" ||
    !env.RESEND_API_KEY ||
    !env.EMAIL_FROM
  ) {
    return { delivered: false };
  }

  const subject =
    payload.purpose === "CANCELLATION"
      ? `AIRA HOTEL cancellation verification for ${payload.reservationReference}`
      : payload.purpose === "CHECKOUT"
        ? `AIRA HOTEL checkout verification for ${payload.reservationReference}`
        : `AIRA HOTEL booking verification for ${payload.reservationReference}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `AIRA HOTEL <${env.EMAIL_FROM}>`,
        to: [payload.to],
        subject,
        text: `Your AIRA HOTEL verification code is ${payload.otp}. It expires in 10 minutes and can be used once.`,
        html: [
          `<div style="font-family:Manrope,Arial,sans-serif;color:${EMAIL_BRAND_EMERALD}">`,
          "<h1 style=\"font-family:Georgia,serif\">AIRA HOTEL</h1>",
          "<p>Stay in Balance.</p>",
          `<p>Your verification code for reservation ${payload.reservationReference} is:</p>`,
          `<p style=\"font-size:28px;font-weight:700;letter-spacing:6px\">${payload.otp}</p>`,
          "<p>This code expires in 10 minutes and can be used once.</p>",
          "</div>",
        ].join(""),
      }),
      signal: controller.signal,
    });
  } catch {
    console.error(
      controller.signal.aborted
        ? "Email OTP provider request timed out."
        : "Email OTP provider request failed.",
    );
    return { delivered: false };
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    console.error("Email OTP provider rejected delivery.", {
      status: response.status,
    });
    return { delivered: false };
  }
  return { delivered: true };
}
