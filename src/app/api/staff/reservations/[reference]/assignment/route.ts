import { z } from "zod";
import { readJsonBody } from "@/server/http/read-json-body";
import { getAuthEnv } from "@/lib/env/server";
import {
  AuthorizationError,
  requireAnyPermission,
} from "@/server/auth/authorization";
import {
  assignPhysicalRoom,
  RoomOperationError,
} from "@/server/operations/room-service";

const assignmentSchema = z
  .object({
    reservationRoomId: z.string().min(1).max(191),
    roomId: z.string().min(1).max(191),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> },
) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  try {
    const staff = await requireAnyPermission(
      ["reservations.update", "rooms.manage"],
      request.headers,
    );
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = assignmentSchema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Choose a valid reservation room and physical room." }, { status: 400 });
    const { reference } = await context.params;
    const result = await assignPhysicalRoom({
      reservationReference: reference,
      ...parsed.data,
      actorUserId: staff.userId,
    });
    return Response.json({ message: "Room assigned.", assignment: result });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "You are not allowed to assign rooms." }, { status: error.statusCode });
    }
    if (error instanceof RoomOperationError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json({ message: "Room assignment could not be completed." }, { status: 500 });
  }
}
