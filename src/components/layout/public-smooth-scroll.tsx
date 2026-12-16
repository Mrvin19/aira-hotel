"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const excludedPaths = ["/booking", "/kiosk"];

export function PublicSmoothScroll() {
  const pathname = usePathname();

  useEffect(() => {
    const isExcluded = excludedPaths.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    );
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (isExcluded || reduceMotion) return;

    const lenis = new Lenis({
      anchors: true,
      autoRaf: true,
      lerp: 0.1,
      smoothWheel: true,
      syncTouch: false,
    });

    return () => lenis.destroy();
  }, [pathname]);

  return null;
}
