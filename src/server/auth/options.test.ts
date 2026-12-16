import { describe, expect, it } from "vitest";
import { createAuthOptions } from "./options";

describe("Better Auth environment configuration", () => {
  it("uses only the configured canonical origin and keeps sign-up disabled", () => {
    const options = createAuthOptions(
      {
        BETTER_AUTH_SECRET: "a".repeat(48),
        BETTER_AUTH_URL: "http://localhost:3000",
      },
      async () => true,
    );

    expect(options.baseURL).toBe("http://localhost:3000");
    expect(options.trustedOrigins).toEqual(["http://localhost:3000"]);
    expect(options.emailAndPassword.disableSignUp).toBe(true);
    expect(options.trustedOrigins).not.toContain("*");
  });

  it("enables secure auth cookies for an HTTPS production origin", () => {
    const options = createAuthOptions(
      {
        BETTER_AUTH_SECRET: "a".repeat(48),
        BETTER_AUTH_URL: "https://hotel.example",
      },
      async () => true,
    );

    expect(options.trustedOrigins).toEqual(["https://hotel.example"]);
    expect(options.advanced.useSecureCookies).toBe(true);
  });
});
