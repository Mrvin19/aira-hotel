import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
import {
  bulkGenerateHotelRooms,
  RoomOperationError,
} from "@/server/operations/room-service";

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  try {
    const staff = await requirePermission("rooms.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = z.object({ confirm: z.literal(true) }).safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Explicit confirmation is required before bulk room generation." },
        { status: 400 },
      );
    }
    const result = await bulkGenerateHotelRooms({
      confirm: parsed.data.confirm,
      actorUserId: staff.userId,
    });
    return Response.json({
      message: "Hotel room directory generation completed.",
      result,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "Only an Admin may generate the room directory." }, { status: error.statusCode });
    }
    if (error instanceof RoomOperationError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json({ message: "Room directory could not be generated." }, { status: 500 });
  }
}
