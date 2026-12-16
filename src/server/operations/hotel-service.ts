import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/server/db/client";
import { RoomOperationError } from "./room-service";

type HousekeepingTargetStatus =
  | "IN_PROGRESS"
  | "CLEAN"
  | "INSPECTED"
  | "RECLEAN_REQUIRED";

async function getOpenMaintenancePriorities(
  transaction: Prisma.TransactionClient,
  roomId: string,
) {
  return transaction.$queryRaw<Array<{ priority: string }>>`
    SELECT priority
    FROM maintenance_reports
    WHERE roomId = ${roomId} AND status <> 'RESOLVED'
    FOR UPDATE
  `;
}

export async function transitionHousekeepingTask(input: {
  taskId: string;
  targetStatus: HousekeepingTargetStatus;
  actorUserId: string;
  canOverrideAssignment?: boolean;
  note?: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return prisma.$transaction(async (transaction) => {
    const [taskReference] = await transaction.$queryRaw<
      Array<{ roomId: string }>
    >`
      SELECT roomId
      FROM housekeeping_tasks
      WHERE id = ${input.taskId}
    `;
    if (!taskReference) throw new RoomOperationError("Housekeeping task was not found.");
    await transaction.$queryRaw`
      SELECT id FROM rooms WHERE id = ${taskReference.roomId} FOR UPDATE
    `;
    const [task] = await transaction.$queryRaw<
      Array<{
        id: string;
        roomId: string;
        status: "DIRTY" | "IN_PROGRESS" | "CLEAN" | "INSPECTED" | "RECLEAN_REQUIRED";
        assignedToUserId: string | null;
      }>
    >`
      SELECT id, roomId, status, assignedToUserId
      FROM housekeeping_tasks
      WHERE id = ${input.taskId}
      FOR UPDATE
    `;
    if (!task) throw new RoomOperationError("Housekeeping task was not found.");
    if (
      task.assignedToUserId &&
      task.assignedToUserId !== input.actorUserId &&
      !input.canOverrideAssignment
    ) {
      throw new RoomOperationError(
        "This housekeeping task is assigned to another staff member.",
      );
    }
    const allowed =
      (task.status === "DIRTY" && input.targetStatus === "IN_PROGRESS") ||
      (task.status === "IN_PROGRESS" && input.targetStatus === "CLEAN") ||
      (task.status === "CLEAN" && input.targetStatus === "INSPECTED") ||
      (task.status === "CLEAN" && input.targetStatus === "RECLEAN_REQUIRED") ||
      (task.status === "RECLEAN_REQUIRED" && input.targetStatus === "IN_PROGRESS");
    if (!allowed) {
      throw new RoomOperationError(
        "The housekeeping status transition is not allowed.",
      );
    }

    await transaction.housekeepingTask.update({
      where: { id: task.id },
      data: {
        status: input.targetStatus,
        assignedToUserId: task.assignedToUserId ?? input.actorUserId,
        completedAt:
          input.targetStatus === "INSPECTED" ? now : null,
        notes: input.note?.trim() ?? undefined,
      },
    });
    await transaction.housekeepingTaskHistory.create({
      data: {
        taskId: task.id,
        actorUserId: input.actorUserId,
        previousStatus: task.status,
        newStatus: input.targetStatus,
        note: input.note?.trim() ?? null,
      },
    });

    const [room] = await transaction.$queryRaw<
      Array<{
        id: string;
        isActive: boolean;
        operationalStatus: "READY" | "OCCUPIED" | "BLOCKED" | "OUT_OF_SERVICE";
        housekeepingStatus: "CLEAN" | "DIRTY" | "IN_PROGRESS" | "INSPECTED";
        maintenanceStatus: "NONE" | "REPORTED" | "IN_PROGRESS" | "RESOLVED";
      }>
    >`
      SELECT id, isActive, operationalStatus, housekeepingStatus, maintenanceStatus
      FROM rooms
      WHERE id = ${task.roomId}
      FOR UPDATE
    `;
    if (!room) throw new RoomOperationError("Room was not found.");
    const openMaintenance = await getOpenMaintenancePriorities(transaction, room.id);
    const hasBlockingMaintenance = openMaintenance.some(
      (report) =>
        report.priority === "HIGH" || report.priority === "CRITICAL",
    );

    let newHousekeepingStatus: "CLEAN" | "DIRTY" | "IN_PROGRESS" | "INSPECTED";
    if (input.targetStatus === "INSPECTED") newHousekeepingStatus = "INSPECTED";
    else if (input.targetStatus === "CLEAN") newHousekeepingStatus = "CLEAN";
    else if (input.targetStatus === "RECLEAN_REQUIRED") newHousekeepingStatus = "DIRTY";
    else newHousekeepingStatus = "IN_PROGRESS";

    const shouldReady =
      input.targetStatus === "INSPECTED" &&
      room.isActive &&
      room.operationalStatus !== "OCCUPIED" &&
      room.operationalStatus !== "OUT_OF_SERVICE" &&
      !hasBlockingMaintenance;
    const newOperationalStatus =
      shouldReady
        ? "READY"
        : input.targetStatus === "RECLEAN_REQUIRED"
          ? "BLOCKED"
          : room.operationalStatus;

    await transaction.room.update({
      where: { id: room.id },
      data: {
        housekeepingStatus: newHousekeepingStatus,
        operationalStatus: newOperationalStatus,
        isOperationalReady:
          newOperationalStatus === "READY" &&
          newHousekeepingStatus === "INSPECTED",
      },
    });
    await transaction.roomStatusHistory.create({
      data: {
        roomId: room.id,
        actorUserId: input.actorUserId,
        previousOperational: room.operationalStatus,
        newOperational: newOperationalStatus,
        previousHousekeeping: room.housekeepingStatus,
        newHousekeeping: newHousekeepingStatus,
        previousMaintenance: room.maintenanceStatus,
        newMaintenance: room.maintenanceStatus,
        action: "HOUSEKEEPING_STATUS_CHANGED",
        reason: input.note?.trim() ?? null,
      },
    });
    return { taskId: task.id, status: input.targetStatus };
  });
}

export async function createMaintenanceReport(input: {
  roomId: string;
  category: "AC" | "Plumbing" | "Electrical" | "Furniture" | "Bathroom" | "Internet" | "Other";
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  actorUserId: string;
  now?: Date;
}) {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`
      SELECT id FROM rooms WHERE id = ${input.roomId} FOR UPDATE
    `;
    const room = await transaction.room.findUnique({
      where: { id: input.roomId },
      select: {
        id: true,
        operationalStatus: true,
        housekeepingStatus: true,
        maintenanceStatus: true,
        reservations: {
          where: { reservation: { status: { in: ["CONFIRMED", "CHECKED_IN"] } } },
          select: {
            reservation: {
              select: { reference: true, checkIn: true, checkOut: true },
            },
          },
        },
      },
    });
    if (!room) throw new RoomOperationError("Room was not found.");

    const report = await transaction.maintenanceReport.create({
      data: {
        roomId: room.id,
        category: input.category,
        description: input.description.trim(),
        priority: input.priority,
        status: "REPORTED",
        reportedByUserId: input.actorUserId,
      },
    });
    await transaction.maintenanceHistory.create({
      data: {
        reportId: report.id,
        actorUserId: input.actorUserId,
        previousStatus: "NONE",
        newStatus: "REPORTED",
        note: "Maintenance report created.",
      },
    });

    const openMaintenance = await getOpenMaintenancePriorities(transaction, room.id);
    const blocksRoom = openMaintenance.some(
      (report) =>
        report.priority === "HIGH" || report.priority === "CRITICAL",
    );
    const newOperational =
      blocksRoom && room.operationalStatus !== "OCCUPIED"
        ? "BLOCKED"
        : room.operationalStatus;
    const newMaintenance: typeof room.maintenanceStatus = blocksRoom
      ? "REPORTED"
      : room.maintenanceStatus;
    await transaction.room.update({
      where: { id: room.id },
      data: {
        maintenanceStatus: newMaintenance,
        operationalStatus: newOperational,
        isOperationalReady:
          newOperational === "READY" &&
          room.housekeepingStatus === "INSPECTED",
      },
    });
    await transaction.roomStatusHistory.create({
      data: {
        roomId: room.id,
        actorUserId: input.actorUserId,
        previousOperational: room.operationalStatus,
        newOperational,
        previousHousekeeping: room.housekeepingStatus,
        newHousekeeping: room.housekeepingStatus,
        previousMaintenance: room.maintenanceStatus,
        newMaintenance,
        action: "MAINTENANCE_REPORTED",
        reason: input.description.trim(),
      },
    });

    const activeConflictCount = room.reservations.length;
    return {
      reportId: report.id,
      roomBlocked: newOperational === "BLOCKED",
      activeConflictCount,
    };
  });
}

export async function resolveMaintenanceReport(input: {
  reportId: string;
  actorUserId: string;
  resolutionNote: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  return prisma.$transaction(async (transaction) => {
    const reportRoom = await transaction.maintenanceReport.findUnique({
      where: { id: input.reportId },
      select: { roomId: true },
    });
    if (!reportRoom) throw new RoomOperationError("Maintenance report was not found.");
    await transaction.$queryRaw`
      SELECT id FROM rooms WHERE id = ${reportRoom.roomId} FOR UPDATE
    `;
    const [report] = await transaction.$queryRaw<
      Array<{
        id: string;
        roomId: string;
        status: "REPORTED" | "IN_PROGRESS" | "RESOLVED";
      }>
    >`
      SELECT id, roomId, status
      FROM maintenance_reports
      WHERE id = ${input.reportId}
      FOR UPDATE
    `;
    if (!report) throw new RoomOperationError("Maintenance report was not found.");
    if (report.status === "RESOLVED") {
      throw new RoomOperationError("Maintenance report is already resolved.");
    }

    await transaction.$queryRaw`
      SELECT id FROM rooms WHERE id = ${report.roomId} FOR UPDATE
    `;
    const [room] = await transaction.$queryRaw<
      Array<{
        isActive: boolean;
        operationalStatus: "READY" | "OCCUPIED" | "BLOCKED" | "OUT_OF_SERVICE";
        housekeepingStatus: "CLEAN" | "DIRTY" | "IN_PROGRESS" | "INSPECTED";
        maintenanceStatus: "NONE" | "REPORTED" | "IN_PROGRESS" | "RESOLVED";
      }>
    >`
      SELECT isActive, operationalStatus, housekeepingStatus, maintenanceStatus
      FROM rooms
      WHERE id = ${report.roomId}
      FOR UPDATE
    `;
    if (!room) throw new RoomOperationError("Room was not found.");

    await transaction.maintenanceReport.update({
      where: { id: report.id },
      data: {
        status: "RESOLVED",
        resolutionNote: input.resolutionNote.trim(),
        resolvedAt: now,
      },
    });
    await transaction.maintenanceHistory.create({
      data: {
        reportId: report.id,
        actorUserId: input.actorUserId,
        previousStatus: report.status,
        newStatus: "RESOLVED",
        note: input.resolutionNote.trim(),
      },
    });
    const openMaintenance = await getOpenMaintenancePriorities(transaction, report.roomId);
    const hasBlockingMaintenance = openMaintenance.some(
      (item) => item.priority === "HIGH" || item.priority === "CRITICAL",
    );
    const shouldReady =
      room.isActive &&
      room.operationalStatus !== "OCCUPIED" &&
      room.operationalStatus !== "OUT_OF_SERVICE" &&
      room.housekeepingStatus === "INSPECTED" &&
      !hasBlockingMaintenance;
    const newOperational: typeof room.operationalStatus =
      shouldReady
        ? "READY"
        : hasBlockingMaintenance && room.operationalStatus === "READY"
          ? "BLOCKED"
          : room.operationalStatus;
    const newMaintenance: "REPORTED" | "NONE" =
      hasBlockingMaintenance ? "REPORTED" : "NONE";
    await transaction.room.update({
      where: { id: report.roomId },
      data: {
        maintenanceStatus: newMaintenance,
        operationalStatus: newOperational,
        isOperationalReady:
          newOperational === "READY" &&
          room.housekeepingStatus === "INSPECTED",
      },
    });
    await transaction.roomStatusHistory.create({
      data: {
        roomId: report.roomId,
        actorUserId: input.actorUserId,
        previousOperational: room.operationalStatus,
        newOperational,
        previousHousekeeping: room.housekeepingStatus,
        newHousekeeping: room.housekeepingStatus,
        previousMaintenance: room.maintenanceStatus,
        newMaintenance,
        action: "MAINTENANCE_RESOLVED",
        reason: input.resolutionNote.trim(),
      },
    });
    return { reportId: report.id, status: "RESOLVED" };
  });
}
