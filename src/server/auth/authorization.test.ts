import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionMock, revokeSessionsMock, findUniqueMock } = vi.hoisted(() => ({
  getSessionMock: vi.fn(),
  revokeSessionsMock: vi.fn(),
  findUniqueMock: vi.fn(),
}));

vi.mock("@/server/auth", () => ({
  auth: {
    api: {
      getSession: getSessionMock,
      revokeSessions: revokeSessionsMock,
    },
  },
}));

vi.mock("@/server/db/client", () => ({
  prisma: {
    staffProfile: {
      findUnique: findUniqueMock,
    },
  },
}));

import {
  getCurrentStaff,
  requireAuthenticatedUser,
} from "./authorization";

describe("staff authorization after account deactivation", () => {
  let isActive: boolean;
  let sessionIsValid: boolean;

  beforeEach(() => {
    isActive = true;
    sessionIsValid = true;

    getSessionMock.mockReset().mockImplementation(async () =>
      sessionIsValid
        ? {
            user: {
              id: "staff-user-id",
              name: "Test Staff",
              email: "staff@example.test",
            },
            session: { id: "test-session" },
          }
        : null,
    );
    revokeSessionsMock.mockReset().mockImplementation(async () => {
      sessionIsValid = false;
    });
    findUniqueMock.mockReset().mockImplementation(async () => ({
      role: "ADMIN",
      isActive,
    }));
  });

  it("rejects a protected request and revokes an existing session after deactivation", async () => {
    const requestHeaders = new Headers();

    await expect(requireAuthenticatedUser(requestHeaders)).resolves.toMatchObject({
      userId: "staff-user-id",
      role: "ADMIN",
    });

    isActive = false;

    await expect(
      requireAuthenticatedUser(requestHeaders),
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(revokeSessionsMock).toHaveBeenCalledOnce();
    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { userId: "staff-user-id" },
      select: { role: true, isActive: true },
    });
    await expect(getCurrentStaff(requestHeaders)).resolves.toBeNull();
  });
});
