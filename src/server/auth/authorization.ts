import { headers } from "next/headers";
import { auth } from "@/server/auth";
import { prisma } from "@/server/db/client";
import {
  hasPermission,
  isStaffRole,
  resolveStaffIdentity,
  type Permission,
  type StaffIdentity,
  type StaffRole,
} from "./permissions";

export class AuthorizationError extends Error {
  constructor(
    readonly statusCode: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function getCurrentStaff(
  requestHeaders?: Headers,
): Promise<StaffIdentity | null> {
  const sessionHeaders = requestHeaders ?? (await headers());
  const session = await auth.api.getSession({
    headers: sessionHeaders,
    query: { disableCookieCache: true, disableRefresh: true },
  });

  if (!session) {
    return null;
  }

  const profile = await prisma.staffProfile.findUnique({
    where: { userId: session.user.id },
    select: { role: true, isActive: true },
  });

  const principal = resolveStaffIdentity(session.user, profile);
  if (!principal) {
    await auth.api.revokeSessions({ headers: sessionHeaders });
    return null;
  }

  return principal;
}

export async function requireAuthenticatedUser(
  requestHeaders?: Headers,
): Promise<StaffIdentity> {
  const principal = await getCurrentStaff(requestHeaders);
  if (!principal) {
    throw new AuthorizationError(401, "Authentication required.");
  }

  return principal;
}

export async function requireRole(
  role: StaffRole,
  requestHeaders?: Headers,
): Promise<StaffIdentity> {
  const principal = await requireAuthenticatedUser(requestHeaders);
  if (principal.role !== role) {
    throw new AuthorizationError(403, "Insufficient role.");
  }

  return principal;
}

export async function requirePermission(
  permission: Permission,
  requestHeaders?: Headers,
): Promise<StaffIdentity> {
  const principal = await requireAuthenticatedUser(requestHeaders);
  if (!hasPermission(principal.role, permission)) {
    throw new AuthorizationError(403, "Insufficient permission.");
  }

  return principal;
}

export async function requireAnyPermission(
  permissions: readonly Permission[],
  requestHeaders?: Headers,
): Promise<StaffIdentity> {
  const principal = await requireAuthenticatedUser(requestHeaders);
  if (!permissions.some((permission) => hasPermission(principal.role, permission))) {
    throw new AuthorizationError(403, "Insufficient permission.");
  }

  return principal;
}

export function assertStaffRole(value: unknown): StaffRole {
  if (!isStaffRole(value)) {
    throw new AuthorizationError(403, "Invalid staff role.");
  }

  return value;
}
