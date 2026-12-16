// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createElement } from "react";
import { RoomOperations } from "./room-operations";

const rooms = Array.from({ length: 60 }, (_, index) => {
  const floor = Math.floor(index / 12) + 1;
  const room = (index % 12) + 1;
  return {
    id: `room-${floor}${String(room).padStart(2, "0")}`,
    roomNumber: `${floor}${String(room).padStart(2, "0")}`,
    floor,
    isActive: true,
    operationalStatus: "BLOCKED",
    housekeepingStatus: "DIRTY",
    maintenanceStatus: "NONE",
    roomType: null,
  };
});

const previewResult = {
  preview: rooms.map(({ roomNumber }) => {
    const floor = Number(roomNumber[0]);
    const number = Number(roomNumber.slice(1));
    const nextRoomType =
      floor === 1 || (floor === 2 && number <= 8)
        ? "superior"
        : floor === 3 || (floor === 2 && number >= 9) || (floor === 4 && number <= 2)
          ? "deluxe"
          : floor === 4 || (floor === 5 && number <= 2)
            ? "executive"
            : "junior-suite";
    const names: Record<string, string> = {
      superior: "Superior",
      deluxe: "Deluxe",
      executive: "Executive",
      "junior-suite": "Junior Suite",
    };
    return {
      roomNumber,
      currentRoomType: null,
      currentRoomTypeName: "UNASSIGNED",
      nextRoomType,
      nextRoomTypeName: names[nextRoomType],
    };
  }),
  distribution: [
    { roomTypeSlug: "superior", count: 20, target: 20 },
    { roomTypeSlug: "deluxe", count: 18, target: 18 },
    { roomTypeSlug: "executive", count: 12, target: 12 },
    { roomTypeSlug: "junior-suite", count: 10, target: 10 },
  ],
};

const validRules = [
  { kind: "floor", floor: 1, roomTypeSlug: "superior" },
  {
    kind: "range",
    startRoomNumber: "201",
    endRoomNumber: "208",
    roomTypeSlug: "superior",
  },
  {
    kind: "range",
    startRoomNumber: "209",
    endRoomNumber: "212",
    roomTypeSlug: "deluxe",
  },
  { kind: "floor", floor: 3, roomTypeSlug: "deluxe" },
  {
    kind: "range",
    startRoomNumber: "401",
    endRoomNumber: "402",
    roomTypeSlug: "deluxe",
  },
  {
    kind: "range",
    startRoomNumber: "403",
    endRoomNumber: "412",
    roomTypeSlug: "executive",
  },
  {
    kind: "range",
    startRoomNumber: "501",
    endRoomNumber: "502",
    roomTypeSlug: "executive",
  },
  {
    kind: "range",
    startRoomNumber: "503",
    endRoomNumber: "512",
    roomTypeSlug: "junior-suite",
  },
];

const approvedAllocationV1 = [
  { kind: "range", startRoomNumber: "101", endRoomNumber: "108", roomTypeSlug: "superior" },
  { kind: "range", startRoomNumber: "109", endRoomNumber: "111", roomTypeSlug: "deluxe" },
  { kind: "range", startRoomNumber: "112", endRoomNumber: "112", roomTypeSlug: "executive" },
  { kind: "range", startRoomNumber: "201", endRoomNumber: "206", roomTypeSlug: "superior" },
  { kind: "range", startRoomNumber: "207", endRoomNumber: "210", roomTypeSlug: "deluxe" },
  { kind: "range", startRoomNumber: "211", endRoomNumber: "212", roomTypeSlug: "executive" },
  { kind: "range", startRoomNumber: "301", endRoomNumber: "304", roomTypeSlug: "superior" },
  { kind: "range", startRoomNumber: "305", endRoomNumber: "308", roomTypeSlug: "deluxe" },
  { kind: "range", startRoomNumber: "309", endRoomNumber: "310", roomTypeSlug: "executive" },
  { kind: "range", startRoomNumber: "311", endRoomNumber: "312", roomTypeSlug: "junior-suite" },
  { kind: "range", startRoomNumber: "401", endRoomNumber: "402", roomTypeSlug: "superior" },
  { kind: "range", startRoomNumber: "403", endRoomNumber: "406", roomTypeSlug: "deluxe" },
  { kind: "range", startRoomNumber: "407", endRoomNumber: "409", roomTypeSlug: "executive" },
  { kind: "range", startRoomNumber: "410", endRoomNumber: "412", roomTypeSlug: "junior-suite" },
  { kind: "range", startRoomNumber: "501", endRoomNumber: "503", roomTypeSlug: "deluxe" },
  { kind: "range", startRoomNumber: "504", endRoomNumber: "507", roomTypeSlug: "executive" },
  { kind: "range", startRoomNumber: "508", endRoomNumber: "512", roomTypeSlug: "junior-suite" },
];

const fetchMock = vi.fn<typeof fetch>();

function installFetchMock(
  mappingResponse: Response = Response.json({ result: previewResult }),
) {
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
    if (url === "/api/staff/rooms") {
      return Response.json({ rooms });
    }
    if (url === "/api/staff/rooms/bulk-map") {
      return mappingResponse;
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
}

async function addFloorRule(index: number, floor: string, roomType: string) {
  fireEvent.click(screen.getByRole("button", { name: "Add floor" }));
  const group = screen.getByRole("group", { name: `Floor rule ${index}` });
  fireEvent.change(within(group).getByLabelText("Floor"), {
    target: { value: floor },
  });
  fireEvent.change(within(group).getByLabelText("Room type"), {
    target: { value: roomType },
  });
}

async function addRangeRule(
  index: number,
  start: string,
  end: string,
  roomType: string,
) {
  fireEvent.click(screen.getByRole("button", { name: "Add room range" }));
  const group = screen.getByRole("group", { name: `Room range ${index}` });
  fireEvent.change(within(group).getByLabelText("From room"), {
    target: { value: start },
  });
  fireEvent.change(within(group).getByLabelText("To room"), {
    target: { value: end },
  });
  fireEvent.change(within(group).getByLabelText("Room type"), {
    target: { value: roomType },
  });
}

async function addApprovedDistribution() {
  await addFloorRule(1, "1", "superior");
  await addRangeRule(2, "201", "208", "superior");
  await addRangeRule(3, "209", "212", "deluxe");
  await addFloorRule(4, "3", "deluxe");
  await addRangeRule(5, "401", "402", "deluxe");
  await addRangeRule(6, "403", "412", "executive");
  await addRangeRule(7, "501", "502", "executive");
  await addRangeRule(8, "503", "512", "junior-suite");
}

async function renderRoomMapping() {
  installFetchMock();
  render(createElement(RoomOperations, { canManage: true, canBulkGenerate: true }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/staff/rooms",
      expect.objectContaining({ cache: "no-store" }),
    ),
  );
  await screen.findAllByText("UNASSIGNED", { selector: "td" });
}

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("Admin room mapping preview interaction", () => {
  it("exposes Bulk Room Mapping and loads approved allocation V1.0 without mutating", async () => {
    await renderRoomMapping();

    const bulkMappingButton = screen.getByRole("button", { name: "Bulk Room Mapping" });
    expect(bulkMappingButton).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Load Approved Allocation V1.0" }));

    expect(screen.getAllByRole("group", { name: /Room range/ })).toHaveLength(17);
    const previewButton = screen.getByRole("button", { name: "Preview mapping" });
    expect(previewButton.hasAttribute("disabled")).toBe(false);

    fireEvent.click(previewButton);
    await screen.findByRole("dialog", { name: "Preview mapping · 60 rooms" });

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url) === "/api/staff/rooms/bulk-map" &&
        init?.method === "POST",
    );
    expect(postCalls).toHaveLength(1);
    expect(JSON.parse(String(postCalls[0][1]?.body))).toEqual({
      rules: approvedAllocationV1,
      confirm: false,
    });
  }, 15_000);

  it("shows a complete read-only preview after clicking Preview", async () => {
    await renderRoomMapping();
    await addApprovedDistribution();

    const previewButton = screen.getByRole("button", { name: "Preview mapping" });
    const applyButton = screen.getByRole("button", { name: "Apply mapping" });
    expect(previewButton.hasAttribute("disabled")).toBe(false);
    expect(applyButton.hasAttribute("disabled")).toBe(false);
    fireEvent.click(previewButton);

    const dialog = await screen.findByRole("dialog", {
      name: "Preview mapping · 60 rooms",
    });
    expect(applyButton.hasAttribute("disabled")).toBe(false);
    expect(
      within(dialog).getByText(
        "Preview is valid: 60 of 60 rooms will change. This preview is read-only and has not saved any mapping.",
      ),
    ).toBeTruthy();
    expect(within(dialog).getByText("Superior: 20 / 20")).toBeTruthy();
    expect(within(dialog).getByText("Deluxe: 18 / 18")).toBeTruthy();
    expect(within(dialog).getByText("Executive: 12 / 12")).toBeTruthy();
    expect(within(dialog).getByText("Junior Suite: 10 / 10")).toBeTruthy();
    expect(within(dialog).getByText("101")).toBeTruthy();
    expect(within(dialog).getByText("512")).toBeTruthy();
    expect(within(dialog).getAllByRole("row")).toHaveLength(61);
    expect(
      within(dialog)
        .getByRole("button", { name: "Confirm mapping" })
        .hasAttribute("disabled"),
    ).toBe(false);

    const postCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url) === "/api/staff/rooms/bulk-map" &&
        init?.method === "POST",
    );
    expect(postCalls).toHaveLength(1);
    expect(JSON.parse(String(postCalls[0][1]?.body))).toEqual({
      rules: validRules,
      confirm: false,
    });
    expect(
      fetchMock.mock.calls.some(
        ([url, init]) =>
          String(url) === "/api/staff/rooms/bulk-map" &&
          init?.method === "POST" &&
          JSON.parse(String(init.body)).confirm === true,
      ),
    ).toBe(false);
  }, 15_000);

  it("portals the preview outside animated content, traps Tab, and restores focus on close", async () => {
    await renderRoomMapping();
    await addApprovedDistribution();

    const previewButton = screen.getByRole("button", { name: "Preview mapping" });
    fireEvent.click(previewButton);
    const dialog = await screen.findByRole("dialog", {
      name: "Preview mapping · 60 rooms",
    });
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    const firstButton = within(dialog).getByRole("button", {
      name: "Back to edit draft",
    });
    const lastButton = within(dialog).getByRole("button", {
      name: "Confirm mapping",
    });

    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(lastButton);
    fireEvent.keyDown(lastButton, { key: "Tab" });
    expect(document.activeElement).toBe(firstButton);

    fireEvent.click(firstButton);
    await waitFor(() => expect(document.activeElement).toBe(previewButton));
  }, 15_000);

  it("uses Apply mapping to open a read-only preview when no current preview exists", async () => {
    await renderRoomMapping();
    await addApprovedDistribution();

    fireEvent.click(screen.getByRole("button", { name: "Apply mapping" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Preview mapping · 60 rooms",
    });
    expect(within(dialog).getByRole("button", { name: "Confirm mapping" })).toBeTruthy();
    const mappingCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url) === "/api/staff/rooms/bulk-map" &&
        init?.method === "POST",
    );
    expect(mappingCalls).toHaveLength(1);
    expect(JSON.parse(String(mappingCalls[0][1]?.body))).toEqual({
      rules: validRules,
      confirm: false,
    });
  });

  it("keeps Apply clickable for an invalid draft but reports validation without calling the API", async () => {
    await renderRoomMapping();

    const applyButton = screen.getByRole("button", { name: "Apply mapping" });
    expect(applyButton.hasAttribute("disabled")).toBe(false);
    fireEvent.click(applyButton);

    expect((await screen.findByRole("alert")).textContent).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      fetchMock.mock.calls.some(
        ([url]) => String(url) === "/api/staff/rooms/bulk-map",
      ),
    ).toBe(false);
  });

  it("marks the shown preview stale and requires a new preview after editing rules", async () => {
    await renderRoomMapping();
    await addApprovedDistribution();
    fireEvent.click(screen.getByRole("button", { name: "Preview mapping" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Back to edit draft" }),
    );

    const range = screen.getByRole("group", { name: "Room range 2" });
    fireEvent.change(within(range).getByLabelText("From room"), {
      target: { value: "202" },
    });

    expect(
      await screen.findByText(
        "This preview is outdated. Review the draft and generate a new preview before confirming.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Apply mapping" }).hasAttribute("disabled"),
    ).toBe(false);
    expect(
      fetchMock.mock.calls.filter(
        ([url]) => String(url) === "/api/staff/rooms/bulk-map",
      ),
    ).toHaveLength(1);
  }, 15_000);

  it("shows API failures to the Admin and does not render a preview dialog", async () => {
    installFetchMock(
      Response.json({ message: "Only an Admin may map room types." }, { status: 403 }),
    );
    render(createElement(RoomOperations, { canManage: true, canBulkGenerate: true }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/staff/rooms",
        expect.objectContaining({ cache: "no-store" }),
      ),
    );
    await screen.findAllByText("UNASSIGNED", { selector: "td" });
    await addApprovedDistribution();
    const previewButton = screen.getByRole("button", { name: "Preview mapping" });
    fireEvent.click(previewButton);

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Only an Admin may map room types.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(previewButton.hasAttribute("disabled")).toBe(false);
    expect(previewButton.getAttribute("aria-busy")).toBe("false");
  });
});
