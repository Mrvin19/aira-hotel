import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
import {
  previewOrApplyBulkRoomMapping,
  previewOrApplyRoomMappingRules,
  RoomOperationError,
} from "@/server/operations/room-service";

const roomTypeSchema = z.enum([
  "superior",
  "deluxe",
  "executive",
  "junior-suite",
]);
const mappingRuleSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("floor"),
      floor: z.number().int().min(1).max(5),
      roomTypeSlug: roomTypeSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("range"),
      startRoomNumber: z.string().regex(/^[1-5]\d{2}$/),
      endRoomNumber: z.string().regex(/^[1-5]\d{2}$/),
      roomTypeSlug: roomTypeSchema,
    })
    .strict(),
]);
const bulkMapSchema = z.union([
  z
    .object({
      rules: z.array(mappingRuleSchema).min(1).max(60),
      confirm: z.boolean(),
    })
    .strict(),
  z
    .object({
      mappings: z
        .array(
          z
            .object({
              roomNumber: z.string().regex(/^\d{3}$/),
              roomTypeSlug: roomTypeSchema.nullable(),
            })
            .strict(),
        )
        .min(1)
        .max(60),
      confirm: z.boolean(),
    })
    .strict(),
]);

function isTrustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return Boolean(
    origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin,
  );
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json(
      { message: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  try {
    const staff = await requirePermission("rooms.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json(
        { message: "Invalid request." },
        { status: body.status },
      );
    }
    const parsed = bulkMapSchema.safeParse(body.value);
    if (!parsed.success) {
      return Response.json(
        { message: "Check the room mapping preview." },
        { status: 400 },
      );
    }
    const result =
      "rules" in parsed.data
        ? await previewOrApplyRoomMappingRules({
            ...parsed.data,
            actorUserId: staff.userId,
          })
        : await previewOrApplyBulkRoomMapping({
            ...parsed.data,
            actorUserId: staff.userId,
          });
    return Response.json({
      message: parsed.data.confirm
        ? "Operator-approved room mapping applied."
        : "Room mapping preview generated.",
      result,
    });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        {
          message:
            error.statusCode === 401
              ? "Please sign in with an authorized staff account."
              : "Only an Admin may map room types.",
        },
        { status: error.statusCode },
      );
    }
    if (error instanceof RoomOperationError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    return Response.json(
      { message: "Bulk room mapping could not be completed." },
      { status: 500 },
    );
  }
}
