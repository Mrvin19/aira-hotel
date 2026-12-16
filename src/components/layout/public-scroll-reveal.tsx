"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const excludedPaths = ["/booking", "/kiosk"];
const revealTargets =
  ".section-block, .page-intro, .room-detail, .facility-list, .photo-grid, .contact-grid, .public-footer__top, .public-footer__bottom, [data-scroll-reveal]";

export function PublicScrollReveal() {
  const pathname = usePathname();

  useEffect(() => {
    const isExcluded = excludedPaths.some(
      (path) => pathname === path || pathname.startsWith(`${path}/`),
    );
    if (
      isExcluded ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      return;
    }

    const targets = document.querySelectorAll<HTMLElement>(revealTargets);
    if (!targets.length) return;

    document.documentElement.classList.add("has-scroll-reveal");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.04 },
    );

    targets.forEach((target) => {
      target.classList.remove("is-revealed");
      observer.observe(target);
    });

    return () => {
      observer.disconnect();
      document.documentElement.classList.remove("has-scroll-reveal");
    };
  }, [pathname]);

  return null;
}
