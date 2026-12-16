export type RoomMappingRule =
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

export interface RoomMapping {
  roomNumber: string;
  roomTypeSlug: string;
}

export class RoomMappingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RoomMappingValidationError";
  }
}

const targets: Record<string, number> = {
  superior: 20,
  deluxe: 18,
  executive: 12,
  "junior-suite": 10,
};

function getPlannedNumbers(floor: number) {
  return Array.from(
    { length: 12 },
    (_, index) => `${floor}${String(index + 1).padStart(2, "0")}`,
  );
}

export function expandRoomMappingRules(
  rules: readonly RoomMappingRule[],
): RoomMapping[] {
  if (!rules.length || rules.length > 60) {
    throw new RoomMappingValidationError(
      "Add between 1 and 60 floor or room-range rules.",
    );
  }

  const mappedRooms = new Map<string, string>();
  for (const rule of rules) {
    if (!Object.hasOwn(targets, rule.roomTypeSlug)) {
      throw new RoomMappingValidationError("A selected room type is invalid.");
    }

    let roomNumbers: string[];
    if (rule.kind === "floor") {
      if (!Number.isInteger(rule.floor) || rule.floor < 1 || rule.floor > 5) {
        throw new RoomMappingValidationError("Choose a floor from 1 to 5.");
      }
      roomNumbers = getPlannedNumbers(rule.floor);
    } else {
      const startFloor = Number(rule.startRoomNumber[0]);
      const endFloor = Number(rule.endRoomNumber[0]);
      if (
        !/^[1-5]\d{2}$/.test(rule.startRoomNumber) ||
        !/^[1-5]\d{2}$/.test(rule.endRoomNumber) ||
        startFloor !== endFloor
      ) {
        throw new RoomMappingValidationError(
          "Room ranges must use planned room numbers on one floor.",
        );
      }
      const plannedFloor = getPlannedNumbers(startFloor);
      const startIndex = plannedFloor.indexOf(rule.startRoomNumber);
      const endIndex = plannedFloor.indexOf(rule.endRoomNumber);
      if (startIndex < 0 || endIndex < startIndex) {
        throw new RoomMappingValidationError(
          "Choose an ascending range within 01–12 on the same floor.",
        );
      }
      roomNumbers = plannedFloor.slice(startIndex, endIndex + 1);
    }

    for (const roomNumber of roomNumbers) {
      if (mappedRooms.has(roomNumber)) {
        throw new RoomMappingValidationError(
          `Room ${roomNumber} is covered by more than one rule.`,
        );
      }
      mappedRooms.set(roomNumber, rule.roomTypeSlug);
    }
  }

  if (mappedRooms.size !== 60) {
    throw new RoomMappingValidationError(
      `Rules must cover all 60 rooms exactly once. ${60 - mappedRooms.size} room(s) are not assigned.`,
    );
  }

  const counts = new Map<string, number>();
  for (const roomTypeSlug of mappedRooms.values()) {
    counts.set(roomTypeSlug, (counts.get(roomTypeSlug) ?? 0) + 1);
  }
  for (const [roomTypeSlug, targetCount] of Object.entries(targets)) {
    if ((counts.get(roomTypeSlug) ?? 0) !== targetCount) {
      throw new RoomMappingValidationError(
        `Rules must assign exactly ${targetCount} rooms to ${roomTypeSlug}.`,
      );
    }
  }

  return [...mappedRooms.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([roomNumber, roomTypeSlug]) => ({ roomNumber, roomTypeSlug }));
}
