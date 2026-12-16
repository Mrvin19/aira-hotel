import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requirePermissionMock, prismaMock, AuthorizationErrorMock } =
  vi.hoisted(() => {
    class AuthorizationErrorMock extends Error {
      constructor(readonly statusCode: 401 | 403, message: string) {
        super(message);
        this.name = "AuthorizationError";
      }
    }
    return {
      requirePermissionMock: vi.fn(),
      prismaMock: {
        reservation: { findUnique: vi.fn() },
        $transaction: vi.fn(),
      },
      AuthorizationErrorMock,
    };
  });

vi.mock("@/server/auth/authorization", () => ({
  AuthorizationError: AuthorizationErrorMock,
  requirePermission: requirePermissionMock,
}));

vi.mock("@/server/db/client", () => ({ prisma: prismaMock }));

import { POST } from "./route";

function request(body: unknown) {
  return new Request("http://localhost:3000/api/staff/payments/refunds", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("refund request route", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
    requirePermissionMock.mockReset();
    prismaMock.reservation.findUnique.mockReset();
    prismaMock.$transaction.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("denies Front Desk unless Admin refund permission is granted", async () => {
    requirePermissionMock.mockRejectedValueOnce(
      new AuthorizationErrorMock(403, "Insufficient permission."),
    );
    const response = await POST(request({
      reference: "AIRA1234567890",
      amount: 550000,
      reason: "Operator approved request",
    }));
    expect(response.status).toBe(403);
  });

  it("records only a manual request and never executes a refund", async () => {
    requirePermissionMock.mockResolvedValue({
      userId: "admin-user",
      role: "ADMIN",
    });
    prismaMock.reservation.findUnique.mockResolvedValue({
      id: "reservation-id",
      totalAmount: 550000n,
      payment: { id: "payment-id", status: "PAID", grossAmount: 550000n },
    });
    prismaMock.$transaction.mockImplementation(async (operation: (tx: unknown) => Promise<unknown>) =>
      operation({
        refund: { create: vi.fn().mockResolvedValue({ id: "refund-id" }) },
        payment: { update: vi.fn().mockResolvedValue({ id: "payment-id" }) },
        paymentAuditLog: { create: vi.fn().mockResolvedValue({ id: "audit-id" }) },
      }),
    );

    const response = await POST(request({
      reference: "AIRA1234567890",
      amount: 550000,
      reason: "Operator approved request",
    }));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      message: expect.stringContaining("No financial refund was executed"),
    });
  });
});
