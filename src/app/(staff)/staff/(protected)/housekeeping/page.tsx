import { StaffDashboardOverview } from "@/components/layout/staff-shell";
import { requireStaffDashboard } from "@/server/auth/page-access";

export default async function HousekeepingDashboardPage() {
  const staff = await requireStaffDashboard("HOUSEKEEPING");

  return (
    <StaffDashboardOverview
      description="A focused workspace for housekeeping coordination and maintenance reporting."
      staff={staff}
      title="Housekeeping dashboard"
    />
  );
}
