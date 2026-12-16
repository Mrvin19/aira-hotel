import { z } from "zod";
import { readJsonBody } from "@/server/http/read-json-body";
import { getAuthEnv } from "@/lib/env/server";
import {
  GuestCancellationError,
  requestGuestCancellation,
} from "@/server/guest/cancellation";

const cancelSchema = z
  .object({ reason: z.string().trim().min(3).max(500) })
  .strict();

function getAccessToken(request: Request): string | undefined {
  const cookie = request.headers.get("cookie");
  const match = cookie?.match(/(?:^|;\s*)aira_guest_access=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  const body = await readJsonBody(request);
  if (!body.success) {
    return Response.json({ message: "Invalid request." }, { status: body.status });
  }
  const parsed = cancelSchema.safeParse(body.value);
  if (!parsed.success) {
    return Response.json(
      { message: "Provide a reason for the cancellation request." },
      { status: 400 },
    );
  }
  try {
    const { reference } = await context.params;
    const result = await requestGuestCancellation({
      reference,
      accessToken: getAccessToken(request),
      reason: parsed.data.reason,
    });
    return Response.json(
      {
        message: "Cancellation request recorded.",
        cancellation: result,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof GuestCancellationError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json(
      { message: "The cancellation request could not be recorded." },
      { status: 500 },
    );
  }
}
