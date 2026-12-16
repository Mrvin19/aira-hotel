import {
  AuthorizationError,
  requireAnyPermission,
} from "@/server/auth/authorization";
import { getFolioSummary } from "@/server/folios/service";

export async function GET(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    await requireAnyPermission(
      ["reservations.view", "reservations.manage", "checkin.manage", "checkout.manage"],
      request.headers,
    );
    const { reference } = await context.params;
    const folio = await getFolioSummary(reference);
    return Response.json({ folio }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to view this folio." },
        { status: error.statusCode },
      );
    }
    return Response.json(
      { message: "The reservation folio could not be loaded." },
      { status: 500 },
    );
  }
}
