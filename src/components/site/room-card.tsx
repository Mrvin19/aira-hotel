import Link from "next/link";
import {
  additionalBreakfastPolicy,
  formatRupiah,
  getBreakfastDescription,
  type RoomType,
} from "@/features/rooms/data";
import { hotelServices } from "@/features/hotel/content";
import { getRoomImage } from "@/features/hotel/image-assets";
import { PhotoFrame } from "./photo-placeholder";

export function RoomCard({
  room,
  preload = false,
}: {
  room: RoomType;
  preload?: boolean;
}) {
  return (
    <article className="room-card">
      <Link
        className="room-card__visual-link"
        href={`/rooms/${room.slug}`}
        aria-label={`View ${room.name} room details`}
      >
        <PhotoFrame
          label={`${room.name} Room concept`}
          scene={room.scene}
          photo={getRoomImage(room.slug)}
          preload={preload}
          sizes="(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 38vw"
        />
      </Link>
      <div className="room-card__body">
        <div className="room-card__heading">
          <div>
            <p className="eyebrow">Room type</p>
            <h3>{room.name}</h3>
          </div>
          <p className="room-card__price">
            {formatRupiah(room.pricePerNight)}
            <span> / night</span>
          </p>
        </div>
        <p className="room-card__summary">{room.summary}</p>
        <dl className="room-card__facts">
          <div>
            <dt>Guests</dt>
            <dd>Up to {room.maxGuests}</dd>
          </div>
          <div>
            <dt>Breakfast</dt>
            <dd>{getBreakfastDescription(room)}</dd>
          </div>
        </dl>
        <p className="room-card__hotel-services">
          Hotel services: {hotelServices.join(" · ")}
        </p>
        <p className="room-card__breakfast-note">{additionalBreakfastPolicy}</p>
        <Link className="text-link" href={`/rooms/${room.slug}`}>
          Discover this room <span aria-hidden="true">-&gt;</span>
        </Link>
      </div>
    </article>
  );
}
