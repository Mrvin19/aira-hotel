import { ManagementDashboard } from "@/components/site/management-dashboard";
import { requireStaffDashboard } from "@/server/auth/page-access";

export default async function ManagerDashboardPage() {
  const staff = await requireStaffDashboard("MANAGER");
  const firstName = staff.name.trim().split(/\s+/)[0] || "there";
  const todayLabel = new Intl.DateTimeFormat("en-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  return (
    <section className="staff-home staff-home--manager">
      <header className="staff-home__heading">
        <div>
          <p className="staff-eyebrow">MANAGER · {todayLabel}</p>
          <h1>Good morning, {firstName}</h1>
          <p>A read-only view of hotel performance, revenue and room occupancy.</p>
        </div>
        <span className="staff-home__date">{todayLabel}</span>
      </header>
      <ManagementDashboard />
    </section>
  );
}
