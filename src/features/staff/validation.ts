import { z } from "zod";
import { STAFF_ROLES } from "./roles";

const staffIdentityFields = {
  name: z.string().trim().min(2).max(100),
  email: z.email().trim().toLowerCase(),
};

export const staffProvisionSchema = z.object({
  ...staffIdentityFields,
  password: z.string().min(12).max(128),
  role: z.enum(STAFF_ROLES),
  isActive: z.boolean(),
});

const bootstrapPasswordMessage =
  "Password must be between 8 and 128 characters.";

export const initialAdminBootstrapSchema = z.object({
  ...staffIdentityFields,
  password: z
    .string()
    .min(8, { error: bootstrapPasswordMessage })
    .max(128, { error: bootstrapPasswordMessage }),
});

export type StaffProvisionInput = z.infer<typeof staffProvisionSchema>;
export type InitialAdminBootstrapInput = z.infer<
  typeof initialAdminBootstrapSchema
>;
