import { StaffDashboardOverview } from "@/components/layout/staff-shell";
import { requireStaffDashboard } from "@/server/auth/page-access";

export default async function FrontDeskDashboardPage() {
  const staff = await requireStaffDashboard("FRONT_DESK");

  return (
    <StaffDashboardOverview
      description="The front desk workspace is prepared for shared reservation operations, availability, guest care, and folio workflows."
      staff={staff}
      title="Front desk dashboard"
    />
  );
}
