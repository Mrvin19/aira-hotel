import { StaffProvisioningForm } from "@/components/site/staff-provisioning-form";
import { requireStaffPagePermission } from "@/server/auth/page-access";

export default async function StaffProvisioningPage() {
  await requireStaffPagePermission("staff.manage");

  return (
    <section aria-labelledby="staff-provision-heading">
      <p className="staff-eyebrow">Admin · staff access</p>
      <h1 className="staff-page-heading" id="staff-provision-heading">
        Provision a staff account
      </h1>
      <p>
        Create an individual staff login and assign its role and active status.
        Passwords are hashed by Better Auth and cannot be viewed again.
      </p>
      <div className="staff-form-panel">
        <StaffProvisioningForm />
      </div>
    </section>
  );
}
