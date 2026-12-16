import { prisma } from "@/server/db/client";
import { auth } from "@/server/auth";
import {
  initialAdminBootstrapSchema,
  staffProvisionSchema,
  type InitialAdminBootstrapInput,
  type StaffProvisionInput,
} from "@/features/staff/validation";
import type { StaffRole } from "@/features/staff/roles";

export class StaffEmailAlreadyExistsError extends Error {
  constructor() {
    super("A staff account with this email already exists.");
    this.name = "StaffEmailAlreadyExistsError";
  }
}

const INITIAL_ADMIN_LOCK_NAME = "aira_hotel_initial_admin_bootstrap";

interface StaffAccountData {
  name: string;
  email: string;
  password: string;
  role: StaffRole;
  isActive: boolean;
}

export async function withInitialAdminBootstrapLock<T>(
  operation: () => Promise<T>,
  lockName = INITIAL_ADMIN_LOCK_NAME,
): Promise<T> {
  return prisma.$transaction(
    async (transaction) => {
      const locks = await transaction.$queryRaw<
        Array<{ acquired: number | null }>
      >`SELECT GET_LOCK(${lockName}, 30) AS acquired`;

      if (Number(locks[0]?.acquired) !== 1) {
        throw new Error("Could not acquire the initial administrator bootstrap lock.");
      }

      try {
        return await operation();
      } finally {
        const releases = await transaction.$queryRaw<
          Array<{ released: number | null }>
        >`SELECT RELEASE_LOCK(${lockName}) AS released`;

        if (Number(releases[0]?.released) !== 1) {
          throw new Error("Could not release the initial administrator bootstrap lock.");
        }
      }
    },
    { maxWait: 30_000, timeout: 60_000 },
  );
}

async function createStaffAccount(
  actorUserId: string,
  validatedInput: StaffAccountData,
  action: string,
): Promise<void> {
  const existingUser = await prisma.user.findUnique({
    where: { email: validatedInput.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new StaffEmailAlreadyExistsError();
  }

  const authContext = await auth.$context;
  const passwordHash = await authContext.password.hash(validatedInput.password);
  const user = await authContext.internalAdapter.createUser(
    {
      name: validatedInput.name,
      email: validatedInput.email,
      emailVerified: true,
    },
    { method: "admin" },
  );

  try {
    await authContext.internalAdapter.linkAccount({
      userId: user.id,
      providerId: "credential",
      accountId: user.id,
      password: passwordHash,
    });

    await prisma.$transaction(async (transaction) => {
      await transaction.staffProfile.create({
        data: {
          userId: user.id,
          role: validatedInput.role,
          isActive: validatedInput.isActive,
        },
      });

      await transaction.staffAuditLog.create({
        data: {
          actorUserId,
          targetUserId: user.id,
          action,
          role: validatedInput.role,
          isActive: validatedInput.isActive,
        },
      });
    });
  } catch (error) {
    try {
      await authContext.internalAdapter.deleteUser(user.id);
    } catch (cleanupError) {
      throw new Error("Staff provisioning failed and rollback was incomplete.", {
        cause: new AggregateError([error, cleanupError]),
      });
    }

    throw error;
  }
}

export async function provisionStaffAccount(
  actorUserId: string,
  input: StaffProvisionInput,
  action = "STAFF_ACCOUNT_PROVISIONED",
): Promise<void> {
  const validatedInput = staffProvisionSchema.parse(input);
  await createStaffAccount(actorUserId, validatedInput, action);
}

export async function bootstrapInitialAdmin(
  input: InitialAdminBootstrapInput,
): Promise<void> {
  const validatedInput = initialAdminBootstrapSchema.parse(input);

  await withInitialAdminBootstrapLock(async () => {
    const existingAdmin = await prisma.staffProfile.findFirst({
      where: { role: "ADMIN" },
      select: { userId: true },
    });

    if (existingAdmin) {
      throw new Error("An administrator already exists.");
    }

    await createStaffAccount(
      "system:bootstrap",
      {
        ...validatedInput,
        role: "ADMIN",
        isActive: true,
      },
      "INITIAL_ADMIN_BOOTSTRAPPED",
    );
  });
}
