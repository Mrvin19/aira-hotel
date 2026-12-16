export const HOTEL_TIME_ZONE = "Asia/Jakarta";
export const RESERVATION_HOLD_MINUTES = 30;
export const MAX_RESERVATION_ROOMS = 60;
export const MAX_STAY_NIGHTS = 90;

export interface PricedRoomInput {
  nightlyRate: number;
  nights: number;
}

export interface RoomPriceSnapshot {
  nightlyRate: number;
  nights: number;
  subtotal: number;
}

export function getHotelDateTime(now: Date): {
  date: string;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HOTEL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

export function getStayDates(checkIn: string, checkOut: string): string[] {
  if (!isDateOnly(checkIn) || !isDateOnly(checkOut) || checkOut <= checkIn) {
    throw new Error("Check-out must be after check-in.");
  }

  const dates: string[] = [];
  const cursor = new Date(`${checkIn}T00:00:00.000Z`);
  const end = new Date(`${checkOut}T00:00:00.000Z`);

  while (cursor < end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

export function getNightCount(checkIn: string, checkOut: string): number {
  return getStayDates(checkIn, checkOut).length;
}

export function toDatabaseDate(value: string): Date {
  if (!isDateOnly(value)) {
    throw new Error("A valid date is required.");
  }

  return new Date(`${value}T00:00:00.000Z`);
}

export function fromDatabaseDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function priceRoom(
  input: PricedRoomInput,
): RoomPriceSnapshot {
  if (
    !Number.isSafeInteger(input.nightlyRate) ||
    input.nightlyRate < 0 ||
    !Number.isSafeInteger(input.nights) ||
    input.nights < 1
  ) {
    throw new Error("Room pricing details are invalid.");
  }

  const subtotal = input.nightlyRate * input.nights;
  if (!Number.isSafeInteger(subtotal)) {
    throw new Error("The reservation total exceeds supported currency precision.");
  }

  return { ...input, subtotal };
}

export function sumRoomSubtotals(subtotals: readonly number[]): number {
  const total = subtotals.reduce((sum, subtotal) => sum + subtotal, 0);
  if (!subtotals.length || !Number.isSafeInteger(total) || total < 0) {
    throw new Error("The reservation total is invalid.");
  }

  return total;
}

export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return date.toISOString().slice(0, 10) === value;
}
