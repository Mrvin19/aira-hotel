import { afterEach, describe, expect, it, vi } from "vitest";
import { parseClientEnv } from "./client";
import { parseMidtransEnv } from "./external";
import { getMidtransEnv, parseServerEnv } from "./server";

afterEach(() => {
  vi.unstubAllEnvs();
});

const validServerEnv = {
  DATABASE_URL: "mysql://local-user:local-password@127.0.0.1:3306/aira_hotel",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("environment validation", () => {
  it("accepts valid server settings without exposing other variables", () => {
    expect(
      parseServerEnv({
        ...validServerEnv,
        NEXT_PUBLIC_DATABASE_URL: "must-not-be-read",
      }),
    ).toEqual(validServerEnv);
  });

  it("rejects a non-MySQL URL and an undersized auth secret", () => {
    expect(() =>
      parseServerEnv({
        ...validServerEnv,
        DATABASE_URL: "postgresql://localhost/aira_hotel",
        BETTER_AUTH_SECRET: "short",
      }),
    ).toThrow();
  });

  it("validates browser settings separately", () => {
    expect(
      parseClientEnv({ NEXT_PUBLIC_APP_URL: "http://localhost:3000" }),
    ).toEqual({ NEXT_PUBLIC_APP_URL: "http://localhost:3000" });
    expect(() => parseClientEnv({})).toThrow();
  });

  it("requires Midtrans keys as a pair when provider configuration is supplied", () => {
    expect(parseMidtransEnv({})).toEqual({
      MIDTRANS_SERVER_KEY: undefined,
      MIDTRANS_CLIENT_KEY: undefined,
      MIDTRANS_IS_PRODUCTION: undefined,
    });
    expect(() =>
      parseMidtransEnv({ MIDTRANS_SERVER_KEY: "placeholder-only" }),
    ).toThrow();
  });

  it("rejects an invalid Midtrans mode instead of silently selecting sandbox", () => {
    vi.stubEnv("MIDTRANS_SERVER_KEY", "integration-test-key");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "prod");
    expect(() => getMidtransEnv()).toThrow();
  });
});
