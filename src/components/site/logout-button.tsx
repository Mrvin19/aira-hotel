"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function logOut() {
    setIsPending(true);
    setHasError(false);

    try {
      const result = await authClient.signOut();
      if (result.error) {
        setHasError(true);
        return;
      }

      router.replace("/staff/login");
      router.refresh();
    } catch {
      setHasError(true);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="staff-logout">
      <button
        className="staff-secondary-button"
        disabled={isPending}
        onClick={logOut}
        type="button"
      >
        {isPending ? "Signing out…" : "Sign out"}
      </button>
      {hasError ? (
        <p className="staff-inline-error" role="status">
          Sign out failed. Please try again.
        </p>
      ) : null}
    </div>
  );
}
