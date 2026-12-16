import { getAuthEnv } from "@/lib/env/server";
import { AuthorizationError, requireAnyPermission } from "@/server/auth/authorization";
import {
  getManagementSummary,
  reportRangeSchema,
} from "@/server/reports/service";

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
      ["reports.view", "revenue.view", "occupancy.view", "reports.export"],
      request.headers,
    );
    const url = new URL(request.url);
    const parsed = reportRangeSchema.safeParse({
      startDate: url.searchParams.get("startDate"),
      endDate: url.searchParams.get("endDate"),
    });
    if (!parsed.success) {
      return Response.json({ message: "Choose a valid reporting period." }, { status: 400 });
    }
    const report = await getManagementSummary(parsed.data);
    return Response.json({ report }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "You are not allowed to view reports." }, { status: error.statusCode });
    }
    return Response.json({ message: "Report could not be generated." }, { status: 500 });
  }
}
