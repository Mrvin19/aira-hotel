import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getAuthEnv } from "@/lib/env/server";
import { prisma } from "@/server/db/client";
import { createAuthOptions } from "./options";

const env = getAuthEnv();

export const auth = betterAuth({
  ...createAuthOptions(env, async (userId) => {
    const profile = await prisma.staffProfile.findUnique({
      where: { userId },
      select: { isActive: true },
    });

    return profile?.isActive === true;
  }),
  database: prismaAdapter(prisma, {
    provider: "mysql",
  }),
});
