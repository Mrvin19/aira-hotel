import Link from "next/link";
import type { ReactNode } from "react";
import {
  getDashboardPath,
  getStaffNavigation,
  type StaffIdentity,
} from "@/server/auth/permissions";
import { LogoutButton } from "@/components/site/logout-button";
import {
  StaffNavigation,
  StaffTabletNavigation,
  StaffTopbarContext,
} from "@/components/layout/staff-navigation";
import { StaffDashboard } from "@/components/layout/staff-dashboard";
import { BrandLogo } from "@/components/layout/brand-logo";
import { StaffRouteBackButton } from "@/components/layout/staff-route-back-button";

export function StaffShell({
  staff,
  children,
}: {
  staff: StaffIdentity;
  children: ReactNode;
}) {
  const navigation = getStaffNavigation(staff.role);
  const dashboardPath = getDashboardPath(staff.role);
  const roleLabel = staff.role.replaceAll("_", " ");

  return (
    <div className="staff-workspace">
      <a className="staff-skip-link" href="#staff-main-content">
        Skip to content
      </a>
      <aside className="staff-sidebar" aria-label="Staff workspace">
        <Link className="staff-brand" href="/staff">
          <BrandLogo className="staff-brand__image" light />
        </Link>
        <StaffNavigation dashboardPath={dashboardPath} items={navigation} />
        <div className="staff-sidebar-footer">
          <div className="staff-sidebar-profile">
            <span className="staff-avatar" aria-hidden="true">
              {staff.name.trim().charAt(0).toUpperCase()}
            </span>
            <span>
              <strong>{staff.name}</strong>
              <small>{roleLabel}</small>
            </span>
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="staff-workspace-main">
        <header className="staff-topbar">
          <StaffTabletNavigation
            dashboardPath={dashboardPath}
            items={navigation}
          />
          <StaffTopbarContext items={navigation} />
          <div className="staff-user">
            <span className="staff-user-name">{staff.name}</span>
            <span className="staff-user-role">{roleLabel}</span>
          </div>
          <LogoutButton />
        </header>

        <main className="staff-content" id="staff-main-content">
          <StaffRouteBackButton dashboardPath={dashboardPath} />
          {children}
        </main>
      </div>
      <StaffNavigation dashboardPath={dashboardPath} items={navigation} mobile />
    </div>
  );
}

export function StaffDashboardOverview({
  staff,
  title,
  description,
}: {
  staff: StaffIdentity;
  title: string;
  description: string;
}) {
  const quickLinksByRole: Record<StaffIdentity["role"], readonly string[]> = {
    ADMIN: [
      "/staff/admin/staff",
      "/staff/modules/rooms",
      "/staff/modules/reservations",
      "/staff/modules/payments",
      "/staff/modules/refunds",
      "/staff/modules/reports",
      "/staff/modules/audit",
    ],
    MANAGER: [
      "/staff/modules/reports",
      "/staff/modules/revenue",
      "/staff/modules/occupancy",
      "/staff/modules/room-performance",
    ],
    FRONT_DESK: [
      "/staff/modules/reservations",
      "/staff/modules/availability",
      "/staff/modules/check-in-out",
      "/staff/modules/payments",
    ],
    HOUSEKEEPING: [
      "/staff/modules/housekeeping",
      "/staff/modules/maintenance",
    ],
  };
  const navigationByHref = new Map(getStaffNavigation(staff.role).map((item) => [item.href, item]));
  const quickLinks = quickLinksByRole[staff.role]
    .map((href) => navigationByHref.get(href))
    .filter((item) => item !== undefined);

  return <StaffDashboard key={staff.role} description={description} quickLinks={quickLinks} staff={staff} title={title} />;
}
