export const STAFF_ROLES = [
  "ADMIN",
  "MANAGER",
  "FRONT_DESK",
  "HOUSEKEEPING",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];
