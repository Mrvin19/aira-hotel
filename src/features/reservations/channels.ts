export const RESERVATION_CHANNELS = [
  "WALK_IN",
  "PHONE",
  "WEBSITE",
] as const;

export type ReservationChannel = (typeof RESERVATION_CHANNELS)[number];
