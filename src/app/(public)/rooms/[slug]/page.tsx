import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/layout/back-button";
import { PageIntro } from "@/components/site/page-intro";
import { PhotoFrame } from "@/components/site/photo-placeholder";
import { getRoomImage } from "@/features/hotel/image-assets";
import {
  additionalBreakfastPolicy,
  formatRupiah,
  getBreakfastDescription,
  getRoomBySlug,
  roomTypes,
} from "@/features/rooms/data";
import { hotelServices } from "@/features/hotel/content";

type RoomPageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return roomTypes.map((room) => ({ slug: room.slug }));
}

export async function generateMetadata({
  params,
}: RoomPageProps): Promise<Metadata> {
  const { slug } = await params;
  const room = getRoomBySlug(slug);

  return {
    title: room ? `${room.name} Room` : "Room",
    description: room?.summary ?? "Explore room details at AIRA HOTEL.",
  };
}

export default async function RoomDetailPage({ params }: RoomPageProps) {
  const { slug } = await params;
  const room = getRoomBySlug(slug);

  if (!room) {
    notFound();
  }

  return (
    <>
      <div className="content-container room-detail-back">
        <BackButton fallback="/rooms" />
      </div>
      <PageIntro
        eyebrow="Room details"
        title={room.name}
        description={room.summary}
      />
      <section className="section-block section-block--soft">
        <div className="room-detail">
          <div className="room-detail__hero">
            <PhotoFrame
              label={`${room.name} room concept`}
              scene={room.scene}
              ratio="wide"
              photo={getRoomImage(room.slug)}
              preload
              sizes="(max-width: 760px) 100vw, 50vw"
            />
            <div>
              <p className="eyebrow">AIRA HOTEL · Bandung</p>
              <h2 className="room-detail__section-title">
                Details for your stay
              </h2>
              <p className="room-detail__description">{room.description}</p>
              <p className="room-detail__price">
                {formatRupiah(room.pricePerNight)}
                <span> / room per night</span>
              </p>
              <dl className="room-detail__facts">
                <div>
                  <dt>Maximum capacity</dt>
                  <dd>{room.maxGuests} guests</dd>
                </div>
                <div>
                  <dt>Breakfast</dt>
                  <dd>{getBreakfastDescription(room)}</dd>
                </div>
                <div>
                  <dt>Room category size</dt>
                  <dd>{room.roomCount} rooms</dd>
                </div>
              </dl>
              <p className="asset-note">
                {additionalBreakfastPolicy} This AI-generated room concept
                illustrates the category and does not confirm specific
                in-room amenities. Amenities will be listed after approved
                room specifications are available.
              </p>
              <Link className="button button-primary" href="/#booking">
                Book Your Stay
              </Link>
            </div>
          </div>
          <div className="room-detail__policies">
            <article>
              <h2>Check-in</h2>
              <p>From 14:00 WIB.</p>
            </article>
            <article>
              <h2>Check-out</h2>
              <p>By 12:00 WIB.</p>
            </article>
            <article>
              <h2>Early arrival</h2>
              <p>
                Early check-in is subject to staff approval and room
                availability.
              </p>
            </article>
            <article>
              <h2>Late departure</h2>
              <p>
                Late check-out is subject to staff approval and room
                availability.
              </p>
            </article>
          </div>
          <div className="room-detail__services">
            <h2 className="visually-hidden">Hotel-wide services</h2>
            <p className="eyebrow">Across the hotel</p>
            <ul className="services-band" aria-label="Hotel-wide services">
              {hotelServices.map((service) => (
                <li key={service}>{service}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
