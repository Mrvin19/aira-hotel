import { getAuthEnv } from "@/lib/env/server";
import { safeErrorSummary } from "@/lib/utils/safe-error-summary";
import { AuthorizationError, requirePermission } from "@/server/auth/authorization";
import { readJsonBody } from "@/server/http/read-json-body";
import { staffProvisionSchema } from "@/features/staff/validation";
import {
  provisionStaffAccount,
  StaffEmailAlreadyExistsError,
} from "@/server/staff/provision";

function isTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }

  return origin === new URL(getAuthEnv().BETTER_AUTH_URL).origin;
}

export async function POST(request: Request) {
  if (!isTrustedOrigin(request)) {
    return Response.json({ message: "Request origin is not allowed." }, { status: 403 });
  }

  try {
    const principal = await requirePermission("staff.manage", request.headers);
    const body = await readJsonBody(request);
    if (!body.success) {
      return Response.json({ message: "Invalid request body." }, { status: body.status });
    }

    const parsedInput = staffProvisionSchema.safeParse(body.value);
    if (!parsedInput.success) {
      return Response.json(
        {
          message: "Check the staff account details and try again.",
          errors: parsedInput.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    await provisionStaffAccount(principal.userId, parsedInput.data);
    return Response.json({ message: "Staff account created." }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return Response.json(
        {
          message:
            error.statusCode === 401
              ? "Please sign in with an authorized staff account."
              : "You are not allowed to perform this action.",
        },
        { status: error.statusCode },
      );
    }

    if (error instanceof StaffEmailAlreadyExistsError) {
      return Response.json(
        { message: "An account with this email already exists." },
        { status: 409 },
      );
    }

    console.error("Staff provisioning failed:", safeErrorSummary(error));
    return Response.json(
      { message: "The staff account could not be created." },
      { status: 500 },
    );
  }
}
