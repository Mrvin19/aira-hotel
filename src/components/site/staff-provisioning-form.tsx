"use client";

import { useState, type FormEvent } from "react";
import { STAFF_ROLES } from "@/features/staff/roles";

export function StaffProvisioningForm() {
  const [isPending, setIsPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [hasError, setHasError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback("");
    setHasError(false);
    setIsPending(true);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = {
      name: String(formData.get("name") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      role: String(formData.get("role") ?? ""),
      isActive: formData.get("isActive") === "true",
    };

    try {
      const response = await fetch("/api/staff/provision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { message?: string };

      if (!response.ok) {
        setHasError(true);
        setFeedback(result.message ?? "The staff account could not be created.");
        return;
      }

      form.reset();
      setFeedback(
        "Staff account created. The password cannot be viewed again.",
      );
    } catch {
      setHasError(true);
      setFeedback("The request could not be completed. Please try again.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <form className="staff-provision-form" onSubmit={submit}>
      <div className="staff-provision-grid">
        <div>
          <label htmlFor="staff-name">Staff name</label>
          <input
            className="staff-field"
            autoComplete="name"
            id="staff-name"
            maxLength={100}
            minLength={2}
            name="name"
            required
          />
        </div>
        <div>
          <label htmlFor="staff-provision-email">Work email</label>
          <input
            className="staff-field"
            autoComplete="email"
            id="staff-provision-email"
            name="email"
            required
            type="email"
          />
        </div>
        <div>
          <label htmlFor="staff-provision-password">Initial password</label>
          <input
            className="staff-field"
            autoComplete="new-password"
            id="staff-provision-password"
            maxLength={128}
            minLength={12}
            name="password"
            required
            type="password"
          />
        </div>
        <div>
          <label htmlFor="staff-role">Staff role</label>
          <select className="staff-field" id="staff-role" name="role" required>
            {STAFF_ROLES.map((role) => (
              <option key={role} value={role}>
                {role.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="staff-status">Account status</label>
          <select
            className="staff-field"
            defaultValue="true"
            id="staff-status"
            name="isActive"
            required
          >
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>

      {feedback ? (
        <p className={hasError ? "staff-form-error" : ""} role="status">
          {feedback}
        </p>
      ) : null}
      <button
        className="staff-primary-button"
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Creating account…" : "Create staff account"}
      </button>
    </form>
  );
}
