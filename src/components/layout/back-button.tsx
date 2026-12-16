"use client";

import { useRouter } from "next/navigation";
import { hasInternalRouteToReturnTo } from "./internal-route-history";

interface BackButtonProps {
  fallback: string;
  label?: string;
  className?: string;
}

export function BackButton({
  fallback,
  label = "Kembali",
  className,
}: BackButtonProps) {
  const router = useRouter();

  return (
    <button
      aria-label={label}
      className={`back-button${className ? ` ${className}` : ""}`}
      onClick={() => {
        if (hasInternalRouteToReturnTo(window.location.pathname)) {
          router.back();
          return;
        }

        router.push(fallback);
      }}
      type="button"
    >
      <svg
        aria-hidden="true"
        fill="none"
        height="18"
        viewBox="0 0 24 24"
        width="18"
      >
        <path
          d="M19 12H5m0 0 6 6m-6-6 6-6"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}
