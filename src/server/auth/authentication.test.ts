import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTestInstance } from "better-auth/test";
import { createAuthOptions } from "./options";

const authEnvironment = {
  BETTER_AUTH_SECRET: "a".repeat(48),
  BETTER_AUTH_URL: "http://localhost:3000",
};
const password = "Aira staff access password 2026!";
const activeStaff = new Map<string, boolean>();

const authOptions = createAuthOptions(authEnvironment, async (userId) => {
  return activeStaff.get(userId) === true;
});

type TestInstance = Awaited<
  ReturnType<typeof getTestInstance<typeof authOptions, object>>
>;
let testInstance: TestInstance;

async function provisionFixture(isActive = true) {
  const email = `staff-${randomUUID()}@example.test`;
  const context = await testInstance.auth.$context;
  const passwordHash = await context.password.hash(password);
  const user = await context.internalAdapter.createUser(
    {
      name: "Test Staff",
      email,
      emailVerified: true,
    },
    { method: "admin" },
  );

  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: passwordHash,
  });
  activeStaff.set(user.id, isActive);

  return { email, userId: user.id };
}

describe("Better Auth staff authentication", () => {
  beforeAll(async () => {
    testInstance = await getTestInstance(authOptions, {
      disableTestUser: true,
      testWith: "sqlite",
    });
  });

  afterAll(() => {
    activeStaff.clear();
  });

  it("accepts eight-character passwords in the Better Auth configuration", () => {
    expect(authOptions.emailAndPassword.minPasswordLength).toBe(8);
  });

  it("allows valid staff credentials and returns a database-backed session", async () => {
    const fixture = await provisionFixture();
    const signIn = await testInstance.signInWithUser(fixture.email, password);
    const session = await testInstance.auth.api.getSession({
      headers: signIn.headers,
      query: { disableCookieCache: true, disableRefresh: true },
    });

    expect(signIn.res.user.id).toBe(fixture.userId);
    expect(session?.user.id).toBe(fixture.userId);
  });

  it("rejects incorrect passwords and an invalid session cookie", async () => {
    const fixture = await provisionFixture();
    const badSignIn = await testInstance.client.signIn.email({
      email: fixture.email,
      password: "Not the staff password",
    });

    expect(badSignIn.error).not.toBeNull();
    await expect(
      testInstance.auth.api.getSession({ headers: new Headers() }),
    ).resolves.toBeNull();
  });

  it("rejects inactive staff before issuing a session", async () => {
    const fixture = await provisionFixture(false);
    const signIn = await testInstance.client.signIn.email({
      email: fixture.email,
      password,
    });

    expect(signIn.error).not.toBeNull();
  });

  it("keeps public registration disabled", async () => {
    const signUp = await testInstance.client.signUp.email({
      name: "Unprovisioned User",
      email: `signup-${randomUUID()}@example.test`,
      password,
    });

    expect(signUp.error).not.toBeNull();
  });

  it("rejects revoked and expired server sessions", async () => {
    const revokedFixture = await provisionFixture();
    const revokedSignIn = await testInstance.signInWithUser(
      revokedFixture.email,
      password,
    );
    const revokedSession = await testInstance.auth.api.getSession({
      headers: revokedSignIn.headers,
      query: { disableCookieCache: true, disableRefresh: true },
    });
    expect(revokedSession).not.toBeNull();
    if (!revokedSession) {
      throw new Error("The newly authenticated session was not found.");
    }

    await testInstance.auth.api.revokeSession({
      body: { token: revokedSession.session.token },
      headers: revokedSignIn.headers,
    });
    await expect(
      testInstance.auth.api.getSession({
        headers: revokedSignIn.headers,
        query: { disableCookieCache: true, disableRefresh: true },
      }),
    ).resolves.toBeNull();

    const expiredFixture = await provisionFixture();
    const expiredSignIn = await testInstance.signInWithUser(
      expiredFixture.email,
      password,
    );
    const expiredSession = await testInstance.auth.api.getSession({
      headers: expiredSignIn.headers,
      query: { disableCookieCache: true, disableRefresh: true },
    });
    expect(expiredSession).not.toBeNull();
    if (!expiredSession) {
      throw new Error("The newly authenticated session was not found.");
    }

    await testInstance.db.update({
      model: "session",
      where: [{ field: "token", value: expiredSession.session.token }],
      update: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await expect(
      testInstance.auth.api.getSession({
        headers: expiredSignIn.headers,
        query: { disableCookieCache: true, disableRefresh: true },
      }),
    ).resolves.toBeNull();
  });

  it("refreshes a valid session when it reaches the configured update window", async () => {
    const fixture = await provisionFixture();
    const signIn = await testInstance.signInWithUser(fixture.email, password);
    const session = await testInstance.auth.api.getSession({
      headers: signIn.headers,
      query: { disableCookieCache: true, disableRefresh: true },
    });

    expect(session).not.toBeNull();
    if (!session) {
      throw new Error("The newly authenticated session was not found.");
    }

    const previousExpiry = new Date(Date.now() + 60 * 60 * 1000);
    await testInstance.db.update({
      model: "session",
      where: [{ field: "token", value: session.session.token }],
      update: { expiresAt: previousExpiry },
    });

    const refreshedSession = await testInstance.auth.api.getSession({
      headers: signIn.headers,
      query: { disableCookieCache: true },
    });

    expect(refreshedSession?.session.expiresAt.getTime()).toBeGreaterThan(
      previousExpiry.getTime(),
    );
  });

  it("revokes the current session on logout", async () => {
    const fixture = await provisionFixture();

    await testInstance.runWithUser(fixture.email, password, async (headers) => {
      expect(
        await testInstance.auth.api.getSession({
          headers,
          query: { disableCookieCache: true, disableRefresh: true },
        }),
      ).not.toBeNull();

      const signOut = await testInstance.client.signOut();
      expect(signOut.error).toBeNull();
      await expect(
        testInstance.auth.api.getSession({
          headers,
          query: { disableCookieCache: true, disableRefresh: true },
        }),
      ).resolves.toBeNull();
    });
  });
});
