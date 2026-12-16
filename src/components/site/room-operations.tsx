"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";

interface RoomItem {
  id: string;
  roomNumber: string;
  floor: number;
  isActive: boolean;
  operationalStatus: string;
  housekeepingStatus: string;
  maintenanceStatus: string;
  roomType: null | { slug: string; name: string };
}

type MappingRuleDraft =
  | {
      kind: "floor";
      floor: number;
      roomTypeSlug: string;
    }
  | {
      kind: "range";
      startRoomNumber: string;
      endRoomNumber: string;
      roomTypeSlug: string;
    };

type RoomMappingResult = {
  preview: Array<{
    roomNumber: string;
    currentRoomType: string | null;
    currentRoomTypeName: string;
    nextRoomType: string | null;
    nextRoomTypeName: string;
  }>;
  distribution: Array<{
    roomTypeSlug: string;
    count: number;
    target: number;
  }>;
};

export type StoredRoomMappingPreview = {
  result: RoomMappingResult;
  rulesSignature: string;
};

const ROOM_TYPE_TARGETS = {
  superior: 20,
  deluxe: 18,
  executive: 12,
  "junior-suite": 10,
} as const;

const ROOM_TYPE_LABELS: Record<keyof typeof ROOM_TYPE_TARGETS, string> = {
  superior: "Superior",
  deluxe: "Deluxe",
  executive: "Executive",
  "junior-suite": "Junior Suite",
};

const APPROVED_ALLOCATION_V1: MappingRuleDraft[] = [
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidRoomMappingResult(
  value: unknown,
): value is RoomMappingResult {
  if (
    !isRecord(value) ||
    !Array.isArray(value.preview) ||
    !Array.isArray(value.distribution)
  ) {
    return false;
  }

  const preview = value.preview;
  const distribution = value.distribution;
  const expectedRoomNumbers = Array.from({ length: 60 }, (_, index) => {
    const floor = Math.floor(index / 12) + 1;
    const room = (index % 12) + 1;
    return `${floor}${String(room).padStart(2, "0")}`;
  });
  const previewRoomNumbers = new Set(
    preview.map((item) => (isRecord(item) ? item.roomNumber : undefined)),
  );
  if (
    preview.length !== 60 ||
    previewRoomNumbers.size !== 60 ||
    expectedRoomNumbers.some(
      (roomNumber) => !previewRoomNumbers.has(roomNumber),
    ) ||
    preview.some(
      (item) =>
        !isRecord(item) ||
        typeof item.roomNumber !== "string" ||
        (typeof item.currentRoomType !== "string" &&
          item.currentRoomType !== null) ||
        typeof item.currentRoomTypeName !== "string" ||
        typeof item.nextRoomType !== "string" ||
        typeof item.nextRoomTypeName !== "string",
    )
  ) {
    return false;
  }

  if (distribution.length !== Object.keys(ROOM_TYPE_TARGETS).length) {
    return false;
  }
  const distributionByType = new Map(
    distribution
      .filter(isRecord)
      .map((item) => [item.roomTypeSlug, item]),
  );
  const actualCounts = new Map<string, number>();
  for (const item of preview) {
    if (!isRecord(item) || typeof item.nextRoomType !== "string") {
      return false;
    }
    actualCounts.set(
      item.nextRoomType,
      (actualCounts.get(item.nextRoomType) ?? 0) + 1,
    );
  }
  return Object.entries(ROOM_TYPE_TARGETS).every(([slug, target]) => {
    const item = distributionByType.get(slug);
    return (
      isRecord(item) &&
      item.count === target &&
      item.target === target &&
      actualCounts.get(slug) === target
    );
  });
}

export function isCurrentRoomMappingPreview(
  preview: StoredRoomMappingPreview | null,
  rulesSignature: string,
  draftIsReady: boolean,
) {
  return Boolean(
    preview &&
      preview.rulesSignature === rulesSignature &&
      draftIsReady &&
      isValidRoomMappingResult(preview.result),
  );
}

export async function requestRoomMapping(
  rules: MappingRuleDraft[],
  confirm: boolean,
  setPending: (pending: "preview" | "apply" | null) => void,
  fetcher: typeof fetch = fetch,
): Promise<RoomMappingResult> {
  setPending(confirm ? "apply" : "preview");
  try {
    const response = await fetcher("/api/staff/rooms/bulk-map", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rules, confirm }),
      signal: AbortSignal.timeout(30_000),
    });

    let body: {
      message?: string;
      result?: RoomMappingResult;
    };
    try {
      body = (await response.json()) as typeof body;
    } catch {
      throw new Error("Room mapping returned an invalid response.");
    }

    if (!response.ok) {
      throw new Error(body.message ?? "Room mapping could not be processed.");
    }
    if (!isValidRoomMappingResult(body.result)) {
      throw new Error("Room mapping returned an invalid or incomplete preview.");
    }
    return body.result;
  } finally {
    setPending(null);
  }
}

interface RoomMappingDraftEvaluation {
  assignments: Map<string, string>;
  counts: Record<keyof typeof ROOM_TYPE_TARGETS, number> & {
    unassigned: number;
  };
  reasons: string[];
  ready: boolean;
}

export function evaluateRoomMappingDraft(
  rules: readonly MappingRuleDraft[],
  rooms: readonly { roomNumber: string; floor: number }[],
): RoomMappingDraftEvaluation {
  const reasons = new Set<string>();
  const assignments = new Map<string, string>();
  const plannedRoomNumbers = Array.from({ length: 60 }, (_, index) => {
    const floor = Math.floor(index / 12) + 1;
    const room = (index % 12) + 1;
    return `${floor}${String(room).padStart(2, "0")}`;
  });
  const plannedRoomSet = new Set(plannedRoomNumbers);
  const actualRoomNumbers = new Set(rooms.map((room) => room.roomNumber));
  const missingPhysicalRooms = plannedRoomNumbers.filter(
    (roomNumber) => !actualRoomNumbers.has(roomNumber),
  );
  const unexpectedPhysicalRooms = [
    ...new Set(
      rooms
        .map((room) => room.roomNumber)
        .filter((roomNumber) => !plannedRoomSet.has(roomNumber)),
    ),
  ];
  const duplicatePhysicalRoomCount = rooms.length - actualRoomNumbers.size;

  if (rooms.length !== 60) {
    reasons.add(`Room directory contains ${rooms.length} of 60 planned rooms.`);
  }
  if (
    missingPhysicalRooms.length ||
    unexpectedPhysicalRooms.length ||
    duplicatePhysicalRoomCount
  ) {
    reasons.add(
      `Room directory does not match the planned numbers: ${missingPhysicalRooms.length} missing, ${unexpectedPhysicalRooms.length} unexpected, ${duplicatePhysicalRoomCount} duplicate.`,
    );
  }
  const roomsOnWrongFloor = rooms.filter(
    (room) => Number(room.roomNumber[0]) !== room.floor,
  );
  if (roomsOnWrongFloor.length) {
    reasons.add(
      `${roomsOnWrongFloor.length} room(s) have a floor that does not match the room number.`,
    );
  }
  if (!rules.length) {
    reasons.add("Add at least one floor or room-range rule.");
  }
  if (rules.length > 60) {
    reasons.add("A maximum of 60 mapping rules is allowed.");
  }

  const overlappingRooms = new Set<string>();
  for (const [index, rule] of rules.entries()) {
    if (!Object.hasOwn(ROOM_TYPE_TARGETS, rule.roomTypeSlug)) {
      reasons.add(`Rule ${index + 1}: choose a valid room type.`);
      continue;
    }

    let roomNumbers: string[];
    if (rule.kind === "floor") {
      if (!Number.isInteger(rule.floor) || rule.floor < 1 || rule.floor > 5) {
        reasons.add(`Rule ${index + 1}: choose a floor from 1 to 5.`);
        continue;
      }
      roomNumbers = plannedRoomNumbers.slice(
        (rule.floor - 1) * 12,
        rule.floor * 12,
      );
    } else {
      const startFloor = Number(rule.startRoomNumber[0]);
      const endFloor = Number(rule.endRoomNumber[0]);
      if (
        !/^[1-5]\d{2}$/.test(rule.startRoomNumber) ||
        !/^[1-5]\d{2}$/.test(rule.endRoomNumber) ||
        startFloor !== endFloor
      ) {
        reasons.add(
          `Rule ${index + 1}: use planned room numbers on the same floor.`,
        );
        continue;
      }

      const floorRooms = plannedRoomNumbers.slice(
        (startFloor - 1) * 12,
        startFloor * 12,
      );
      const startIndex = floorRooms.indexOf(rule.startRoomNumber);
      const endIndex = floorRooms.indexOf(rule.endRoomNumber);
      if (startIndex < 0 || endIndex < startIndex) {
        reasons.add(
          `Rule ${index + 1}: use an ascending range within rooms 01–12.`,
        );
        continue;
      }
      roomNumbers = floorRooms.slice(startIndex, endIndex + 1);
    }

    for (const roomNumber of roomNumbers) {
      if (assignments.has(roomNumber)) {
        overlappingRooms.add(roomNumber);
        continue;
      }
      assignments.set(roomNumber, rule.roomTypeSlug);
    }
  }

  if (overlappingRooms.size) {
    const examples = [...overlappingRooms].sort().slice(0, 4);
    const remainder = overlappingRooms.size - examples.length;
    reasons.add(
      `Rules overlap on ${overlappingRooms.size} room(s): ${examples.join(", ")}${remainder ? ` and ${remainder} more` : ""}.`,
    );
  }

  if (assignments.size !== 60) {
    reasons.add(`${60 - assignments.size} planned room(s) are not mapped.`);
  }

  const counts: RoomMappingDraftEvaluation["counts"] = {
    superior: 0,
    deluxe: 0,
    executive: 0,
    "junior-suite": 0,
    unassigned: 60 - assignments.size,
  };
  for (const roomTypeSlug of assignments.values()) {
    if (Object.hasOwn(ROOM_TYPE_TARGETS, roomTypeSlug)) {
      counts[roomTypeSlug as keyof typeof ROOM_TYPE_TARGETS] += 1;
    }
  }

  for (const [roomTypeSlug, target] of Object.entries(ROOM_TYPE_TARGETS)) {
    const slug = roomTypeSlug as keyof typeof ROOM_TYPE_TARGETS;
    if (counts[slug] !== target) {
      reasons.add(
        `${ROOM_TYPE_LABELS[slug]}: ${counts[slug]} of ${target} rooms.`,
      );
    }
  }

  const validationReasons = [...reasons];
  const ready = validationReasons.length === 0;
  return {
    assignments,
    counts,
    reasons: validationReasons,
    ready,
  };
}

export function isRoomMappingPending(
  mappingPending: "preview" | "apply" | null,
) {
  return mappingPending !== null;
}

export function RoomOperations({
  canManage,
  canBulkGenerate,
}: {
  canManage: boolean;
  canBulkGenerate: boolean;
}) {
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [message, setMessage] = useState("");
  const [floorFilter, setFloorFilter] = useState("all");
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [mappingRules, setMappingRules] = useState<MappingRuleDraft[]>([]);
  const [mappingPreview, setMappingPreview] =
    useState<StoredRoomMappingPreview | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewDialogRef = useRef<HTMLElement>(null);
  const previewTriggerRef = useRef<HTMLButtonElement>(null);
  const [mappingPending, setMappingPending] = useState<
    "preview" | "apply" | null
  >(null);

  useEffect(() => {
    if (!previewOpen) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previewTrigger = previewTriggerRef.current;
    previewDialogRef.current?.focus();

    return () => {
      if (previouslyFocused && previouslyFocused !== document.body) {
        previouslyFocused.focus();
      } else {
        previewTrigger?.focus();
      }
    };
  }, [previewOpen]);

  const load = useCallback(async () => {
    const response = await fetch("/api/staff/rooms", {
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await response.json()) as { rooms?: RoomItem[]; message?: string };
    if (!response.ok || !body.rooms) throw new Error(body.message ?? "Rooms could not be loaded.");
    setRooms(body.rooms);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) =>
        setErrorMessage(error instanceof Error ? error.message : "Rooms could not be loaded."),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function bulkGenerate() {
    if (!window.confirm("Generate the 60 planned room numbers? Existing rooms will be preserved.")) {
      return;
    }
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch("/api/staff/rooms/bulk-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const body = (await response.json()) as {
        message?: string;
        result?: { createdCount: number; plannedCount: number };
      };
      if (!response.ok) {
        throw new Error(body.message ?? "Room directory could not be generated.");
      }
      setMessage(
        `Bulk generation completed: ${body.result?.createdCount ?? 0} new rooms.`,
      );
      await load();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Room directory could not be generated.",
      );
    }
  }

  async function saveRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const roomTypeSlug = String(form.get("roomTypeSlug") ?? "");
    try {
      const response = await fetch("/api/staff/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomNumber: String(form.get("roomNumber")),
          floor: Number(form.get("floor")),
          roomTypeSlug: roomTypeSlug || null,
          isActive: form.get("isActive") === "on",
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Room could not be saved.");
      setMessage("Room directory updated.");
      await load();
      event.currentTarget.reset();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Room could not be saved.");
    }
  }

  const mappingDraft = evaluateRoomMappingDraft(mappingRules, rooms);
  const { assignments, counts: mappingCounts, ready: mappingReady } = mappingDraft;
  const mappingRulesSignature = JSON.stringify(mappingRules);
  const mappingPreviewIsCurrent = isCurrentRoomMappingPreview(
    mappingPreview,
    mappingRulesSignature,
    mappingReady,
  );
  const previewItems = mappingPreview?.result.preview ?? [];
  const changedRoomCount = previewItems.filter(
    (item) => item.currentRoomTypeName !== item.nextRoomTypeName,
  ).length;
  const previewDisabled = isRoomMappingPending(mappingPending);

  function updateMappingRule(index: number, patch: Partial<MappingRuleDraft>) {
    setMappingRules((current) =>
      current.map((rule, ruleIndex) =>
        ruleIndex === index ? { ...rule, ...patch } as MappingRuleDraft : rule,
      ),
    );
  }

  function addMappingRule(kind: MappingRuleDraft["kind"]) {
    setMappingRules((current) => [
      ...current,
      kind === "floor"
        ? { kind, floor: 1, roomTypeSlug: "" }
        : {
            kind,
            startRoomNumber: "101",
            endRoomNumber: "101",
            roomTypeSlug: "",
          },
    ]);
  }

  function removeMappingRule(index: number) {
    setMappingRules((current) =>
      current.filter((_, ruleIndex) => ruleIndex !== index),
    );
  }

  function loadApprovedAllocationV1() {
    setMappingPreview(null);
    setPreviewOpen(false);
    setMappingRules(APPROVED_ALLOCATION_V1.map((rule) => ({ ...rule })));
    setErrorMessage("");
    setMessage("Approved Room Allocation V1.0 loaded as a draft. Preview and apply it only after review.");
  }

  async function bulkMap(confirm: boolean) {
    setErrorMessage("");
    setMessage("");
    if (rooms.length !== 60) {
      setErrorMessage(
        "Generate all 60 planned rooms before applying an operator-approved mapping.",
      );
      return;
    }
    if (!mappingReady) {
      setErrorMessage(mappingDraft.reasons.join(" "));
      return;
    }
    if (
      confirm &&
      (!mappingPreview || !mappingPreviewIsCurrent)
    ) {
      setErrorMessage(
        "This preview is missing or outdated. Generate a new preview before confirming.",
      );
      return;
    }
    if (
      confirm &&
      !window.confirm(
        "Apply this 60-room mapping? Existing active assignments will block conflicting changes.",
      )
    ) {
      return;
    }
    if (!confirm) {
      setMappingPreview(null);
      setPreviewOpen(false);
    }
    try {
      const result = await requestRoomMapping(
        mappingRules,
        confirm,
        setMappingPending,
      );
      if (confirm) {
        setMappingPreview(null);
        setPreviewOpen(false);
        setMessage("Approved room mapping applied.");
        try {
          await load();
        } catch {
          setErrorMessage("Mapping was applied, but the room directory could not be refreshed.");
        }
      } else {
        setMappingPreview({
          result,
          rulesSignature: mappingRulesSignature,
        });
        setPreviewOpen(true);
        setMessage("Preview ready. Review all 60 rooms before confirming.");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.name === "TimeoutError"
          ? "Room mapping request timed out. Please try again."
          : error instanceof Error
          ? error.message
          : "Room mapping could not be processed.",
      );
    }
  }

  const filteredRooms = rooms.filter((room) => {
    if (floorFilter !== "all" && String(room.floor) !== floorFilter) {
      return false;
    }
    if (unassignedOnly && room.roomType !== null) {
      return false;
    }
    return true;
  });

  return (
    <div className="reservation-operations">
      {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      {canManage ? (
        <section>
          <h2>Room directory</h2>
          <p>No room type mapping is assumed. Assign only after operator approval.</p>
          <div className="room-directory-actions">
            {canBulkGenerate ? (
              <button
                className="staff-secondary-button"
                onClick={() => void bulkGenerate()}
                type="button"
              >
                Generate 60 planned room numbers
              </button>
            ) : null}
            {canManage ? (
              <button
                className="staff-primary-button"
                type="button"
                onClick={() => {
                  document
                    .getElementById("bulk-room-mapping")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                Bulk Room Mapping
              </button>
            ) : null}
          </div>
          <form className="staff-form" onSubmit={(event) => void saveRoom(event)}>
            <label>Room number<input name="roomNumber" pattern="[0-9]{3}" required /></label>
            <label>Floor<select name="floor" required>{[1,2,3,4,5].map((floor) => <option key={floor} value={floor}>{floor}</option>)}</select></label>
            <label>Room type<select name="roomTypeSlug"><option value="">UNASSIGNED</option><option value="superior">Superior</option><option value="deluxe">Deluxe</option><option value="executive">Executive</option><option value="junior-suite">Junior Suite</option></select></label>
            <label className="staff-form-checkbox"><input name="isActive" type="checkbox" defaultChecked /> Active</label>
            <button className="staff-primary-button" type="submit">Save room</button>
          </form>
        </section>
      ) : null}
      {canManage ? (
        <section id="bulk-room-mapping">
          <h2>Bulk room type mapping</h2>
          <p>
            Define room groups by floor or number range instead of mapping each
            room individually. The server validates complete coverage, overlaps,
            and the approved distribution.
          </p>
          <div className="room-mapping-summary">
            <span>Superior: {mappingCounts.superior} / 20</span>
            <span>Deluxe: {mappingCounts.deluxe} / 18</span>
            <span>Executive: {mappingCounts.executive} / 12</span>
            <span>Junior Suite: {mappingCounts["junior-suite"]} / 10</span>
            <span>Uncovered: {mappingCounts.unassigned}</span>
          </div>
          <div className="room-mapping-actions">
            <button
              className="staff-primary-button"
              type="button"
              onClick={loadApprovedAllocationV1}
              disabled={mappingPending !== null}
            >
              Load Approved Allocation V1.0
            </button>
            <button
              className="staff-secondary-button"
              type="button"
              onClick={() => addMappingRule("floor")}
              disabled={mappingPending !== null}
            >
              Add floor
            </button>
            <button
              className="staff-secondary-button"
              type="button"
              onClick={() => addMappingRule("range")}
              disabled={mappingPending !== null}
            >
              Add room range
            </button>
          </div>
          {mappingRules.length ? (
            <div className="room-mapping-rules">
              {mappingRules.map((rule, index) => (
                <fieldset className="room-mapping-rule" key={index}>
                  <legend>
                    {rule.kind === "floor"
                      ? `Floor rule ${index + 1}`
                      : `Room range ${index + 1}`}
                  </legend>
                  {rule.kind === "floor" ? (
                    <label>
                      Floor
                      <select
                        value={rule.floor}
                        disabled={mappingPending !== null}
                        onChange={(event) =>
                          updateMappingRule(index, {
                            floor: Number(event.target.value),
                          })
                        }
                      >
                        {[1, 2, 3, 4, 5].map((floor) => (
                          <option key={floor} value={floor}>
                            Floor {floor}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <label>
                        From room
                        <input
                          inputMode="numeric"
                          pattern="[1-5][0-9]{2}"
                          value={rule.startRoomNumber}
                          disabled={mappingPending !== null}
                          onChange={(event) =>
                            updateMappingRule(index, {
                              startRoomNumber: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        To room
                        <input
                          inputMode="numeric"
                          pattern="[1-5][0-9]{2}"
                          value={rule.endRoomNumber}
                          disabled={mappingPending !== null}
                          onChange={(event) =>
                            updateMappingRule(index, {
                              endRoomNumber: event.target.value,
                            })
                          }
                        />
                      </label>
                    </>
                  )}
                  <label>
                    Room type
                    <select
                      value={rule.roomTypeSlug}
                      disabled={mappingPending !== null}
                      onChange={(event) =>
                        updateMappingRule(index, {
                          roomTypeSlug: event.target.value,
                        })
                      }
                    >
                      <option value="">Choose room type</option>
                      <option value="superior">Superior</option>
                      <option value="deluxe">Deluxe</option>
                      <option value="executive">Executive</option>
                      <option value="junior-suite">Junior Suite</option>
                    </select>
                  </label>
                  <button
                    className="staff-secondary-button"
                    type="button"
                    onClick={() => removeMappingRule(index)}
                    disabled={mappingPending !== null}
                  >
                    Remove
                  </button>
                </fieldset>
              ))}
            </div>
          ) : (
            <p>Add floor or number-range rules to prepare a mapping.</p>
          )}
          <div className="room-mapping-filters">
            <label>
              Floor
              <select
                value={floorFilter}
                onChange={(event) => setFloorFilter(event.target.value)}
              >
                <option value="all">All floors</option>
                {[1, 2, 3, 4, 5].map((floor) => (
                  <option key={floor} value={floor}>
                    Floor {floor}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={unassignedOnly}
                onChange={(event) => setUnassignedOnly(event.target.checked)}
              />
              UNASSIGNED only
            </label>
          </div>
          {rooms.length ? (
            <div className="reservation-table-wrap">
              <table className="reservation-table">
                <thead>
                  <tr>
                    <th>Room</th>
                    <th>Floor</th>
                    <th>Current type</th>
                    <th>Draft mapping</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRooms.map((room) => (
                    <tr key={room.id}>
                      <td>{room.roomNumber}</td>
                      <td>{room.floor}</td>
                      <td>{room.roomType?.name ?? "UNASSIGNED"}</td>
                      <td>
                        {assignments.get(room.roomNumber) ?? "Uncovered"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No physical rooms are configured yet.</p>
          )}
          <div
            id="room-mapping-validation"
            className="room-mapping-validation"
            role="status"
            aria-live="polite"
          >
            {mappingDraft.reasons.length ? (
              <ul>
                {mappingDraft.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p>Draft is valid and ready to preview.</p>
            )}
            {mappingPending ? (
              <p>
                {mappingPending === "preview"
                  ? "Generating preview…"
                  : "Applying mapping…"}
              </p>
            ) : null}
          </div>
          <div className="room-mapping-actions">
            <button
              ref={previewTriggerRef}
              className="staff-secondary-button"
              type="button"
              onClick={() => void bulkMap(false)}
              disabled={previewDisabled}
              aria-busy={mappingPending === "preview"}
              aria-describedby="room-mapping-validation"
            >
              {mappingPending === "preview"
                ? "Generating preview…"
                : "Preview mapping"}
            </button>
            <button
              className="staff-primary-button"
              type="button"
              onClick={() =>
                void bulkMap(mappingReady && mappingPreviewIsCurrent)
              }
              disabled={mappingPending !== null}
              aria-busy={mappingPending === "apply"}
              aria-describedby="room-mapping-validation"
            >
              {mappingPending === "apply" ? "Applying mapping…" : "Apply mapping"}
            </button>
          </div>
            {mappingPreview && !mappingPreviewIsCurrent ? (
              <p className="staff-form-error" role="status">
                This preview is outdated. Review the draft and generate a new preview before confirming.
              </p>
            ) : null}
            {previewOpen && mappingPreview && typeof document !== "undefined"
              ? createPortal(
                  <div className="room-mapping-preview-backdrop">
                    <section
                      ref={previewDialogRef}
                      className="room-mapping-preview"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="room-mapping-preview-title"
                      aria-describedby="room-mapping-preview-status"
                      tabIndex={-1}
                      onKeyDown={(event) => {
                        if (event.key === "Escape" && mappingPending === null) {
                          setPreviewOpen(false);
                          return;
                        }
                        if (event.key === "Tab") {
                          const focusableElements = Array.from(
                            event.currentTarget.querySelectorAll<HTMLElement>(
                              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                            ),
                          );
                          const firstElement = focusableElements[0];
                          const lastElement =
                            focusableElements[focusableElements.length - 1];
                          if (!firstElement || !lastElement) {
                            event.preventDefault();
                          } else if (
                            event.shiftKey &&
                            (document.activeElement === firstElement ||
                              document.activeElement === event.currentTarget)
                          ) {
                            event.preventDefault();
                            lastElement.focus();
                          } else if (
                            !event.shiftKey &&
                            (document.activeElement === lastElement ||
                              document.activeElement === event.currentTarget)
                          ) {
                            event.preventDefault();
                            firstElement.focus();
                          }
                        }
                      }}
                    >
                      <header className="room-mapping-preview-header">
                        <div>
                          <p className="staff-eyebrow">Admin · Room mapping</p>
                          <h2 id="room-mapping-preview-title">
                            Preview mapping · {previewItems.length} rooms
                          </h2>
                        </div>
                      </header>
                      <p id="room-mapping-preview-status" role="status">
                        {mappingPreviewIsCurrent
                          ? `Preview is valid: ${changedRoomCount} of 60 rooms will change. This preview is read-only and has not saved any mapping.`
                          : "This preview is outdated or invalid. Generate a new preview before confirming."}
                      </p>
                      <div
                        className="room-mapping-summary"
                        aria-label="Room type distribution"
                      >
                        {mappingPreview.result.distribution.map((item) => (
                          <span key={item.roomTypeSlug}>
                            {ROOM_TYPE_LABELS[item.roomTypeSlug as keyof typeof ROOM_TYPE_LABELS]}: {item.count} / {item.target}
                          </span>
                        ))}
                      </div>
                      <div className="reservation-table-wrap room-mapping-preview-table">
                        <table className="reservation-table">
                          <thead>
                            <tr>
                              <th>Room</th>
                              <th>Current type</th>
                              <th>Proposed type</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewItems.map((item) => (
                              <tr key={item.roomNumber}>
                                <td>{item.roomNumber}</td>
                                <td>{item.currentRoomTypeName}</td>
                                <td>{item.nextRoomTypeName}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <footer className="room-mapping-preview-actions">
                        <button
                          className="staff-secondary-button"
                          type="button"
                          disabled={mappingPending !== null}
                          onClick={() => setPreviewOpen(false)}
                        >
                          Back to edit draft
                        </button>
                        <button
                          className="staff-primary-button"
                          type="button"
                          onClick={() => void bulkMap(true)}
                          disabled={
                            mappingPending !== null || !mappingPreviewIsCurrent
                          }
                          aria-busy={mappingPending === "apply"}
                        >
                          {mappingPending === "apply"
                            ? "Applying mapping…"
                            : "Confirm mapping"}
                        </button>
                      </footer>
                    </section>
                  </div>,
                  document.body,
                )
              : null}
        </section>
      ) : null}
      <section>
        <h2>Room status board</h2>
        {rooms.length ? (
          <div className="reservation-table-wrap">
            <table className="reservation-table">
              <thead><tr><th>Room</th><th>Floor</th><th>Type</th><th>Operational</th><th>Housekeeping</th><th>Maintenance</th></tr></thead>
              <tbody>{rooms.map((room) => (
                <tr key={room.id}>
                  <td>{room.roomNumber}</td><td>{room.floor}</td><td>{room.roomType?.name ?? "UNASSIGNED"}</td>
                  <td>{room.operationalStatus}</td><td>{room.housekeepingStatus}</td><td>{room.maintenanceStatus}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p>No physical rooms are configured yet.</p>}
      </section>
    </div>
  );
}
