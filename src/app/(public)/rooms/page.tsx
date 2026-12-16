import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/site/page-intro";
import { RoomCard } from "@/components/site/room-card";
import { roomTypes } from "@/features/rooms/data";

export const metadata: Metadata = {
  title: "Rooms",
  description:
    "Explore Superior, Deluxe, Executive, and Junior Suite room types at AIRA HOTEL.",
};

const totalRooms = roomTypes.reduce((total, room) => total + room.roomCount, 0);

export default function RoomsPage() {
  return (
    <>
      <PageIntro
        eyebrow="The rooms"
        title="Find the room that fits your stay."
        description="Four room categories with clear capacity, nightly pricing, and breakfast benefits. Choose dates in the booking flow to check live availability."
      />
      <section className="section-block section-block--soft">
        <div className="content-container">
          <p className="asset-note">
            AIRA HOTEL has {totalRooms} rooms across these four categories.
            Availability is not checked on this page.
          </p>
          <div className="room-grid">
            {roomTypes.map((room) => (
              <RoomCard key={room.slug} room={room} />
            ))}
          </div>
          <div className="section-action">
            <Link className="button button-primary" href="/#booking">
              Plan your stay
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
