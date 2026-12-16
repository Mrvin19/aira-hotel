function hasStringCode(error: unknown): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  );
}

export function safeErrorSummary(error: unknown): string {
  const name =
    error instanceof Error && /^[A-Za-z][A-Za-z0-9_]*$/.test(error.name)
      ? error.name
      : "UnknownError";

  if (!hasStringCode(error) || !/^[A-Z0-9_]{2,32}$/.test(error.code)) {
    return name;
  }

  return `${name} (${error.code})`;
}
