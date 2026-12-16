import { describe, expect, it } from "vitest";
import {
  getDatabaseConnectionOptions,
  getTestDatabaseConnectionOptions,
} from "./test-database";

const testUrl =
  "mysql://local-user:local-password@127.0.0.1:3306/aira_hotel_test";

describe("test database isolation", () => {
  it("requires TEST_DATABASE_URL instead of falling back to DATABASE_URL", () => {
    expect(() =>
      getDatabaseConnectionOptions({
        NODE_ENV: "test",
        DATABASE_URL:
          "mysql://dev-user:dev-password@127.0.0.1:3306/aira_hotel",
      }),
    ).toThrow(/TEST_DATABASE_URL is required/);
  });

  it("rejects the development database without exposing connection details", () => {
    const developmentUrl =
      "mysql://private-user:private-password@127.0.0.1:3306/aira_hotel";

    try {
      getTestDatabaseConnectionOptions(developmentUrl);
      throw new Error("Expected the development database to be rejected.");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(/prohibited/);
      expect((error as Error).message).not.toContain("private-user");
      expect((error as Error).message).not.toContain("private-password");
    }
  });

  it("rejects remote hosts and other database names", () => {
    expect(() =>
      getTestDatabaseConnectionOptions(
        "mysql://user:password@db.example.com:3306/aira_hotel_test",
      ),
    ).toThrow(/local MySQL host/);
    expect(() =>
      getTestDatabaseConnectionOptions(
        "mysql://user:password@127.0.0.1:3306/other_database",
      ),
    ).toThrow(/aira_hotel_test/);
  });

  it("accepts only the dedicated local test database", () => {
    expect(getTestDatabaseConnectionOptions(testUrl)).toMatchObject({
      host: "127.0.0.1",
      port: 3306,
      user: "local-user",
      database: "aira_hotel_test",
    });
  });

  it("rejects query options that could alter the connection target", () => {
    expect(() =>
      getTestDatabaseConnectionOptions(`${testUrl}?database=aira_hotel`),
    ).toThrow(/query or fragment/);
  });
});
