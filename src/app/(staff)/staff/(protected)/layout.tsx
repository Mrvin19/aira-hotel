import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { StaffShell } from "@/components/layout/staff-shell";
import { getCurrentStaff } from "@/server/auth/authorization";

export default async function ProtectedStaffLayout({
  children,
}: {
  children: ReactNode;
}) {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/staff/login");
  }

  return <StaffShell staff={staff}>{children}</StaffShell>;
}
