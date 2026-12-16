import { readJsonBody } from "@/server/http/read-json-body";
import { processMidtransWebhook } from "@/server/payments/service";
import type { MidtransNotification } from "@/server/payments/midtrans";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.success) {
    return Response.json({ message: "Invalid notification." }, { status: body.status });
  }

  const rawBody = JSON.stringify(body.value);
  const notification = body.value as MidtransNotification;
  const result = await processMidtransWebhook(notification, rawBody);

  if (result.status === "failed") {
    return Response.json({ received: false }, { status: 400 });
  }
  return Response.json({ received: true });
}
