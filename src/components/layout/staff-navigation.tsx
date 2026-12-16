"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { StaffNavigationItem } from "@/server/auth/permissions";

export function StaffNavigation({
  items,
  dashboardPath,
  mobile = false,
}: {
  items: readonly StaffNavigationItem[];
  dashboardPath: string;
  mobile?: boolean;
}) {
  const pathname = usePathname();

  if (mobile) {
    const preferredLabels = [
      "Dashboard",
      "Reservations",
      "Housekeeping",
      "Reports",
      "Availability",
      "Rooms",
      "Floor plan",
    ];
    const primary = preferredLabels
      .map((label) => items.find((item) => item.label === label))
      .filter((item): item is StaffNavigationItem => item !== undefined)
      .slice(0, 4);
    const primaryHrefs = new Set(primary.map((item) => item.href));
    const secondary = items.filter((item) => !primaryHrefs.has(item.href));
    const moreIsCurrent = secondary.some((item) =>
      isNavigationItemCurrent(pathname, item, dashboardPath),
    );

    return (
      <nav className="staff-bottom-navigation" aria-label="Mobile staff navigation">
        <ul>
          {primary.map((item) => {
            const isCurrent = isNavigationItemCurrent(
              pathname,
              item,
              dashboardPath,
            );
            return (
              <li key={item.href}>
                <Link
                  aria-current={isCurrent ? "page" : undefined}
                  href={item.href}
                >
                  <StaffNavIcon href={item.href} />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
          {secondary.length > 0 ? (
            <li>
              <details className="staff-mobile-more">
                <summary
                  aria-label="Open more staff destinations"
                  className={moreIsCurrent ? "is-current" : undefined}
                >
                  <StaffNavIcon href="/staff/more" />
                  <span>More</span>
                  {moreIsCurrent ? <span className="staff-more-indicator" /> : null}
                </summary>
                <div className="staff-mobile-more__panel">
                  <p>More workspace</p>
                  <ul>
                    {secondary.map((item) => {
                      const isCurrent =
                        pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);
                      return (
                        <li key={item.href}>
                          <Link
                            aria-current={isCurrent ? "page" : undefined}
                            href={item.href}
                          >
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </details>
            </li>
          ) : null}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Staff navigation">
      <ul>
        {items.map((item) => {
          const isCurrent = isNavigationItemCurrent(
            pathname,
            item,
            dashboardPath,
          );
          return (
            <li key={item.href}>
              <Link
                aria-current={isCurrent ? "page" : undefined}
                href={item.href}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function StaffTopbarContext({
  items,
}: {
  items: readonly StaffNavigationItem[];
}) {
  const pathname = usePathname();
  const currentItem = items
    .filter(
      (item) =>
        pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((left, right) => right.href.length - left.href.length)[0];

  return (
    <div className="staff-topbar__context">
      <nav className="staff-breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li>Workspace</li>
          <li aria-hidden="true">/</li>
          <li>{currentItem?.label ?? "Staff"}</li>
        </ol>
      </nav>
      <p className="staff-topbar__title">{currentItem?.label ?? "Workspace"}</p>
    </div>
  );
}

export function StaffTabletNavigation({
  items,
  dashboardPath,
}: {
  items: readonly StaffNavigationItem[];
  dashboardPath: string;
}) {
  return (
    <details className="staff-tablet-navigation">
      <summary>
        <span className="staff-tablet-navigation__icon" aria-hidden="true" />
        <span>Menu</span>
      </summary>
      <div className="staff-tablet-navigation__panel">
        <p>Workspace navigation</p>
        <StaffNavigation dashboardPath={dashboardPath} items={items} />
      </div>
    </details>
  );
}

function isNavigationItemCurrent(
  pathname: string,
  item: StaffNavigationItem,
  dashboardPath: string,
) {
  return (
    pathname === item.href ||
    (item.href === "/staff" && pathname === dashboardPath) ||
    (item.href !== "/staff" && pathname.startsWith(`${item.href}/`))
  );
}

function StaffNavIcon({ href }: { href: string }) {
  const iconPath = href === "/staff"
    ? "M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5"
    : href.includes("reservation")
      ? "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"
      : href.includes("housekeeping") || href.includes("maintenance")
        ? "m5 12 4 4L19 6M4 4v4m0-4h4"
        : href.includes("report") || href.includes("revenue")
          ? "M4 19V5m0 14h16M8 15v-4m4 4V7m4 8v-6"
          : href.includes("room") || href.includes("floor-plan")
            ? "M3 19V7m0 8h18v4M3 12h18v3M7 12V9h5v3"
            : "M4 5h16v14H4zM8 9h8M8 13h8";

  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      viewBox="0 0 24 24"
      width="20"
    >
      <path d={iconPath} />
    </svg>
  );
}
