// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { FloorPlan } from "./floor-plan";

const rooms = Array.from({ length: 60 }, (_, index) => {
  const floor = Math.floor(index / 12) + 1;
  const roomNumber = `${floor}${String((index % 12) + 1).padStart(2, "0")}`;
  let slug = "superior";
  let name = "Superior";
  if (
    (floor === 1 && Number(roomNumber.slice(1)) >= 109) ||
    (floor === 2 && Number(roomNumber.slice(1)) >= 207) ||
    (floor === 3 && Number(roomNumber.slice(1)) >= 305 && Number(roomNumber.slice(1)) <= 308) ||
    (floor === 4 && Number(roomNumber.slice(1)) >= 403 && Number(roomNumber.slice(1)) <= 406) ||
    (floor === 5 && Number(roomNumber.slice(1)) >= 501 && Number(roomNumber.slice(1)) <= 503)
  ) {
    slug = "deluxe";
    name = "Deluxe";
  }
  if (
    roomNumber === "112" ||
    roomNumber === "211" ||
    roomNumber === "212" ||
    (floor === 3 && Number(roomNumber.slice(1)) >= 309 && Number(roomNumber.slice(1)) <= 310) ||
    (floor === 4 && Number(roomNumber.slice(1)) >= 407 && Number(roomNumber.slice(1)) <= 409) ||
    (floor === 5 && Number(roomNumber.slice(1)) >= 504 && Number(roomNumber.slice(1)) <= 507)
  ) {
    slug = "executive";
    name = "Executive";
  }
  if (
    (floor === 3 && Number(roomNumber.slice(1)) >= 311) ||
    (floor === 4 && Number(roomNumber.slice(1)) >= 410) ||
    floor === 5 && Number(roomNumber.slice(1)) >= 508
  ) {
    slug = "junior-suite";
    name = "Junior Suite";
  }
  return {
    id: `room-${roomNumber}`,
    roomNumber,
    floor,
    isActive: true,
    operationalStatus: "BLOCKED",
    housekeepingStatus: "DIRTY",
    maintenanceStatus: "NONE",
    roomType: { slug, name },
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Official simulated floor plan", () => {
  it("loads five floors and shows actual room details for a clicked room", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input) => {
      expect(String(input)).toBe("/api/staff/rooms");
      return Response.json({ rooms });
    }));

    render(createElement(FloorPlan));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Floor 5" })).toBeTruthy();
    });
    await screen.findByRole("button", {
      name: "Room 101, Superior, BLOCKED",
    });
    expect(screen.getAllByRole("button", { name: /^Room / })).toHaveLength(12);
    expect(screen.getAllByRole("button", { name: /Room 101/ }).length).toBe(1);

    fireEvent.click(screen.getByRole("button", {
      name: "Room 101, Superior, BLOCKED",
    }));

    expect(screen.getByText("Room 101", { selector: "h3" })).toBeTruthy();
    expect(screen.getByText("Superior", { selector: "dd" })).toBeTruthy();
    expect(screen.getByText("BLOCKED", { selector: "dd" })).toBeTruthy();
    expect(screen.getByText("DIRTY", { selector: "dd" })).toBeTruthy();
  });

  it("switches to all supported floors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ rooms })));
    render(createElement(FloorPlan));
    await screen.findByRole("button", { name: "Room 101, Superior, BLOCKED" });

    for (const floor of [2, 3, 4, 5, 1]) {
      const tab = screen.getByRole("button", { name: `Floor ${floor}` });
      fireEvent.click(tab);
      expect(tab.getAttribute("aria-pressed")).toBe("true");
    }
  });

  it("limits Front Desk assignment to eligible rooms and uses the existing assignment API", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/staff/rooms") {
        return Response.json({ rooms });
      }
      if (url === "/api/staff/reservations/AIRA1234567890") {
        return Response.json({
          reservation: {
            reference: "AIRA1234567890",
            status: "CONFIRMED",
            channel: "WALK_IN",
            payment: { status: "PAID" },
            rooms: [
              {
                reservationRoomId: "reservation-room-1",
                roomTypeId: "type-superior",
                roomTypeName: "Superior",
                assignedRoomId: null,
                candidates: [
                  { id: "room-101", roomNumber: "101", floor: 1 },
                  { id: "room-102", roomNumber: "102", floor: 1 },
                ],
              },
            ],
          },
        });
      }
      if (url === "/api/staff/reservations/AIRA1234567890/assignment") {
        return Response.json({ message: "Room assigned." });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn(() => true));

    render(createElement(FloorPlan, { role: "FRONT_DESK" }));
    await screen.findByRole("button", {
      name: "Room 101, Superior, BLOCKED",
    });

    fireEvent.change(screen.getByLabelText("Reservation reference"), {
      target: { value: "AIRA1234567890" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Load eligible rooms" }));
    await screen.findByText(/AIRA1234567890.*CONFIRMED.*PAID/);

    const room101 = screen.getByRole("button", {
      name: "Room 101, Superior, BLOCKED",
    });
    const room102 = screen.getByRole("button", {
      name: "Room 102, Superior, BLOCKED",
    });
    const room103 = screen.getByRole("button", {
      name: "Room 103, Superior, BLOCKED",
    });
    expect(room101.hasAttribute("disabled")).toBe(false);
    expect(room102.hasAttribute("disabled")).toBe(false);
    expect(room103.hasAttribute("disabled")).toBe(true);

    fireEvent.click(room101);
    fireEvent.click(screen.getByRole("button", { name: "Assign selected room" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/staff/reservations/AIRA1234567890/assignment",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            reservationRoomId: "reservation-room-1",
            roomId: "room-101",
          }),
        }),
      );
    });
  });

  it("shows actual housekeeping and maintenance indicators for operational roles", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input) => {
      const url = String(input);
      if (url === "/api/staff/rooms") {
        return Response.json({ rooms });
      }
      if (url === "/api/staff/housekeeping/tasks") {
        return Response.json({
          tasks: [
            {
              id: "task-101",
              status: "DIRTY",
              priority: "HIGH",
              room: { roomNumber: "101" },
            },
          ],
        });
      }
      if (url === "/api/staff/maintenance/reports") {
        return Response.json({
          reports: [
            {
              id: "report-101",
              status: "REPORTED",
              priority: "HIGH",
              category: "AC",
              room: { roomNumber: "101" },
            },
          ],
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    }));

    render(createElement(FloorPlan, { role: "HOUSEKEEPING" }));

    expect(await screen.findByText("Room 101: DIRTY")).toBeTruthy();
    expect(await screen.findByText("Room 101: HIGH · AC")).toBeTruthy();
  });
});
