export const TEST_DATABASE_NAME = "aira_hotel_test";

const allowedTestDatabaseHosts = new Set(["localhost", "127.0.0.1", "::1"]);

export interface MysqlConnectionOptions {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

function parseMysqlUrl(value: string): MysqlConnectionOptions {
  const url = new URL(value);
  let database: string;
  let user: string;
  let password: string;

  try {
    database = decodeURIComponent(url.pathname.slice(1));
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
  } catch {
    throw new Error("The MySQL connection URL contains invalid encoding.");
  }

  return {
    host: url.hostname.replace(/^\[|\]$/g, "").toLowerCase(),
    port: url.port ? Number(url.port) : 3306,
    user,
    password,
    database,
  };
}

export function getTestDatabaseConnectionOptions(
  value: string | undefined,
): MysqlConnectionOptions {
  if (!value) {
    throw new Error(
      "TEST_DATABASE_URL is required; configure a local MySQL database named aira_hotel_test.",
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("TEST_DATABASE_URL must be a valid MySQL URL.");
  }

  if (url.protocol !== "mysql:") {
    throw new Error("TEST_DATABASE_URL must use the mysql: protocol.");
  }

  const connection = parseMysqlUrl(value);
  if (!allowedTestDatabaseHosts.has(connection.host)) {
    throw new Error("TEST_DATABASE_URL must use a local MySQL host.");
  }

  if (!connection.user) {
    throw new Error("TEST_DATABASE_URL must include a MySQL username.");
  }

  if (url.search || url.hash) {
    throw new Error("TEST_DATABASE_URL must not include query or fragment options.");
  }

  if (connection.database.toLowerCase() === "aira_hotel") {
    throw new Error("Integration tests are prohibited from using the development database.");
  }

  if (connection.database !== TEST_DATABASE_NAME) {
    throw new Error(`TEST_DATABASE_URL must target ${TEST_DATABASE_NAME}.`);
  }

  return connection;
}

export function getDatabaseConnectionOptions(
  env: {
    NODE_ENV?: string;
    AIRA_TEST_DATABASE_MODE?: string;
    DATABASE_URL?: string;
    TEST_DATABASE_URL?: string;
  },
): MysqlConnectionOptions {
  if (env.NODE_ENV === "test" || env.AIRA_TEST_DATABASE_MODE === "1") {
    return getTestDatabaseConnectionOptions(env.TEST_DATABASE_URL);
  }

  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required.");
  }

  let url: URL;
  try {
    url = new URL(env.DATABASE_URL);
  } catch {
    throw new Error("DATABASE_URL must be a valid MySQL URL.");
  }

  if (url.protocol !== "mysql:") {
    throw new Error("DATABASE_URL must use the mysql: protocol.");
  }

  const connection = parseMysqlUrl(env.DATABASE_URL);
  if (!connection.database) {
    throw new Error("DATABASE_URL must include a database name.");
  }

  return connection;
}

export function activateTestDatabase(
  env: NodeJS.ProcessEnv = process.env,
): MysqlConnectionOptions {
  const connection = getTestDatabaseConnectionOptions(env.TEST_DATABASE_URL);
  env.AIRA_TEST_DATABASE_MODE = "1";
  return connection;
}
