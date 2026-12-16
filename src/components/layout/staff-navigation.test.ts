// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import {
  getDashboardPath,
  getStaffNavigation,
  STAFF_ROLES,
} from "@/server/auth/permissions";
import { StaffNavigation, StaffTabletNavigation } from "./staff-navigation";

const route = vi.hoisted(() => ({ pathname: "/staff/modules/maintenance" }));

vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
}));

afterEach(() => {
  cleanup();
  route.pathname = "/staff/modules/maintenance";
});

describe("role-aware staff navigation", () => {
  const housekeepingNavigation = getStaffNavigation("HOUSEKEEPING");

  it("keeps secondary mobile destinations in More and marks the active route", () => {
    render(
      createElement(StaffNavigation, {
        dashboardPath: getDashboardPath("HOUSEKEEPING"),
        items: housekeepingNavigation,
        mobile: true,
      }),
    );

    const navigation = screen.getByRole("navigation", {
      name: "Mobile staff navigation",
    });
    expect(navigation.textContent).toContain("Housekeeping");
    expect(navigation.textContent).not.toContain("Payments");

    const more = screen.getByLabelText("Open more staff destinations");
    expect(more.classList.contains("is-current")).toBe(true);
    fireEvent.click(more);

    expect(
      screen.getByRole("link", { name: "Maintenance reports" }).getAttribute("aria-current"),
    ).toBe("page");
  });

  it("uses the same permission-filtered destinations in the tablet drawer", () => {
    render(
      createElement(StaffTabletNavigation, {
        dashboardPath: getDashboardPath("HOUSEKEEPING"),
        items: housekeepingNavigation,
      }),
    );

    fireEvent.click(screen.getByText("Menu"));
    expect(
      screen.getByRole("navigation", { name: "Staff navigation" }).textContent,
    ).toContain("Maintenance reports");
    expect(screen.queryByText("Payments")).toBeNull();
  });

  it("marks the role-specific dashboard as current in each role navigation", () => {
    for (const role of STAFF_ROLES) {
      route.pathname = getDashboardPath(role);
      render(
        createElement(StaffNavigation, {
          dashboardPath: getDashboardPath(role),
          items: getStaffNavigation(role),
        }),
      );

      expect(
        screen
          .getByRole("link", { name: "Dashboard" })
          .getAttribute("aria-current"),
      ).toBe("page");
      cleanup();
    }

    route.pathname = getDashboardPath("HOUSEKEEPING");
    render(
      createElement(StaffNavigation, {
        dashboardPath: getDashboardPath("HOUSEKEEPING"),
        items: housekeepingNavigation,
        mobile: true,
      }),
    );
    expect(
      screen.getByRole("link", { name: "Dashboard" }).getAttribute("aria-current"),
    ).toBe("page");
    cleanup();

    render(
      createElement(StaffTabletNavigation, {
        dashboardPath: getDashboardPath("HOUSEKEEPING"),
        items: housekeepingNavigation,
      }),
    );
    fireEvent.click(screen.getByText("Menu"));
    expect(
      screen.getByRole("link", { name: "Dashboard" }).getAttribute("aria-current"),
    ).toBe("page");
  });
});
