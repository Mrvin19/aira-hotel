"use client";

import { useEffect, useRef } from "react";

export function PublicPointer() {
  const pointerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const pointer = pointerRef.current;
    const supportsFinePointer = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    );
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    if (!pointer || !supportsFinePointer.matches || reduceMotion.matches) {
      return;
    }
    const element = pointer;

    let frame = 0;
    let x = 0;
    let y = 0;
    let activeTarget: Element | null = null;

    function move(event: PointerEvent) {
      const eventTarget =
        event.target instanceof Element ? event.target : null;
      if (
        eventTarget?.closest(
          "input, textarea, select, [contenteditable='true']",
        )
      ) {
        hide();
        return;
      }

      x = event.clientX;
      y = event.clientY;
      const nextTarget = eventTarget?.closest(
        "a, button, [role='button'], [data-magnetic]",
      ) ?? null;
      if (nextTarget !== activeTarget) {
        activeTarget = nextTarget;
        element.classList.toggle("is-interactive", Boolean(activeTarget));
      }
      if (frame) return;

      frame = window.requestAnimationFrame(() => {
        let targetX = x;
        let targetY = y;
        if (activeTarget) {
          const bounds = activeTarget.getBoundingClientRect();
          targetX += (bounds.left + bounds.width / 2 - x) * 0.12;
          targetY += (bounds.top + bounds.height / 2 - y) * 0.12;
        }
        element.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        element.classList.add("is-visible");
        frame = 0;
      });
    }

    function hide() {
      activeTarget = null;
      element.classList.remove("is-visible", "is-interactive");
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("blur", hide);
    document.addEventListener("mouseleave", hide);

    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("blur", hide);
      document.removeEventListener("mouseleave", hide);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <span aria-hidden="true" className="public-pointer" ref={pointerRef}>
      <span className="public-pointer__ring" />
      <span className="public-pointer__dot" />
    </span>
  );
}
