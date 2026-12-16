import { getGuestReservationDetail, GuestCancellationError } from "@/server/guest/cancellation";

function getAccessToken(request: Request): string | undefined {
  const cookie = request.headers.get("cookie");
  const match = cookie?.match(/(?:^|;\s*)aira_guest_access=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const { reference } = await context.params;
    const result = await getGuestReservationDetail(
      reference,
      getAccessToken(request),
    );
    return Response.json(
      { reservation: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof GuestCancellationError) {
      return Response.json({ message: error.message }, { status: 403 });
    }
    return Response.json(
      { message: "The reservation could not be loaded." },
      { status: 500 },
    );
  }
}
