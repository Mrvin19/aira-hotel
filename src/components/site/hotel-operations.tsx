"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

export function HousekeepingOperations({ canUpdate }: { canUpdate: boolean }) {
  const [tasks, setTasks] = useState<Array<{
    id: string;
    status: string;
    priority: string;
    room: { roomNumber: string };
    assignedTo: null | { name: string; isCurrentUser: boolean };
  }>>([]);
  const [errorMessage, setErrorMessage] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/staff/housekeeping/tasks", { cache: "no-store" });
    const body = (await response.json()) as { tasks?: typeof tasks; message?: string };
    if (!response.ok || !body.tasks) throw new Error(body.message ?? "Tasks could not be loaded.");
    setTasks(body.tasks);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) =>
        setErrorMessage(error instanceof Error ? error.message : "Tasks could not be loaded."),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function updateTask(taskId: string, status: string) {
    setErrorMessage("");
    const response = await fetch("/api/staff/housekeeping/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, status }),
    });
    const body = (await response.json()) as { message?: string };
    if (!response.ok) { setErrorMessage(body.message ?? "Task could not be updated."); return; }
    await load();
  }

  return (
    <section>
      <h2>Housekeeping tasks</h2>
      {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
      {tasks.length ? tasks.map((task) => (
        <article className="staff-placeholder-panel" key={task.id}>
          <p><strong>Room {task.room.roomNumber}</strong> · {task.priority} · {task.status}</p>
          <p>
            {task.assignedTo
              ? `Assigned to ${task.assignedTo.isCurrentUser ? "you" : task.assignedTo.name}`
              : "Unassigned · starting this task assigns it to you"}
          </p>
          {canUpdate ? (
            <div>
              {task.status === "DIRTY" ? <button onClick={() => void updateTask(task.id, "IN_PROGRESS")} type="button">Start cleaning</button> : null}
              {task.status === "IN_PROGRESS" ? <button onClick={() => void updateTask(task.id, "CLEAN")} type="button">Mark clean</button> : null}
              {task.status === "CLEAN" ? (
                <>
                  <button onClick={() => void updateTask(task.id, "INSPECTED")} type="button">Inspect passed</button>
                  <button onClick={() => void updateTask(task.id, "RECLEAN_REQUIRED")} type="button">Re-clean required</button>
                </>
              ) : null}
              {task.status === "RECLEAN_REQUIRED" ? <button onClick={() => void updateTask(task.id, "IN_PROGRESS")} type="button">Re-clean</button> : null}
            </div>
          ) : null}
        </article>
      )) : <p>No housekeeping tasks are available.</p>}
    </section>
  );
}

export function MaintenanceOperations({ canReport, canResolve }: { canReport: boolean; canResolve: boolean }) {
  const [reports, setReports] = useState<Array<{ id: string; status: string; priority: string; category: string; description: string; room: { roomNumber: string } }>>([]);
  const [rooms, setRooms] = useState<Array<{ id: string; roomNumber: string }>>([]);
  const [errorMessage, setErrorMessage] = useState("");

  const load = useCallback(async () => {
    const [reportsResponse, roomsResponse] = await Promise.all([
      fetch("/api/staff/maintenance/reports", { cache: "no-store" }),
      fetch("/api/staff/rooms", { cache: "no-store" }),
    ]);
    const reportsBody = (await reportsResponse.json()) as { reports?: typeof reports; message?: string };
    const roomsBody = (await roomsResponse.json()) as { rooms?: typeof rooms; message?: string };
    if (!reportsResponse.ok || !reportsBody.reports) throw new Error(reportsBody.message ?? "Reports could not be loaded.");
    if (!roomsResponse.ok || !roomsBody.rooms) throw new Error(roomsBody.message ?? "Rooms could not be loaded.");
    setReports(reportsBody.reports);
    setRooms(roomsBody.rooms);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) =>
        setErrorMessage(error instanceof Error ? error.message : "Maintenance could not be loaded."),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function createReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/staff/maintenance/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: String(form.get("roomId")),
        category: String(form.get("category")),
        description: String(form.get("description")),
        priority: String(form.get("priority")),
      }),
    });
    const body = (await response.json()) as { message?: string };
    if (!response.ok) { setErrorMessage(body.message ?? "Report could not be created."); return; }
    await load();
  }

  async function resolve(reportId: string) {
    const response = await fetch("/api/staff/maintenance/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, resolutionNote: "Maintenance work completed and verified." }),
    });
    const body = (await response.json()) as { message?: string };
    if (!response.ok) { setErrorMessage(body.message ?? "Report could not be resolved."); return; }
    await load();
  }

  return (
    <div>
      {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
      {canReport ? (
        <section>
          <h2>New maintenance report</h2>
          <form className="staff-form" onSubmit={(event) => void createReport(event)}>
            <label>Room<select name="roomId" required>{rooms.map((room) => <option key={room.id} value={room.id}>{room.roomNumber}</option>)}</select></label>
            <label>Category<select name="category"><option>AC</option><option>Plumbing</option><option>Electrical</option><option>Furniture</option><option>Bathroom</option><option>Internet</option><option>Other</option></select></label>
            <label>Priority<select name="priority"><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></label>
            <label>Description<textarea name="description" minLength={3} maxLength={500} required /></label>
            <button className="staff-primary-button" type="submit">Create report</button>
          </form>
        </section>
      ) : null}
      <section>
        <h2>Maintenance reports</h2>
        {reports.length ? reports.map((report) => (
          <article className="staff-placeholder-panel" key={report.id}>
            <p><strong>Room {report.room.roomNumber}</strong> · {report.category} · {report.priority} · {report.status}</p>
            <p>{report.description}</p>
            {canResolve && report.status !== "RESOLVED" ? <button onClick={() => void resolve(report.id)} type="button">Resolve</button> : null}
          </article>
        )) : <p>No maintenance reports are available.</p>}
      </section>
    </div>
  );
}
