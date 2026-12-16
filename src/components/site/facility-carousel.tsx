"use client";

import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { PhotoFrame } from "@/components/site/photo-placeholder";
import type { hotelFacilities } from "@/features/hotel/content";

type Facility = (typeof hotelFacilities)[number];

export function FacilityCarousel({
  facilities,
}: {
  facilities: readonly Facility[];
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; scrollLeft: number } | null>(
    null,
  );
  const [isDragging, setIsDragging] = useState(false);

  function scrollByPage(direction: -1 | 1) {
    const track = trackRef.current;
    if (!track) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    track.scrollBy({
      left: track.clientWidth * 0.8 * direction,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0 || !trackRef.current) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      scrollLeft: trackRef.current.scrollLeft,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !trackRef.current) return;
    trackRef.current.scrollLeft = drag.scrollLeft - (event.clientX - drag.startX);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    scrollByPage(event.key === "ArrowRight" ? 1 : -1);
  }

  return (
    <div className="facility-carousel">
      <div className="facility-carousel__controls" aria-label="Facility carousel controls">
        <button
          aria-controls="facility-carousel-track"
          aria-label="Previous facilities"
          className="facility-carousel__arrow"
          onClick={() => scrollByPage(-1)}
          type="button"
        >
          <span aria-hidden="true">←</span>
        </button>
        <button
          aria-controls="facility-carousel-track"
          aria-label="Next facilities"
          className="facility-carousel__arrow"
          onClick={() => scrollByPage(1)}
          type="button"
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <div
        aria-label="AIRA HOTEL facilities"
        className={`facility-carousel__track${isDragging ? " is-dragging" : ""}`}
        id="facility-carousel-track"
        onLostPointerCapture={endDrag}
        onKeyDown={handleKeyDown}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerCancel={endDrag}
        onPointerUp={endDrag}
        ref={trackRef}
        role="region"
        tabIndex={0}
      >
        {facilities.map((facility) => (
          <article
            className="facility-carousel__card"
            data-facility={facility.slug}
            key={facility.slug}
          >
            <div className="facility-carousel__visual">
              <PhotoFrame
                label={facility.name}
                scene={facility.scene}
                ratio="wide"
                photo={facility.photo}
                sizes="(max-width: 640px) 84vw, (max-width: 1024px) 56vw, 36vw"
              />
              {facility.slug === "swimming-pool" ? (
                <span className="facility-water-shimmer" />
              ) : null}
            </div>
            <div className="facility-carousel__copy">
              <h3>{facility.name}</h3>
              <p>{facility.description}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
