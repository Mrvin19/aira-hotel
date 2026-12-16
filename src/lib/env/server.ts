import { z } from "zod";

const mysqlUrlSchema = z.url().refine(
  (value) => {
    const url = new URL(value);
    return url.protocol === "mysql:" && url.pathname.length > 1;
  },
  { message: "Must be a MySQL URL that includes a database name." },
);

export const databaseEnvSchema = z.object({
  DATABASE_URL: mysqlUrlSchema,
});

export const authEnvSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

export const midtransEnvSchema = z.object({
  MIDTRANS_SERVER_KEY: z.string().min(1),
  MIDTRANS_IS_PRODUCTION: z.enum(["true", "false"]).default("false"),
  MIDTRANS_MERCHANT_ID: z.string().optional(),
});

export const emailEnvSchema = z.object({
  EMAIL_PROVIDER: z.enum(["resend", "test"]).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().email().optional(),
});

export const serverEnvSchema = databaseEnvSchema.extend({
  BETTER_AUTH_SECRET: authEnvSchema.shape.BETTER_AUTH_SECRET,
  BETTER_AUTH_URL: authEnvSchema.shape.BETTER_AUTH_URL,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(input: Record<string, string | undefined>) {
  return serverEnvSchema.parse({
    DATABASE_URL: input.DATABASE_URL,
    BETTER_AUTH_SECRET: input.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: input.BETTER_AUTH_URL,
  });
}

export function getDatabaseEnv() {
  return databaseEnvSchema.parse({
    DATABASE_URL: process.env.DATABASE_URL,
  });
}

export function getAuthEnv() {
  return authEnvSchema.parse({
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  });
}

export function getMidtransEnv() {
  return midtransEnvSchema.parse({
    MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY,
    MIDTRANS_IS_PRODUCTION: process.env.MIDTRANS_IS_PRODUCTION,
    MIDTRANS_MERCHANT_ID: process.env.MIDTRANS_MERCHANT_ID,
  });
}

export function getEmailEnv() {
  return emailEnvSchema.parse({
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
  });
}
