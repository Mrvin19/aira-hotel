import { getAuthEnv } from "@/lib/env/server";
import { AuthorizationError, requireAnyPermission } from "@/server/auth/authorization";
import { getDailyOperations } from "@/server/reports/service";

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    return origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin;
  }
  return request.headers.get("sec-fetch-site") === "same-origin";
}

export async function GET(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  try {
    await requireAnyPermission(
      ["occupancy.view", "reservations.view", "reservations.manage"],
      request.headers,
    );
    return Response.json(
      { operations: await getDailyOperations() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "You are not allowed to view operations." }, { status: error.statusCode });
    }
    return Response.json({ message: "Daily operations could not be loaded." }, { status: 500 });
  }
}
