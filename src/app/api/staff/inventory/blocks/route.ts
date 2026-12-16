import { getAuthEnv } from "@/lib/env/server";
import { requirePermission, AuthorizationError } from "@/server/auth/authorization";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  blockPhysicalRoomNight,
  removePhysicalRoomNightBlock,
  InventoryUnavailableError,
  RoomMappingRequiredError,
} from "@/server/reservations/inventory";
import { z } from "zod";

const blockSchema = z
  .object({
    roomId: z.string().min(1).max(191),
    stayDate: z.iso.date(),
    reason: z.string().trim().min(3).max(120),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    await requirePermission("inventory.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json({ message: "Invalid request body." }, { status: body.status });
    }

    const parsed = blockSchema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Check the room block details and try again." },
        { status: 400 },
      );
    }

    await blockPhysicalRoomNight(parsed.data);
    return Response.json({ message: "Room night blocked." }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to perform this action." },
        { status: error.statusCode },
      );
    }
    if (error instanceof RoomMappingRequiredError) {
      return Response.json(
        { message: "Configure the room type before blocking this room." },
        { status: 409 },
      );
    }
    if (error instanceof InventoryUnavailableError) {
      return Response.json(
        { message: "The block would exceed the available room inventory." },
        { status: 409 },
      );
    }
    return Response.json(
      { message: "The room night could not be blocked." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    await requirePermission("inventory.manage", request.headers);
    const blockId = new URL(request.url).searchParams.get("id");
    if (!blockId) {
      return Response.json({ message: "A room block id is required." }, { status: 400 });
    }

    const removed = await removePhysicalRoomNightBlock(blockId);
    return removed
      ? Response.json({ message: "Room night block removed." })
      : Response.json({ message: "Room night block was not found." }, { status: 404 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        { message: "You are not allowed to perform this action." },
        { status: error.statusCode },
      );
    }
    return Response.json(
      { message: "The room night block could not be removed." },
      { status: 500 },
    );
  }
}
