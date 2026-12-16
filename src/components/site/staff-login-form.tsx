"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function StaffLoginForm() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setErrorMessage("");
    setIsPending(true);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");

    try {
      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        setErrorMessage("Sign-in failed. Check your credentials or contact an administrator.");
        return;
      }

      router.replace("/staff");
      router.refresh();
    } catch {
      setErrorMessage("Sign-in is temporarily unavailable. Please try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form className="staff-login-form" onSubmit={signIn}>
      <label htmlFor="staff-email">Work email</label>
      <input
        autoComplete="username"
        className="staff-field"
        id="staff-email"
        name="email"
        required
        type="email"
      />

      <label htmlFor="staff-password">Password</label>
      <div className="staff-password-field">
        <input
          autoComplete="current-password"
          className="staff-field"
          id="staff-password"
          name="password"
          required
          type={isPasswordVisible ? "text" : "password"}
        />
        <button
          aria-label={
            isPasswordVisible
              ? "Hide password value"
              : "Show password value"
          }
          aria-pressed={isPasswordVisible}
          className="staff-password-toggle"
          onClick={() => setIsPasswordVisible((visible) => !visible)}
          type="button"
        >
          {isPasswordVisible ? "Hide" : "Show"}
        </button>
      </div>

      {errorMessage ? (
        <p className="staff-form-error" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <button
        aria-busy={isPending}
        className="staff-primary-button"
        disabled={isPending}
        type="submit"
      >
        {isPending ? (
          <>
            <span aria-hidden="true" className="staff-login-spinner" />
            <span aria-live="polite">Signing in…</span>
          </>
        ) : (
          "Sign in"
        )}
      </button>
      <p className="staff-login-note">
        Staff accounts are provisioned by an administrator. Public registration
        is not available.
      </p>
    </form>
  );
}
