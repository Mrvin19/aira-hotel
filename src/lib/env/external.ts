import { z } from "zod";

const optionalSecret = z.string().min(1).optional();

export const midtransEnvSchema = z
  .object({
    MIDTRANS_SERVER_KEY: optionalSecret,
    MIDTRANS_CLIENT_KEY: optionalSecret,
    MIDTRANS_IS_PRODUCTION: z.enum(["true", "false"]).optional(),
  })
  .superRefine((input, context) => {
    const hasServerKey = input.MIDTRANS_SERVER_KEY !== undefined;
    const hasClientKey = input.MIDTRANS_CLIENT_KEY !== undefined;

    if (hasServerKey !== hasClientKey) {
      context.addIssue({
        code: "custom",
        message: "Both Midtrans keys must be configured together.",
        path: [hasServerKey ? "MIDTRANS_CLIENT_KEY" : "MIDTRANS_SERVER_KEY"],
      });
    }
  });

export function parseMidtransEnv(input: Record<string, string | undefined>) {
  return midtransEnvSchema.parse({
    MIDTRANS_SERVER_KEY: input.MIDTRANS_SERVER_KEY,
    MIDTRANS_CLIENT_KEY: input.MIDTRANS_CLIENT_KEY,
    MIDTRANS_IS_PRODUCTION: input.MIDTRANS_IS_PRODUCTION,
  });
}
