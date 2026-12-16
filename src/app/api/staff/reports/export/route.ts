import { getAuthEnv } from "@/lib/env/server";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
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
    await requirePermission("reports.export", request.headers);
    const url = new URL(request.url);
    const parsed = reportRangeSchema.safeParse({
      startDate: url.searchParams.get("startDate"),
      endDate: url.searchParams.get("endDate"),
    });
    if (!parsed.success) {
      return Response.json({ message: "Choose a valid reporting period." }, { status: 400 });
    }
    const report = await getManagementSummary(parsed.data);
    const rows = [
      ["metric", "value"],
      ["startDate", report.range.startDate],
      ["endDate", report.range.endDate],
      ["cashCollection", String(report.summary.cashCollection)],
      ["recognizedRevenue", String(report.summary.recognizedRevenue)],
      ["completedRefunds", String(report.summary.completedRefunds)],
      ["totalReservations", String(report.summary.totalReservations)],
      ["paidRoomNights", String(report.summary.paidRoomNights)],
      ["occupancyRatePercent", String(report.summary.occupancyRate)],
      ["operationalIncomeExpenseStatus", "Operating expense data unavailable; operating profit is not calculated."],
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="aira-hotel-report-${parsed.data.startDate}-${parsed.data.endDate}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "You are not allowed to export reports." }, { status: error.statusCode });
    }
    return Response.json({ message: "Report export could not be generated." }, { status: 500 });
  }
}
