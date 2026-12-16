import { redirect } from "next/navigation";
import {
  getDashboardPath,
  hasAnyPermission,
  hasPermission,
  type Permission,
  type StaffRole,
  type StaffModule,
  STAFF_MODULES,
} from "./permissions";
import { getCurrentStaff } from "./authorization";

export async function requireStaffDashboard(role: StaffRole) {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/staff/login");
  }

  if (staff.role !== role) {
    redirect(getDashboardPath(staff.role));
  }

  if (!hasPermission(staff.role, "dashboard.view")) {
    redirect("/staff/login");
  }

  return staff;
}

export async function requireStaffPagePermission(permission: Permission) {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/staff/login");
  }

  if (!hasPermission(staff.role, permission)) {
    redirect(getDashboardPath(staff.role));
  }

  return staff;
}

export async function requireStaffModule(module: StaffModule) {
  const staff = await getCurrentStaff();
  if (!staff) {
    redirect("/staff/login");
  }

  const moduleDefinition = STAFF_MODULES[module];
  if (!hasAnyPermission(staff.role, moduleDefinition.permissions)) {
    redirect(getDashboardPath(staff.role));
  }

  return { staff, moduleDefinition };
}
