import { notFound } from "next/navigation";
import { ReservationOperations } from "@/components/site/reservation-operations";
import { PaymentOperations } from "@/components/site/payment-operations";
import { RoomOperations } from "@/components/site/room-operations";
import {
  HousekeepingOperations,
  MaintenanceOperations,
} from "@/components/site/hotel-operations";
import { LifecycleOperations } from "@/components/site/lifecycle-operations";
import { ManagementDashboard } from "@/components/site/management-dashboard";
import { FloorPlan } from "@/components/site/floor-plan";
import { requireStaffModule } from "@/server/auth/page-access";
import { isStaffModule } from "@/server/auth/permissions";

export default async function StaffModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module } = await params;
  if (!isStaffModule(module)) notFound();

  const { staff, moduleDefinition } = await requireStaffModule(module);

  if (module === "reservations") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <ReservationOperations
          canCreate={staff.role === "ADMIN" || staff.role === "FRONT_DESK"}
          canManage={staff.role === "ADMIN" || staff.role === "FRONT_DESK"}
        />
      </section>
    );
  }

  if (module === "payments") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <PaymentOperations
          canRecordOffline={staff.role === "ADMIN" || staff.role === "FRONT_DESK"}
          canRequestRefund={staff.role === "ADMIN"}
        />
      </section>
    );
  }

  if (module === "rooms") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <RoomOperations
          canManage={staff.role === "ADMIN"}
          canBulkGenerate={staff.role === "ADMIN"}
        />
      </section>
    );
  }

  if (module === "floor-plan") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <FloorPlan role={staff.role} />
      </section>
    );
  }

  if (module === "housekeeping") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <HousekeepingOperations
          canUpdate={staff.role === "ADMIN" || staff.role === "HOUSEKEEPING"}
        />
      </section>
    );
  }

  if (module === "maintenance") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <MaintenanceOperations
          canReport={staff.role === "ADMIN" || staff.role === "HOUSEKEEPING"}
          canResolve={staff.role === "ADMIN"}
        />
      </section>
    );
  }

  if (module === "check-in-out") {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        {staff.role === "ADMIN" || staff.role === "FRONT_DESK" ? (
          <LifecycleOperations />
        ) : (
          <div className="staff-placeholder-panel">
            <p>This operational workflow is not available for this role.</p>
          </div>
        )}
      </section>
    );
  }

  if (
    module === "reports" ||
    module === "revenue" ||
    module === "occupancy" ||
    module === "room-performance"
  ) {
    return (
      <section className="staff-dashboard-intro">
        <p className="staff-eyebrow">Staff workspace</p>
        <h1>{moduleDefinition.title}</h1>
        <ManagementDashboard compact />
      </section>
    );
  }

  return (
    <section className="staff-dashboard-intro">
      <p className="staff-eyebrow">Staff workspace</p>
      <h1>{moduleDefinition.title}</h1>
      <div className="staff-placeholder-panel">
        <h2>Module not active yet</h2>
        <p>This operational module is not implemented for this role yet.</p>
      </div>
    </section>
  );
}
