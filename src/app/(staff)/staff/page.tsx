import { redirect } from "next/navigation";
import { getDashboardPath } from "@/server/auth/permissions";
import { getCurrentStaff } from "@/server/auth/authorization";

export default async function StaffHomePage() {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/staff/login");
  }

  redirect(getDashboardPath(staff.role));
}
