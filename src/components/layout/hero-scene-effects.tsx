"use client";

import { useEffect } from "react";

export function HeroSceneEffects() {
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(
      "[aria-labelledby='home-title']",
    );
    const visual = hero?.querySelector<HTMLElement>("[data-hero-visual]");
    if (!hero || !visual) return;
    const heroElement: HTMLElement = hero;
    const visualElement: HTMLElement = visual;

    const supportsFinePointer = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    );
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    if (!supportsFinePointer.matches || reduceMotion.matches) return;

    let frame = 0;
    let shiftX = 0;
    let shiftY = 0;

    function move(event: PointerEvent) {
      const bounds = heroElement.getBoundingClientRect();
      shiftX = ((event.clientX - bounds.left) / bounds.width - 0.5) * -8;
      shiftY = ((event.clientY - bounds.top) / bounds.height - 0.5) * -5;
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        visualElement.style.setProperty("--hero-shift-x", `${shiftX}px`);
        visualElement.style.setProperty("--hero-shift-y", `${shiftY}px`);
        frame = 0;
      });
    }

    function reset() {
      visualElement.style.removeProperty("--hero-shift-x");
      visualElement.style.removeProperty("--hero-shift-y");
    }

    heroElement.addEventListener("pointermove", move, { passive: true });
    heroElement.addEventListener("pointerleave", reset);

    return () => {
      heroElement.removeEventListener("pointermove", move);
      heroElement.removeEventListener("pointerleave", reset);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div aria-hidden="true" className="hero-atmosphere">
      <span className="hero-atmosphere__cloud" />
      <svg
        className="hero-atmosphere__birds"
        fill="none"
        viewBox="0 0 120 44"
      >
        <path d="M4 23c7-8 13-8 20 0 7-8 13-8 20 0" />
        <path d="M49 13c6-7 11-7 17 0 6-7 11-7 17 0" />
        <path d="M76 31c5-6 10-6 15 0 5-6 10-6 15 0" />
      </svg>
    </div>
  );
}
