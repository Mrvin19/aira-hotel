import type { BetterAuthOptions } from "better-auth";

export interface AuthEnvironment {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
}

export type StaffActivityLookup = (userId: string) => Promise<boolean>;

export function createAuthOptions(
  env: AuthEnvironment,
  isStaffActive: StaffActivityLookup,
) {
  return {
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(env.BETTER_AUTH_URL).origin],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 8,
      updateAge: 60 * 15,
      freshAge: 60 * 5,
    },
    advanced: {
      useSecureCookies: new URL(env.BETTER_AUTH_URL).protocol === "https:",
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session: { userId: string }) => {
            if (!(await isStaffActive(session.userId))) {
              return false;
            }
          },
        },
      },
    },
  } satisfies Partial<BetterAuthOptions>;
}
