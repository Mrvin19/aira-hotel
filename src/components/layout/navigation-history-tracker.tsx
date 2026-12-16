"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  initializeInternalRouteHistory,
  recordInternalHistoryTraversal,
  recordInternalRoute,
} from "./internal-route-history";

export function NavigationHistoryTracker() {
  const pathname = usePathname();
  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      initializeInternalRouteHistory(pathname);
      initialized.current = true;
      return;
    }

    recordInternalRoute(pathname);
  }, [pathname]);

  useEffect(() => {
    function handlePopState() {
      recordInternalHistoryTraversal(window.location.pathname);
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return null;
}
