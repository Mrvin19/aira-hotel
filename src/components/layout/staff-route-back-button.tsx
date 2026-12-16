"use client";

import { usePathname } from "next/navigation";
import { BackButton } from "@/components/layout/back-button";

export function StaffRouteBackButton({
  dashboardPath,
}: {
  dashboardPath: string;
}) {
  const pathname = usePathname();
  const fallback =
    pathname === "/staff/admin/staff"
      ? "/staff/admin"
      : pathname.startsWith("/staff/modules/")
        ? dashboardPath
        : null;

  if (!fallback) return null;

  return (
    <BackButton
      className="staff-route-back-button"
      fallback={fallback}
      label="Kembali"
    />
  );
}
