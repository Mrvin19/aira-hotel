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
  createMaintenanceReport,
  resolveMaintenanceReport,
} from "@/server/operations/hotel-service";
import { RoomOperationError } from "@/server/operations/room-service";

const createSchema = z
  .object({
    roomId: z.string().min(1).max(191),
    category: z.enum(["AC","Plumbing","Electrical","Furniture","Bathroom","Internet","Other"]),
    description: z.string().trim().min(3).max(500),
    priority: z.enum(["LOW","MEDIUM","HIGH","CRITICAL"]),
  })
  .strict();

const resolveSchema = z
  .object({
    reportId: z.string().min(1).max(191),
    resolutionNote: z.string().trim().min(3).max(500),
  })
  .strict();

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return Boolean(origin && origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin);
}

export async function GET(request: Request) {
  try {
    await requireAnyPermission(["maintenance.report","rooms.manage","occupancy.view"], request.headers);
    const reports = await prisma.maintenanceReport.findMany({
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      take: 100,
      include: {
        room: { select: { roomNumber: true, floor: true, operationalStatus: true } },
        history: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    });
    return Response.json(
      { reports },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to view maintenance." }, { status: error.statusCode });
    return Response.json({ message: "Maintenance reports could not be loaded." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  try {
    const staff = await requirePermission("maintenance.report", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = createSchema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Check the maintenance report details." }, { status: 400 });
    const result = await createMaintenanceReport({
      ...parsed.data,
      actorUserId: staff.userId,
    });
    return Response.json({ message: "Maintenance report created.", report: result }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to report maintenance." }, { status: error.statusCode });
    if (error instanceof RoomOperationError) return Response.json({ message: error.message }, { status: 409 });
    return Response.json({ message: "Maintenance report could not be created." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!isTrustedOrigin(request)) return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  try {
    const staff = await requirePermission("rooms.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) return Response.json({ message: "Invalid request." }, { status: body.status });
    const parsed = resolveSchema.safeParse(body.value);
    if (!parsed.success) return Response.json({ message: "Check the resolution details." }, { status: 400 });
    const result = await resolveMaintenanceReport({
      ...parsed.data,
      actorUserId: staff.userId,
    });
    return Response.json({ message: "Maintenance resolved.", report: result });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: "You are not allowed to resolve maintenance." }, { status: error.statusCode });
    if (error instanceof RoomOperationError) return Response.json({ message: error.message }, { status: 409 });
    return Response.json({ message: "Maintenance could not be resolved." }, { status: 500 });
  }
}
