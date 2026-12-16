import { z } from "zod";
import { getAuthEnv } from "@/lib/env/server";
import { readJsonBody } from "@/server/http/read-json-body";
import {
  AuthorizationError,
  requireAnyPermission,
  requirePermission,
} from "@/server/auth/authorization";
import { prisma } from "@/server/db/client";
import {
  transitionHousekeepingTask,
} from "@/server/operations/hotel-service";
import { RoomOperationError } from "@/server/operations/room-service";

const schema = z
  .object({
    taskId: z.string().min(1).max(191),
    status: z.enum(["IN_PROGRESS","CLEAN","INSPECTED","RECLEAN_REQUIRED"]),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function GET(request: Request) {
  try {
    const staff = await requireAnyPermission(["housekeeping.view","housekeeping.update"], request.headers);
    const tasks = await prisma.housekeepingTask.findMany({
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      take: 100,
      include: {
        room: { select: { roomNumber: true, floor: true, operationalStatus: true } },
        history: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    });
    const assignedToUserIds = [
      ...new Set(
        tasks
          .map((task) => task.assignedToUserId)
          .filter((userId): userId is string => userId !== null),
      ),
    ];
    const assignees = assignedToUserIds.length
      ? await prisma.user.findMany({
          where: { id: { in: assignedToUserIds } },
          select: { id: true, name: true },
        })
      : [];
    const assigneeNames = new Map(
      assignees.map((assignee) => [assignee.id, assignee.name]),
    );
    return Response.json(
      {
        tasks: tasks.map(({ assignedToUserId, ...task }) => ({
          ...task,
          assignedTo: assignedToUserId
            ? {
                name: assigneeNames.get(assignedToUserId) ?? "Former staff member",
                isCurrentUser: assignedToUserId === staff.userId,
              }
            : null,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to view housekeeping." }, { status: error.statusCode });
    return Response.json({ message: "Housekeeping tasks could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  try {
    const staff = await requirePermission("housekeeping.update", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = schema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Check the housekeeping status." }, { status: 400 });
    const result = await transitionHousekeepingTask({
      taskId: parsed.data.taskId,
      targetStatus: parsed.data.status,
      actorUserId: staff.userId,
      canOverrideAssignment: staff.role === "ADMIN",
      note: parsed.data.note,
    });
    return Response.json({ message: "Housekeeping status updated.", task: result });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to update housekeeping." }, { status: error.statusCode });
    if (error instanceof RoomOperationError) return Response.json({ message: error.message }, { status: 409 });
    return Response.json({ message: "Housekeeping status could not be updated." }, { status: 500 });
  }
}
