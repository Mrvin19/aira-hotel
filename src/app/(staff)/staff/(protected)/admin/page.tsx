import { StaffDashboardOverview } from "@/components/layout/staff-shell";
import { requireStaffDashboard } from "@/server/auth/page-access";

export default async function AdminDashboardPage() {
  const staff = await requireStaffDashboard("ADMIN");

  return (
    <StaffDashboardOverview
      description="Administration workspace for controlled hotel and staff configuration."
      staff={staff}
      title="Admin dashboard"
    />
  );
}
