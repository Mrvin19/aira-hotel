import "dotenv/config";
import { safeErrorSummary } from "../src/lib/utils/safe-error-summary";

async function main() {
  const confirmation = process.env.AIRA_BOOTSTRAP_ADMIN_CONFIRM;
  const name = process.env.AIRA_BOOTSTRAP_ADMIN_NAME;
  const email = process.env.AIRA_BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.AIRA_BOOTSTRAP_ADMIN_PASSWORD;

  delete process.env.AIRA_BOOTSTRAP_ADMIN_CONFIRM;
  delete process.env.AIRA_BOOTSTRAP_ADMIN_NAME;
  delete process.env.AIRA_BOOTSTRAP_ADMIN_EMAIL;
  delete process.env.AIRA_BOOTSTRAP_ADMIN_PASSWORD;

  if (
    confirmation !== "CREATE_INITIAL_ADMIN" ||
    !name ||
    !email ||
    password === undefined
  ) {
    throw new Error(
      "Explicit confirmation and all AIRA_BOOTSTRAP_ADMIN values are required.",
    );
  }

  const [
    { bootstrapInitialAdmin },
    { prisma },
    { initialAdminBootstrapSchema },
  ] =
    await Promise.all([
      import("../src/server/staff/provision"),
      import("../src/server/db/client"),
      import("../src/features/staff/validation"),
    ]);

  try {
    const input = initialAdminBootstrapSchema.safeParse({
      name,
      email,
      password,
    });

    if (!input.success) {
      if (input.error.issues.some((issue) => issue.path[0] === "password")) {
        console.error("Password must be between 8 and 128 characters.");
        process.exitCode = 1;
        return;
      }

      throw new Error("Initial administrator details are invalid.");
    }

    await bootstrapInitialAdmin(input.data);

    console.log("The initial AIRA HOTEL administrator has been provisioned.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    "Initial administrator provisioning failed:",
    safeErrorSummary(error),
  );
  process.exitCode = 1;
});
