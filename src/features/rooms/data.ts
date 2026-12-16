export type RoomType = {
  slug: string;
  name: string;
  summary: string;
  description: string;
  pricePerNight: number;
  maxGuests: number;
  roomCount: number;
  breakfastIncludedFor: 0 | 2;
  scene: string;
};

export const roomTypes: readonly RoomType[] = [
  {
    slug: "superior",
    name: "Superior",
    summary: "A welcoming room for a well-balanced city stay.",
    description:
      "A thoughtful place to return to after time spent discovering Bandung. The Superior is designed for up to two guests.",
    pricePerNight: 550_000,
    maxGuests: 2,
    roomCount: 20,
    breakfastIncludedFor: 0,
    scene: "superior",
  },
  {
    slug: "deluxe",
    name: "Deluxe",
    summary: "A little more room to settle in and unwind.",
    description:
      "A comfortable retreat for couples, small families, or friends travelling together, with space for up to three guests.",
    pricePerNight: 750_000,
    maxGuests: 3,
    roomCount: 18,
    breakfastIncludedFor: 2,
    scene: "deluxe",
  },
  {
    slug: "executive",
    name: "Executive",
    summary: "A composed stay for workdays and time away.",
    description:
      "A considered room for focused days and restorative evenings, welcoming up to three guests.",
    pricePerNight: 1_000_000,
    maxGuests: 3,
    roomCount: 12,
    breakfastIncludedFor: 2,
    scene: "executive",
  },
  {
    slug: "junior-suite",
    name: "Junior Suite",
    summary: "More space to find your own rhythm.",
    description:
      "A more generous setting for families and longer stays, designed to welcome up to four guests.",
    pricePerNight: 1_500_000,
    maxGuests: 4,
    roomCount: 10,
    breakfastIncludedFor: 2,
    scene: "suite",
  },
];

export const additionalBreakfastPolicy =
  "Additional breakfast is charged per person, per day; the price will be announced.";

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  return rupiahFormatter.format(amount);
}

export function getBreakfastDescription(room: RoomType): string {
  return room.breakfastIncludedFor === 0
    ? "Room Only. Breakfast is not included."
    : `Breakfast included for ${room.breakfastIncludedFor} guests per room, per night.`;
}

export function getRoomBySlug(slug: string): RoomType | undefined {
  return roomTypes.find((room) => room.slug === slug);
}
