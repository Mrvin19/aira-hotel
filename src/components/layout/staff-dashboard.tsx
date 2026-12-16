"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { StaffIdentity, StaffNavigationItem } from "@/server/auth/permissions";

interface RoomSummary {
  id: string;
  roomNumber: string;
  floor: number;
  isActive: boolean;
  isOperationalReady: boolean;
  operationalStatus: string;
  housekeepingStatus: string;
  maintenanceStatus: string;
  roomType: null | { name: string };
}

interface DailyOperations {
  date: string;
  arrivals: Array<{
    reference: string;
    status: string;
    paymentStatus: string;
    assigned: boolean;
  }>;
  departures: Array<{ reference: string; status: string; assigned: boolean }>;
  currentStays: number;
  unassignedReservations: number;
  blockedRooms: Array<{
    roomNumber: string;
    floor: number;
    operationalStatus: string;
  }>;
  pendingHousekeepingTasks: number;
}

interface ReservationSummary {
  reference: string;
  channel: string;
  status: string;
  checkIn: string;
  checkOut: string;
  payment: null | { status: string };
}

interface HousekeepingTask {
  id: string;
  status: string;
  priority: string;
  createdAt: string;
  room: { roomNumber: string; floor: number; operationalStatus: string };
  history: Array<{ createdAt: string; toStatus: string }>;
}

interface DashboardData {
  rooms?: RoomSummary[];
  daily?: DailyOperations;
  reservations?: ReservationSummary[];
  tasks?: HousekeepingTask[];
}

interface StaffDashboardProps {
  staff: StaffIdentity;
  title: string;
  description: string;
  quickLinks: readonly StaffNavigationItem[];
}

export function StaffDashboard({
  staff,
  title,
  description,
  quickLinks,
}: StaffDashboardProps) {
  const [data, setData] = useState<DashboardData>({});
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const urls = dashboardDataUrls(staff.role);

    void Promise.all(
      urls.map(async ([key, url]) => [
        key,
        await fetchDashboardData(url, key, controller.signal),
      ] as const),
    )
      .then((entries) => {
        if (controller.signal.aborted) return;
        setData(Object.fromEntries(entries) as DashboardData);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setErrorMessage(
          error instanceof Error ? error.message : "Dashboard data could not be loaded.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [staff.role]);

  const firstName = staff.name.trim().split(/\s+/)[0] || "there";
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date()),
    [],
  );

  return (
    <div className={`staff-home staff-home--${staff.role.toLowerCase().replaceAll("_", "-")}`}>
      <header className="staff-home__heading">
        <div>
          <p className="staff-eyebrow">{title} · {staff.role.replaceAll("_", " ")} · {todayLabel}</p>
          <h1>Good morning, {firstName}</h1>
          <p>{description}</p>
        </div>
        <span className="staff-home__date">{todayLabel}</span>
      </header>

      {errorMessage ? (
        <p className="staff-form-error staff-home__error" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {staff.role === "ADMIN" ? (
        <AdminDashboard data={data} isLoading={isLoading} quickLinks={quickLinks} />
      ) : staff.role === "FRONT_DESK" ? (
        <FrontDeskDashboard data={data} isLoading={isLoading} quickLinks={quickLinks} />
      ) : (
        <HousekeepingDashboard data={data} isLoading={isLoading} quickLinks={quickLinks} />
      )}
    </div>
  );
}

function AdminDashboard({
  data,
  isLoading,
  quickLinks,
}: {
  data: DashboardData;
  isLoading: boolean;
  quickLinks: readonly StaffNavigationItem[];
}) {
  const rooms = data.rooms ?? [];
  const daily = data.daily;
  const activeRooms = rooms.filter((room) => room.isActive);
  const pendingPayments = (data.reservations ?? []).filter(
    (reservation) =>
      reservation.payment?.status === "PENDING" &&
      reservation.status === "PENDING_PAYMENT",
  );
  const occupied = activeRooms.filter((room) => room.operationalStatus === "OCCUPIED");
  const available = activeRooms.filter(
    (room) =>
      room.operationalStatus === "READY" &&
      room.isOperationalReady &&
      room.housekeepingStatus === "INSPECTED" &&
      room.maintenanceStatus !== "REPORTED" &&
      room.maintenanceStatus !== "IN_PROGRESS",
  );
  const attention = activeRooms.filter(
    (room) =>
      room.operationalStatus === "BLOCKED" ||
      room.operationalStatus === "OUT_OF_SERVICE" ||
      room.maintenanceStatus !== "NONE",
  );
  const roomGroups = [
    { label: "Available", count: available.length, tone: "ready" },
    { label: "Occupied", count: occupied.length, tone: "occupied" },
    { label: "Needs attention", count: attention.length, tone: "attention" },
  ];

  return (
    <>
      <MetricGrid
        isLoading={isLoading}
        metrics={[
          { label: "Total active rooms", value: activeRooms.length, detail: "Configured in room directory", icon: "room" },
          { label: "Available now", value: available.length, detail: "Ready and inspected", icon: "ready", tone: "success" },
          { label: "Occupied now", value: occupied.length, detail: "Current operational status", icon: "stay" },
          { label: "Need attention", value: attention.length, detail: "Blocked, out of service or maintenance", icon: "alert", tone: attention.length ? "warning" : "neutral" },
          { label: "Pending payment", value: pendingPayments.length, detail: "Latest 50 reservation records", icon: "payment", tone: pendingPayments.length ? "warning" : "neutral" },
        ]}
      />
      <div className="staff-home__grid staff-home__grid--wide">
        <section className="staff-panel">
          <PanelHeading eyebrow="Hotel operations" title="Room status" />
          {isLoading ? <LoadingLine /> : rooms.length ? (
            <div className="staff-status-list">
              {roomGroups.map((item) => (
                <div className="staff-status-list__item" key={item.label}>
                  <span className={`staff-status-dot staff-status-dot--${item.tone}`} />
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                  <div className="staff-status-track" aria-hidden="true">
                    <span
                      className={`staff-status-track__fill staff-status-track__fill--${item.tone}`}
                      style={{ width: `${activeRooms.length ? Math.min((item.count / activeRooms.length) * 100, 100) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : <EmptyState text="Room status data is not available." />}
          <Link className="staff-panel__link" href="/staff/modules/floor-plan">Open floor plan <span aria-hidden="true">→</span></Link>
        </section>

        <section className="staff-panel">
          <PanelHeading eyebrow="Today" title="Reservations & attention" />
          {daily ? (
            <>
              <div className="staff-activity-metrics">
                <CountItem label="Arrivals" value={daily.arrivals.length} />
                <CountItem label="Departures" value={daily.departures.length} />
                <CountItem label="Unassigned" value={daily.unassignedReservations} tone="warning" />
              </div>
              {daily.blockedRooms.length ? (
                <div className="staff-alert-list">
                  {daily.blockedRooms.slice(0, 3).map((room) => (
                    <p key={room.roomNumber}>
                      <span className="staff-status-dot staff-status-dot--attention" />
                      Room {room.roomNumber} · {room.operationalStatus.replaceAll("_", " ").toLowerCase()}
                    </p>
                  ))}
                </div>
              ) : <EmptyState text="No blocked or out-of-service rooms reported today." />}
            </>
          ) : isLoading ? <LoadingLine /> : <EmptyState text="Today’s operational summary is not available." />}
          <Link className="staff-panel__link" href="/staff/modules/reservations">Review reservations <span aria-hidden="true">→</span></Link>
        </section>
      </div>
      <section className="staff-panel">
        <PanelHeading eyebrow="Reservations" title="Recent bookings" />
        {data.reservations ? (
          <ReservationList
            items={data.reservations.slice(0, 5).map((item) => ({
              reference: item.reference,
              status: item.status,
              detail: `${item.channel.replaceAll("_", " ").toLowerCase()} · check-in ${formatDate(item.checkIn)}`,
            }))}
            emptyText="No recent reservations are available."
          />
        ) : isLoading ? <LoadingLine /> : <EmptyState text="Recent reservations are not available." />}
        <Link className="staff-panel__link" href="/staff/modules/reservations">Open reservations <span aria-hidden="true">→</span></Link>
      </section>
      <QuickAccess items={quickLinks} />
    </>
  );
}

function FrontDeskDashboard({
  data,
  isLoading,
  quickLinks,
}: {
  data: DashboardData;
  isLoading: boolean;
  quickLinks: readonly StaffNavigationItem[];
}) {
  const daily = data.daily;
  const roomsReady = (data.rooms ?? []).filter(
    (room) =>
      room.isActive &&
      room.operationalStatus === "READY" &&
      room.isOperationalReady &&
      room.housekeepingStatus === "INSPECTED" &&
      room.maintenanceStatus !== "REPORTED" &&
      room.maintenanceStatus !== "IN_PROGRESS",
  ).length;
  const pendingPayments = (data.reservations ?? []).filter(
    (reservation) => reservation.payment?.status === "PENDING" && reservation.status === "PENDING_PAYMENT",
  );

  return (
    <>
      <MetricGrid
        isLoading={isLoading}
        metrics={[
          { label: "Expected arrivals", value: daily?.arrivals.length, detail: "Scheduled for today", icon: "arrival" },
          { label: "Expected departures", value: daily?.departures.length, detail: "Scheduled for today", icon: "departure" },
          { label: "Guests staying", value: daily?.currentStays, detail: "Checked-in reservations", icon: "stay" },
          { label: "Awaiting payment", value: pendingPayments.length, detail: "Pending status · last 50 reservations", icon: "payment", tone: pendingPayments.length ? "warning" : "neutral" },
          { label: "Rooms ready", value: roomsReady, detail: "Inspected and available for check-in", icon: "ready", tone: "success" },
        ]}
      />
      <div className="staff-home__grid staff-home__grid--wide">
        <section className="staff-panel">
          <PanelHeading eyebrow="Arrivals" title="Today at the front desk" />
          {daily ? (
            <ReservationList items={daily.arrivals.map((item) => ({
              reference: item.reference,
              status: item.status,
              detail: `${item.paymentStatus.replaceAll("_", " ").toLowerCase()} · ${item.assigned ? "room assigned" : "room unassigned"}`,
            }))} emptyText="No arrivals are scheduled for today." />
          ) : isLoading ? <LoadingLine /> : <EmptyState text="Today's arrival list is not available." />}
          <Link className="staff-panel__link" href="/staff/modules/reservations">Find a reservation <span aria-hidden="true">→</span></Link>
        </section>
        <section className="staff-panel">
          <PanelHeading eyebrow="Departures" title="Check-outs & follow-up" />
          {daily ? (
            <>
              <ReservationList items={daily.departures.map((item) => ({
                reference: item.reference,
                status: item.status,
                detail: item.assigned ? "room assigned" : "room unassigned",
              }))} emptyText="No departures are scheduled for today." />
              <div className="staff-panel__summary">
                <span>Reservations without room assignment</span>
                <strong>{daily.unassignedReservations}</strong>
              </div>
            </>
          ) : isLoading ? <LoadingLine /> : <EmptyState text="Today's departure list is not available." />}
          <Link className="staff-panel__link" href="/staff/modules/check-in-out">Open check-in / check-out <span aria-hidden="true">→</span></Link>
        </section>
      </div>
      <section className="staff-panel staff-home__payments">
        <PanelHeading eyebrow="Payment follow-up" title="Pending payment records" />
        {data.reservations ? (
          <ReservationList
            items={pendingPayments.slice(0, 5).map((item) => ({
              reference: item.reference,
              status: item.payment?.status ?? item.status,
              detail: `${item.channel.replaceAll("_", " ").toLowerCase()} · check-in ${formatDate(item.checkIn)}`,
            }))}
            emptyText="No pending payment records in the latest reservation list."
          />
        ) : isLoading ? <LoadingLine /> : <EmptyState text="Reservation payment statuses are not available." />}
        <Link className="staff-panel__link" href="/staff/modules/payments">Review payment records <span aria-hidden="true">→</span></Link>
      </section>
      <QuickAccess items={quickLinks} />
    </>
  );
}

function HousekeepingDashboard({
  data,
  isLoading,
  quickLinks,
}: {
  data: DashboardData;
  isLoading: boolean;
  quickLinks: readonly StaffNavigationItem[];
}) {
  const tasks = data.tasks ?? [];
  const rooms = (data.rooms ?? []).filter((room) => room.isActive);
  const dirty = tasks.filter((task) => task.status === "DIRTY" || task.status === "RECLEAN_REQUIRED");
  const inProgress = tasks.filter((task) => task.status === "IN_PROGRESS");
  const clean = tasks.filter((task) => task.status === "CLEAN");
  const today = getJakartaDate();
  const completedToday = tasks.filter((task) =>
    task.history.some(
      (item) => item.toStatus === "CLEAN" && getJakartaDateFor(item.createdAt) === today,
    ),
  ).length;
  const readyRooms = rooms.filter(
    (room) => room.operationalStatus === "READY" && room.housekeepingStatus === "INSPECTED",
  );
  const maintenanceRooms = rooms.filter((room) => room.maintenanceStatus !== "NONE");

  return (
    <>
      <MetricGrid
        isLoading={isLoading}
        metrics={[
          { label: "Cleaning required", value: dirty.length, detail: "Dirty and re-clean tasks", icon: "cleaning", tone: dirty.length ? "warning" : "neutral" },
          { label: "In progress", value: inProgress.length, detail: "Active cleaning tasks", icon: "progress" },
          { label: "Ready rooms", value: readyRooms.length, detail: "Operational and inspected", icon: "ready", tone: "success" },
          { label: "Maintenance attention", value: maintenanceRooms.length, detail: "Rooms with an open status", icon: "alert", tone: maintenanceRooms.length ? "warning" : "neutral" },
          { label: "Completed today", value: completedToday, detail: "Latest 100 task records", icon: "ready", tone: "success" },
        ]}
      />
      <div className="staff-home__grid staff-home__grid--wide">
        <section className="staff-panel">
          <PanelHeading eyebrow="Work queue" title="Priority room tasks" />
          {data.tasks ? (
            <TaskList tasks={[...dirty, ...inProgress, ...clean].slice(0, 6)} />
          ) : isLoading ? <LoadingLine /> : <EmptyState text="Housekeeping tasks are not available." />}
          <Link className="staff-panel__link" href="/staff/modules/housekeeping">Open housekeeping tasks <span aria-hidden="true">→</span></Link>
        </section>
        <section className="staff-panel">
          <PanelHeading eyebrow="Room readiness" title="Housekeeping status" />
          {data.rooms ? (
            <div className="staff-status-list">
              <CountStatus label="Ready and inspected" value={readyRooms.length} tone="ready" />
              <CountStatus label="Cleaning in progress" value={inProgress.length} tone="occupied" />
              <CountStatus label="Needs cleaning" value={dirty.length} tone="attention" />
              <CountStatus label="Maintenance attention" value={maintenanceRooms.length} tone="attention" />
            </div>
          ) : isLoading ? <LoadingLine /> : <EmptyState text="Room readiness data is not available." />}
          <Link className="staff-panel__link" href="/staff/modules/floor-plan">View room floor plan <span aria-hidden="true">→</span></Link>
        </section>
      </div>
      <QuickAccess items={quickLinks} />
    </>
  );
}

type Metric = {
  label: string;
  value: number | undefined;
  detail: string;
  icon: string;
  tone?: "success" | "warning" | "neutral";
};

function MetricGrid({ metrics, isLoading }: { metrics: Metric[]; isLoading: boolean }) {
  return (
    <section className="staff-metric-grid" aria-label="Key figures">
      {metrics.map((metric, index) => (
        <article className={`staff-metric-card${metric.tone ? ` staff-metric-card--${metric.tone}` : ""}`} key={metric.label} style={{ animationDelay: `${index * 55}ms` }}>
          <span className="staff-metric-card__icon" aria-hidden="true"><MetricIcon name={metric.icon} /></span>
          <span className="staff-metric-card__label">{metric.label}</span>
          <strong>{isLoading ? <span className="staff-skeleton" aria-label="Loading" /> : metric.value ?? "—"}</strong>
          <span className="staff-metric-card__detail">{metric.detail}</span>
        </article>
      ))}
    </section>
  );
}

function QuickAccess({ items }: { items: readonly StaffNavigationItem[] }) {
  const shortcuts = items.filter((item) => item.href !== "/staff");
  return (
    <section className="staff-panel staff-quick-access">
      <PanelHeading eyebrow="Your workspace" title="Quick access" />
      <div className="staff-quick-access__links">
        {shortcuts.map((item) => (
          <Link href={item.href} key={item.href}>
            <span>{item.label}</span><span aria-hidden="true">↗</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function PanelHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="staff-panel__heading">
      <p>{eyebrow}</p>
      <h2>{title}</h2>
    </div>
  );
}

function CountItem({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "warning" | "neutral" }) {
  return <div className={`staff-count-item staff-count-item--${tone}`}><span>{label}</span><strong>{value}</strong></div>;
}

function CountStatus({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="staff-status-list__item">
      <span className={`staff-status-dot staff-status-dot--${tone}`} />
      <span>{label}</span><strong>{value}</strong>
    </div>
  );
}

function ReservationList({
  items,
  emptyText,
}: {
  items: Array<{ reference: string; status: string; detail: string }>;
  emptyText: string;
}) {
  if (!items.length) return <EmptyState text={emptyText} />;
  return (
    <ul className="staff-record-list">
      {items.map((item) => (
        <li key={item.reference}>
          <span className="staff-record-list__icon" aria-hidden="true"><MetricIcon name="reservation" /></span>
          <span className="staff-record-list__content">
            <strong>{item.reference}</strong>
            <small>{item.detail}</small>
          </span>
          <span className={`staff-status-badge staff-status-badge--${statusTone(item.status)}`}>{item.status.replaceAll("_", " ").toLowerCase()}</span>
        </li>
      ))}
    </ul>
  );
}

function TaskList({ tasks }: { tasks: HousekeepingTask[] }) {
  if (!tasks.length) return <EmptyState text="No open housekeeping tasks are available." />;
  return (
    <ul className="staff-record-list staff-record-list--tasks">
      {tasks.map((task) => (
        <li key={task.id}>
          <span className="staff-record-list__icon" aria-hidden="true"><MetricIcon name="cleaning" /></span>
          <span className="staff-record-list__content">
            <strong>Room {task.room.roomNumber} <small>· Floor {task.room.floor}</small></strong>
            <small>{task.priority.toLowerCase()} priority · updated {formatDate(task.history[0]?.createdAt ?? task.createdAt)}</small>
          </span>
          <span className={`staff-status-badge staff-status-badge--${statusTone(task.status)}`}>{task.status.replaceAll("_", " ").toLowerCase()}</span>
        </li>
      ))}
    </ul>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="staff-empty-state">{text}</p>;
}

function LoadingLine() {
  return <p className="staff-loading-line" role="status">Loading operational data…</p>;
}

function MetricIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    room: "M3 19V7m0 8h18v4M3 12h18v3M7 12V9h5v3",
    ready: "m5 12 4 4L19 6",
    stay: "M3 19V7m0 8h18v4M3 12h18v3",
    alert: "M12 3 2.8 20h18.4L12 3Zm0 6v5m0 3h.01",
    arrival: "M12 19V5m-6 6 6-6 6 6",
    departure: "M12 5v14m-6-6 6 6 6-6",
    payment: "M4 6h16v12H4zM4 10h16",
    cleaning: "M4 19h16M7 16l2-7h6l2 7M10 6h4m-2-3v3",
    progress: "M12 3a9 9 0 1 0 9 9M12 7v5l3 2",
    reservation: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  };
  return <svg aria-hidden="true" fill="none" viewBox="0 0 24 24"><path d={paths[name] ?? paths.room} /></svg>;
}

function dashboardDataUrls(role: StaffIdentity["role"]): Array<[keyof DashboardData, string]> {
  if (role === "ADMIN") {
    return [
      ["rooms", "/api/staff/rooms"],
      ["daily", "/api/staff/operations/daily"],
      ["reservations", "/api/staff/reservations"],
    ];
  }
  if (role === "FRONT_DESK") {
    return [
      ["daily", "/api/staff/operations/daily"],
      ["reservations", "/api/staff/reservations"],
      ["rooms", "/api/staff/rooms"],
    ];
  }
  return [
    ["rooms", "/api/staff/rooms"],
    ["tasks", "/api/staff/housekeeping/tasks"],
  ];
}

async function fetchDashboardData(
  url: string,
  key: keyof DashboardData,
  signal: AbortSignal,
): Promise<DashboardData[keyof DashboardData]> {
  const response = await fetch(url, { cache: "no-store", signal });
  const body = (await response.json()) as Record<string, unknown> & { message?: string };
  if (!response.ok) {
    throw new Error(body.message ?? "Dashboard data could not be loaded.");
  }
  const responseKey = key === "daily" ? "operations" : key;
  const value = body[responseKey];
  if (key === "daily" && value && typeof value === "object") {
    return value as DailyOperations;
  }
  if (!Array.isArray(value)) {
    throw new Error(body.message ?? "Dashboard returned an unexpected response.");
  }
  return value as DashboardData[keyof DashboardData];
}

function statusTone(value: string) {
  const normalized = value.toUpperCase();
  if (["PAID", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "INSPECTED", "CLEAN", "READY"].includes(normalized)) return "success";
  if (["PENDING", "PENDING_PAYMENT", "DIRTY", "RECLEAN_REQUIRED", "BLOCKED", "OUT_OF_SERVICE", "HIGH", "CRITICAL"].includes(normalized)) return "warning";
  if (["FAILED", "CANCELLED", "EXPIRED", "REJECTED"].includes(normalized)) return "danger";
  return "neutral";
}

function formatDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(parsed);
}

function getJakartaDate() {
  return getJakartaDateFor(new Date().toISOString());
}

function getJakartaDateFor(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}
