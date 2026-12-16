import { describe, expect, it } from "vitest";
import {
  initialAdminBootstrapSchema,
  staffProvisionSchema,
} from "./validation";

describe("staff provisioning input", () => {
  const validInput = {
    name: "Aira Staff",
    email: "Staff@Example.Test",
    password: "A sufficiently long password",
    role: "FRONT_DESK",
    isActive: true,
  };

  it("normalizes the unique email and accepts a known staff role", () => {
    expect(staffProvisionSchema.parse(validInput)).toMatchObject({
      email: "staff@example.test",
      role: "FRONT_DESK",
      isActive: true,
    });
  });

  it("rejects unknown roles, weak passwords, and missing active status", () => {
    expect(
      staffProvisionSchema.safeParse({ ...validInput, role: "OWNER" }).success,
    ).toBe(false);
    expect(
      staffProvisionSchema.safeParse({ ...validInput, password: "short" })
        .success,
    ).toBe(false);
    expect(
      staffProvisionSchema.safeParse({
        ...validInput,
        isActive: undefined,
      }).success,
    ).toBe(false);
  });

  it("allows bootstrap passwords from 8 to 128 characters with the stated error", () => {
    const bootstrapInput = {
      name: "Initial Admin",
      email: "admin@example.test",
      password: "A".repeat(8),
    };

    expect(initialAdminBootstrapSchema.safeParse(bootstrapInput).success).toBe(
      true,
    );
    expect(
      initialAdminBootstrapSchema.safeParse({
        ...bootstrapInput,
        password: "A".repeat(128),
      }).success,
    ).toBe(true);

    const tooShort = initialAdminBootstrapSchema.safeParse({
      ...bootstrapInput,
      password: "A".repeat(7),
    });
    const emptyPassword = initialAdminBootstrapSchema.safeParse({
      ...bootstrapInput,
      password: "",
    });
    const tooLong = initialAdminBootstrapSchema.safeParse({
      ...bootstrapInput,
      password: "A".repeat(129),
    });

    expect(tooShort.success).toBe(false);
    if (!tooShort.success) {
      expect(
        tooShort.error.issues.find((issue) => issue.path[0] === "password")
          ?.message,
      ).toBe("Password must be between 8 and 128 characters.");
    }
    expect(emptyPassword.success).toBe(false);
    if (!emptyPassword.success) {
      expect(
        emptyPassword.error.issues.find(
          (issue) => issue.path[0] === "password",
        )?.message,
      ).toBe("Password must be between 8 and 128 characters.");
    }
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(
        tooLong.error.issues.find((issue) => issue.path[0] === "password")
          ?.message,
      ).toBe("Password must be between 8 and 128 characters.");
    }
  });

  it("retains the 12-character minimum for ordinary staff provisioning", () => {
    expect(
      staffProvisionSchema.safeParse({
        ...validInput,
        password: "A".repeat(11),
      }).success,
    ).toBe(false);
    expect(
      staffProvisionSchema.safeParse({
        ...validInput,
        password: "A".repeat(12),
      }).success,
    ).toBe(true);
  });
});
