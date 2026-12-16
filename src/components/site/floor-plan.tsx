"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

interface PlanRoom {
  id: string;
  roomNumber: string;
  floor: number;
  isActive: boolean;
  operationalStatus: string;
  housekeepingStatus: string;
  maintenanceStatus: string;
  roomType: null | { slug: string; name: string };
}

interface ReservationRoomDetail {
  reservationRoomId: string;
  roomTypeId: string;
  roomTypeName: string;
  assignedRoomId: string | null;
  candidates: Array<{ id: string; roomNumber: string; floor: number }>;
}

interface ReservationDetail {
  reference: string;
  status: string;
  channel: string;
  payment: null | { status: string };
  rooms: ReservationRoomDetail[];
}

interface HousekeepingTask {
  id: string;
  status: string;
  priority: string;
  room: { roomNumber: string };
}

interface MaintenanceReport {
  id: string;
  status: string;
  priority: string;
  category: string;
  room: { roomNumber: string };
}

export type FloorPlanRole =
  | "ADMIN"
  | "MANAGER"
  | "FRONT_DESK"
  | "HOUSEKEEPING";

const ROOM_TYPE_COLORS: Record<string, string> = {
  superior: "superior",
  deluxe: "deluxe",
  executive: "executive",
  "junior-suite": "junior-suite",
};

export function FloorPlan({ role }: { role?: FloorPlanRole }) {
  const [rooms, setRooms] = useState<PlanRoom[]>([]);
  const [floor, setFloor] = useState(1);
  const [selectedRoom, setSelectedRoom] = useState<PlanRoom | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [reservationReference, setReservationReference] = useState("");
  const [reservationDetail, setReservationDetail] =
    useState<ReservationDetail | null>(null);
  const [housekeepingTasks, setHousekeepingTasks] = useState<
    HousekeepingTask[]
  >([]);
  const [maintenanceReports, setMaintenanceReports] = useState<
    MaintenanceReport[]
  >([]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/staff/rooms", {
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      const body = (await response.json()) as {
        rooms?: PlanRoom[];
        message?: string;
      };
      if (!response.ok || !body.rooms) {
        throw new Error(body.message ?? "Floor plan could not be loaded.");
      }
      setRooms(body.rooms);
      setSelectedRoom((current) =>
        current
          ? body.rooms?.find((room) => room.id === current.id) ?? null
          : null,
      );
      if (role === "ADMIN" || role === "HOUSEKEEPING") {
        const tasksResponse = await fetch("/api/staff/housekeeping/tasks", {
          cache: "no-store",
        });
        const tasksBody = (await tasksResponse.json()) as {
          tasks?: HousekeepingTask[];
        };
        if (tasksResponse.ok && tasksBody.tasks) {
          setHousekeepingTasks(tasksBody.tasks);
        }
      }
      if (
        role === "ADMIN" ||
        role === "MANAGER" ||
        role === "HOUSEKEEPING"
      ) {
        const maintenanceResponse = await fetch(
          "/api/staff/maintenance/reports",
          { cache: "no-store" },
        );
        const maintenanceBody = (await maintenanceResponse.json()) as {
          reports?: MaintenanceReport[];
        };
        if (maintenanceResponse.ok && maintenanceBody.reports) {
          setMaintenanceReports(maintenanceBody.reports);
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Floor plan could not be loaded.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [role]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function loadReservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    const reference = reservationReference.trim().toUpperCase();
    if (!reference) {
      setErrorMessage("Enter a reservation reference.");
      return;
    }
    try {
      const response = await fetch(
        `/api/staff/reservations/${encodeURIComponent(reference)}`,
        { cache: "no-store" },
      );
      const body = (await response.json()) as {
        reservation?: ReservationDetail;
        message?: string;
      };
      if (!response.ok || !body.reservation) {
        throw new Error(
          body.message ?? "Reservation details could not be loaded.",
        );
      }
      setReservationDetail(body.reservation);
      setSelectedRoom(null);
    } catch (error) {
      setReservationDetail(null);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Reservation details could not be loaded.",
      );
    }
  }

  async function assignSelectedRoom(room: PlanRoom) {
    if (!reservationDetail) return;
    const reservationRoom = reservationDetail.rooms.find((item) =>
      item.candidates.some((candidate) => candidate.id === room.id),
    );
    if (!reservationRoom) {
      setErrorMessage(
        "This room is not eligible for the selected reservation.",
      );
      return;
    }
    if (
      !window.confirm(
        `Assign room ${room.roomNumber} to reservation ${reservationDetail.reference}?`,
      )
    ) {
      return;
    }
    setErrorMessage("");
    try {
      const response = await fetch(
        `/api/staff/reservations/${encodeURIComponent(reservationDetail.reference)}/assignment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reservationRoomId: reservationRoom.reservationRoomId,
            roomId: room.id,
          }),
        },
      );
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(body.message ?? "Room could not be assigned.");
      }
      await load();
      await loadReservationDetailOnly(reservationDetail.reference);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Room could not be assigned.",
      );
    }
  }

  async function loadReservationDetailOnly(reference: string) {
    const response = await fetch(
      `/api/staff/reservations/${encodeURIComponent(reference)}`,
      { cache: "no-store" },
    );
    const body = (await response.json()) as {
      reservation?: ReservationDetail;
    };
    if (response.ok && body.reservation) {
      setReservationDetail(body.reservation);
    }
  }

  const floorRooms = rooms
    .filter((room) => room.floor === floor)
    .sort((left, right) => left.roomNumber.localeCompare(right.roomNumber));
  const leftRooms = floorRooms.slice(0, 6);
  const rightRooms = floorRooms.slice(6, 12);
  const eligibleRoomIds = new Set(
    role === "FRONT_DESK"
      ? reservationDetail?.rooms.flatMap((room) =>
          room.candidates.map((candidate) => candidate.id),
        ) ?? []
      : [],
  );
  const assignmentDetailLoaded =
    role === "FRONT_DESK" && reservationDetail !== null;

  return (
    <section className="floor-plan">
      <header className="floor-plan-header">
        <div>
          <p className="staff-eyebrow">Official Simulated Floor Plan v1.0</p>
          <h2>Hotel room floor plan</h2>
          <p>Operational status comes directly from the room directory.</p>
        </div>
        <button
          className="staff-secondary-button"
          type="button"
          onClick={() => void load()}
          disabled={isLoading}
        >
          {isLoading ? "Refreshing…" : "Refresh data"}
        </button>
      </header>

      {errorMessage ? (
        <p className="staff-form-error" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <nav className="floor-plan-tabs" aria-label="Select hotel floor">
        {[1, 2, 3, 4, 5].map((floorNumber) => (
          <button
            className={floor === floorNumber ? "is-active" : ""}
            type="button"
            key={floorNumber}
            aria-pressed={floor === floorNumber}
            onClick={() => {
              setFloor(floorNumber);
              setSelectedRoom(null);
            }}
          >
            Floor {floorNumber}
          </button>
        ))}
      </nav>

      <div className="floor-plan-legend" aria-label="Room type and status legend">
        <span><i className="floor-plan-type-superior" />Superior</span>
        <span><i className="floor-plan-type-deluxe" />Deluxe</span>
        <span><i className="floor-plan-type-executive" />Executive</span>
        <span><i className="floor-plan-type-junior-suite" />Junior Suite</span>
        <span><i className="floor-plan-status-ready" />Ready</span>
        <span><i className="floor-plan-status-blocked" />Blocked / dirty</span>
        <span><i className="floor-plan-status-maintenance" />Maintenance</span>
      </div>

      {role === "FRONT_DESK" ? (
        <div className="floor-plan-assignment">
          <form onSubmit={loadReservation}>
            <label htmlFor="floor-plan-reservation">
              Reservation reference
              <input
                id="floor-plan-reservation"
                className="staff-field"
                value={reservationReference}
                onChange={(event) =>
                  setReservationReference(event.target.value)
                }
                placeholder="AIRA..."
              />
            </label>
            <button className="staff-secondary-button" type="submit">
              Load eligible rooms
            </button>
          </form>
          {reservationDetail ? (
            <p role="status">
              {reservationDetail.reference} · {reservationDetail.status} · Payment{" "}
              {reservationDetail.payment?.status ?? "PENDING"}
            </p>
          ) : null}
        </div>
      ) : null}

      {role === "HOUSEKEEPING" || role === "ADMIN" ? (
        <div className="floor-plan-operational-list">
          <strong>Housekeeping</strong>
          <span>
            {housekeepingTasks.filter((task) =>
              ["DIRTY", "IN_PROGRESS", "CLEAN", "RECLEAN_REQUIRED"].includes(
                task.status,
              ),
            ).length}{" "}active task(s)
          </span>
          {housekeepingTasks
            .filter((task) => task.status !== "INSPECTED")
            .slice(0, 8)
            .map((task) => (
              <span key={task.id}>
                Room {task.room.roomNumber}: {task.status.replaceAll("_", " ")}
              </span>
            ))}
        </div>
      ) : null}

      {role === "ADMIN" ||
      role === "MANAGER" ||
      role === "HOUSEKEEPING" ? (
        <div className="floor-plan-operational-list">
          <strong>Maintenance</strong>
          <span>
            {maintenanceReports.filter(
              (report) => report.status !== "RESOLVED",
            ).length}{" "}open report(s)
          </span>
          {maintenanceReports
            .filter((report) => report.status !== "RESOLVED")
            .slice(0, 8)
            .map((report) => (
              <span key={report.id}>
                Room {report.room.roomNumber}: {report.priority} · {report.category}
              </span>
            ))}
        </div>
      ) : null}

      {isLoading ? (
        <p role="status">Loading floor plan…</p>
      ) : (
        <div className="floor-plan-layout">
          <div className="floor-plan-wing" aria-label={`Left rooms, floor ${floor}`}>
            {leftRooms.map((room) => (
              <RoomButton
                key={room.id}
                room={room}
                selected={selectedRoom?.id === room.id}
                onSelect={setSelectedRoom}
                assignmentEligible={
                  !assignmentDetailLoaded || eligibleRoomIds.has(room.id)
                }
              />
            ))}
          </div>
          <div className="floor-plan-corridor" aria-label="Central corridor">
            <span>Corridor</span>
            <div className="floor-plan-core" aria-label="Lift and stairs">
              <b>Lift</b>
              <i />
              <b>Stairs</b>
            </div>
          </div>
          <div className="floor-plan-wing" aria-label={`Right rooms, floor ${floor}`}>
            {rightRooms.map((room) => (
              <RoomButton
                key={room.id}
                room={room}
                selected={selectedRoom?.id === room.id}
                onSelect={setSelectedRoom}
                assignmentEligible={
                  !assignmentDetailLoaded || eligibleRoomIds.has(room.id)
                }
              />
            ))}
          </div>
        </div>
      )}

      {selectedRoom ? (
        <aside className="floor-plan-details" aria-live="polite">
          <p className="staff-eyebrow">Selected room</p>
          <h3>Room {selectedRoom.roomNumber}</h3>
          <dl>
            <div>
              <dt>Floor</dt>
              <dd>{selectedRoom.floor}</dd>
            </div>
            <div>
              <dt>Room type</dt>
              <dd>{selectedRoom.roomType?.name ?? "UNASSIGNED"}</dd>
            </div>
            <div>
              <dt>Operational</dt>
              <dd>{selectedRoom.operationalStatus}</dd>
            </div>
            <div>
              <dt>Housekeeping</dt>
              <dd>{selectedRoom.housekeepingStatus}</dd>
            </div>
            <div>
              <dt>Maintenance</dt>
              <dd>{selectedRoom.maintenanceStatus}</dd>
            </div>
            <div>
              <dt>Active</dt>
              <dd>{selectedRoom.isActive ? "Yes" : "No"}</dd>
            </div>
          </dl>
          {role === "FRONT_DESK" &&
          reservationDetail &&
          eligibleRoomIds.has(selectedRoom.id) ? (
            <button
              className="staff-primary-button"
              type="button"
              onClick={() => void assignSelectedRoom(selectedRoom)}
            >
              Assign selected room
            </button>
          ) : role === "FRONT_DESK" && reservationDetail ? (
            <p className="staff-form-error">
              This room is not eligible for the loaded reservation.
            </p>
          ) : null}
        </aside>
      ) : (
        <p className="floor-plan-selection-help">
          Select a room to view its actual operational information.
        </p>
      )}
    </section>
  );
}

function RoomButton({
  room,
  selected,
  onSelect,
  assignmentEligible,
}: {
  room: PlanRoom;
  selected: boolean;
  onSelect: (room: PlanRoom) => void;
  assignmentEligible: boolean;
}) {
  const typeClass = room.roomType
    ? ROOM_TYPE_COLORS[room.roomType.slug] ?? "unassigned"
    : "unassigned";
  const statusClass =
    room.maintenanceStatus !== "NONE"
      ? "maintenance"
      : room.operationalStatus === "READY" &&
          room.housekeepingStatus === "INSPECTED"
        ? "ready"
        : "blocked";

  return (
    <button
      type="button"
      className={`floor-plan-room floor-plan-room-${typeClass} floor-plan-room-${statusClass} ${selected ? "is-selected" : ""}`}
      aria-label={`Room ${room.roomNumber}, ${room.roomType?.name ?? "UNASSIGNED"}, ${room.operationalStatus}`}
      onClick={() => onSelect(room)}
      disabled={!assignmentEligible}
    >
      <strong>{room.roomNumber}</strong>
      <span>{room.roomType?.name ?? "UNASSIGNED"}</span>
      <small>{room.operationalStatus}</small>
    </button>
  );
}
