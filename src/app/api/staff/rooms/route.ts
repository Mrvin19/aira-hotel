import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requireAnyPermission,
  requirePermission,
} from "@/server/auth/authorization";
import {
  listOperationalRooms,
  RoomOperationError,
  updateRoomDirectory,
} from "@/server/operations/room-service";

const roomSchema = z
  .object({
    roomNumber: z.string().regex(/^\d{3}$/),
    floor: z.number().int().min(1).max(5),
    roomTypeSlug: z.string().max(64).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function GET(request: Request) {
  try {
    await requireAnyPermission(
      [
        "rooms.manage",
        "occupancy.view",
        "reservations.view",
        "housekeeping.view",
        "maintenance.report",
      ],
      request.headers,
    );
    return Response.json(
      { rooms: await listOperationalRooms() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "You are not allowed to view rooms." }, { status: error.statusCode });
    }
    return Response.json({ message: "Rooms could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }
  try {
    const staff = await requirePermission("rooms.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = roomSchema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Check the room details." }, { status: 400 });
    const room = await updateRoomDirectory({
      ...parsed.data,
      actorUserId: staff.userId,
    });
    return Response.json({ room }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json({ message: "You are not allowed to manage rooms." }, { status: error.statusCode });
    }
    if (error instanceof RoomOperationError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json({ message: "Room could not be saved." }, { status: 500 });
  }
}
