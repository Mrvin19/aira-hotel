import { STAFF_ROLES, type StaffRole } from "@/features/staff/roles";

export { STAFF_ROLES, type StaffRole } from "@/features/staff/roles";

export const PERMISSIONS = [
  "dashboard.view",
  "staff.manage",
  "hotel.manage",
  "rooms.manage",
  "reservations.manage",
  "payments.manage",
  "refunds.manage",
  "reports.view",
  "expenses.manage",
  "expenses.view",
  "inventory.manage",
  "settings.manage",
  "audit.view",
  "revenue.view",
  "occupancy.view",
  "room_performance.view",
  "reports.export",
  "housekeeping.view",
  "housekeeping.update",
  "maintenance.report",
  "reports.view",
  "revenue.view",
  "occupancy.view",
  "room_performance.view",
  "reports.export",
  "housekeeping.view",
  "housekeeping.update",
  "maintenance.report",
  "revenue.view",
  "occupancy.view",
  "reservations.view",
  "room_performance.view",
  "reports.export",
  "availability.view",
  "reservations.create",
  "reservations.update",
  "guests.manage",
  "checkin.manage",
  "checkout.manage",
  "offline_payments.record",
  "invoices.manage",
  "housekeeping.view",
  "housekeeping.update",
  "maintenance.report",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const rolePermissions: Record<StaffRole, ReadonlySet<Permission>> = {
  ADMIN: new Set([
    "dashboard.view",
    "staff.manage",
    "hotel.manage",
    "rooms.manage",
    "reservations.manage",
    "payments.manage",
    "refunds.manage",
    "reports.view",
    "expenses.manage",
    "inventory.manage",
    "settings.manage",
    "audit.view",
    "revenue.view",
    "occupancy.view",
    "room_performance.view",
    "reports.export",
    "housekeeping.view",
    "housekeeping.update",
    "maintenance.report",
  ]),
  MANAGER: new Set([
    "dashboard.view",
    "reports.view",
    "revenue.view",
    "occupancy.view",
    "reservations.view",
    "room_performance.view",
    "expenses.view",
    "reports.export",
  ]),
  FRONT_DESK: new Set([
    "dashboard.view",
    "availability.view",
    "reservations.view",
    "reservations.create",
    "reservations.update",
    "guests.manage",
    "checkin.manage",
    "checkout.manage",
    "offline_payments.record",
    "invoices.manage",
  ]),
  HOUSEKEEPING: new Set([
    "dashboard.view",
    "housekeeping.view",
    "housekeeping.update",
    "maintenance.report",
  ]),
};

export interface StaffIdentity {
  userId: string;
  name: string;
  email: string;
  role: StaffRole;
}

export interface StaffNavigationItem {
  label: string;
  href: string;
  permissions: readonly Permission[];
}

export const STAFF_NAVIGATION: readonly StaffNavigationItem[] = [
  { label: "Dashboard", href: "/staff", permissions: ["dashboard.view"] },
  {
    label: "Staff accounts",
    href: "/staff/admin/staff",
    permissions: ["staff.manage"],
  },
  {
    label: "Rooms",
    href: "/staff/modules/rooms",
    permissions: ["rooms.manage"],
  },
  {
    label: "Floor plan",
    href: "/staff/modules/floor-plan",
    permissions: [
      "rooms.manage",
      "occupancy.view",
      "reservations.view",
      "housekeeping.view",
      "maintenance.report",
    ],
  },
  {
    label: "Reservations",
    href: "/staff/modules/reservations",
    permissions: ["reservations.manage", "reservations.view"],
  },
  {
    label: "Check-in / Check-out",
    href: "/staff/modules/check-in-out",
    permissions: ["checkin.manage", "checkout.manage"],
  },
  {
    label: "Payments",
    href: "/staff/modules/payments",
    permissions: ["payments.manage", "offline_payments.record"],
  },
  {
    label: "Reports",
    href: "/staff/modules/reports",
    permissions: ["reports.view"],
  },
  {
    label: "Revenue",
    href: "/staff/modules/revenue",
    permissions: ["revenue.view"],
  },
  {
    label: "Occupancy",
    href: "/staff/modules/occupancy",
    permissions: ["occupancy.view"],
  },
  {
    label: "Room performance",
    href: "/staff/modules/room-performance",
    permissions: ["room_performance.view"],
  },
  {
    label: "Housekeeping",
    href: "/staff/modules/housekeeping",
    permissions: ["housekeeping.view"],
  },
  {
    label: "Maintenance reports",
    href: "/staff/modules/maintenance",
    permissions: ["maintenance.report"],
  },
];

export const STAFF_MODULES = {
  rooms: { title: "Rooms", permissions: ["rooms.manage"] },
  "floor-plan": {
    title: "Official Simulated Floor Plan",
    permissions: [
      "rooms.manage",
      "occupancy.view",
      "reservations.view",
      "housekeeping.view",
      "maintenance.report",
    ],
  },
  reservations: {
    title: "Reservations",
    permissions: ["reservations.manage", "reservations.view"],
  },
  "check-in-out": {
    title: "Check-in / Check-out",
    permissions: ["checkin.manage", "checkout.manage"],
  },
  payments: {
    title: "Payments",
    permissions: ["payments.manage", "offline_payments.record"],
  },
  reports: { title: "Reports", permissions: ["reports.view"] },
  revenue: { title: "Revenue", permissions: ["revenue.view"] },
  occupancy: { title: "Occupancy", permissions: ["occupancy.view"] },
  "room-performance": {
    title: "Room performance",
    permissions: ["room_performance.view"],
  },
  housekeeping: {
    title: "Housekeeping",
    permissions: ["housekeeping.view", "housekeeping.update"],
  },
  maintenance: {
    title: "Maintenance reports",
    permissions: ["maintenance.report"],
  },
} as const satisfies Record<
  string,
  { title: string; permissions: readonly Permission[] }
>;

export type StaffModule = keyof typeof STAFF_MODULES;

export function isStaffModule(value: string): value is StaffModule {
  return Object.hasOwn(STAFF_MODULES, value);
}

const dashboardPaths: Record<StaffRole, string> = {
  ADMIN: "/staff/admin",
  MANAGER: "/staff/manager",
  FRONT_DESK: "/staff/front-desk",
  HOUSEKEEPING: "/staff/housekeeping",
};

export function isStaffRole(value: unknown): value is StaffRole {
  return (
    typeof value === "string" &&
    STAFF_ROLES.some((staffRole) => staffRole === value)
  );
}

export function getDashboardPath(role: StaffRole): string {
  return dashboardPaths[role];
}

export function hasPermission(
  role: StaffRole,
  permission: Permission,
): boolean {
  return rolePermissions[role].has(permission);
}

export function hasAnyPermission(
  role: StaffRole,
  permissions: readonly Permission[],
): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}

export function getStaffNavigation(
  role: StaffRole,
): readonly StaffNavigationItem[] {
  return STAFF_NAVIGATION.filter((item) =>
    hasAnyPermission(role, item.permissions),
  );
}

export function resolveStaffIdentity(
  user: { id: string; name: string; email: string },
  profile: { role: unknown; isActive: boolean } | null,
): StaffIdentity | null {
  if (!profile?.isActive || !isStaffRole(profile.role)) {
    return null;
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: profile.role,
  };
}
