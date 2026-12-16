import { describe, expect, it } from "vitest";
import {
  getDashboardPath,
  getStaffNavigation,
  hasPermission,
  isStaffModule,
  resolveStaffIdentity,
} from "./permissions";

describe("staff permission matrix", () => {
  it("keeps administrative and financial permissions out of other roles", () => {
    expect(hasPermission("ADMIN", "staff.manage")).toBe(true);
    expect(hasPermission("MANAGER", "staff.manage")).toBe(false);
    expect(hasPermission("MANAGER", "payments.manage")).toBe(false);
    expect(hasPermission("FRONT_DESK", "expenses.manage")).toBe(false);
    expect(hasPermission("HOUSEKEEPING", "payments.manage")).toBe(false);
    expect(hasPermission("HOUSEKEEPING", "guests.manage")).toBe(false);
    expect(hasPermission("ADMIN", "reports.export")).toBe(true);
    expect(hasPermission("MANAGER", "reports.export")).toBe(true);
    expect(hasPermission("MANAGER", "refunds.manage")).toBe(false);
  });

  it("grants each role only its dashboard and operational navigation", () => {
    expect(getDashboardPath("FRONT_DESK")).toBe("/staff/front-desk");
    expect(
      getStaffNavigation("FRONT_DESK").map((item) => item.label),
    ).toContain("Reservations");
    expect(
      getStaffNavigation("HOUSEKEEPING").map((item) => item.label),
    ).not.toContain("Payments");
    expect(
      getStaffNavigation("MANAGER").map((item) => item.label),
    ).not.toContain("Staff accounts");
  });

  it("does not advertise or activate unimplemented operational modules", () => {
    const inactiveModules = [
      "hotel-settings",
      "availability",
      "guests",
      "invoices",
      "refunds",
      "expenses",
      "inventory",
      "audit",
    ];

    for (const moduleSlug of inactiveModules) {
      expect(isStaffModule(moduleSlug)).toBe(false);
      for (const role of ["ADMIN", "MANAGER", "FRONT_DESK", "HOUSEKEEPING"] as const) {
        expect(
          getStaffNavigation(role).some(
            (item) => item.href === `/staff/modules/${moduleSlug}`,
          ),
        ).toBe(false);
      }
    }
  });

  it("uses the server profile role and denies absent or inactive profiles", () => {
    const user = {
      id: "staff-id",
      name: "Staff",
      email: "staff@example.test",
      role: "ADMIN",
    };

    expect(
      resolveStaffIdentity(user, {
        role: "HOUSEKEEPING",
        isActive: true,
      })?.role,
    ).toBe("HOUSEKEEPING");
    expect(resolveStaffIdentity(user, null)).toBeNull();
    expect(
      resolveStaffIdentity(user, { role: "ADMIN", isActive: false }),
    ).toBeNull();
    expect(
      resolveStaffIdentity(user, { role: "UNRECOGNIZED", isActive: true }),
    ).toBeNull();
  });
});
