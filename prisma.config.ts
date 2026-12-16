import { config as loadDotenv } from "dotenv";
import { defineConfig } from "prisma/config";
import { getTestDatabaseConnectionOptions } from "./src/server/db/test-database";

const testDatabaseMode =
  process.env.NODE_ENV === "test" ||
  process.env.AIRA_TEST_DATABASE_MODE === "1";
let databaseUrl: string | undefined;

if (testDatabaseMode) {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error(
      "TEST_DATABASE_URL is required; configure a local MySQL database named aira_hotel_test.",
    );
  }
  getTestDatabaseConnectionOptions(testDatabaseUrl);
  databaseUrl = testDatabaseUrl;
} else {
  loadDotenv();
  databaseUrl = process.env.DATABASE_URL;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  ...(databaseUrl ? { datasource: { url: databaseUrl } } : {}),
});
