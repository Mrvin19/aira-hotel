export type HotelImageAsset = {
  src: `/images/aira/${string}.webp`;
  alt: string;
  objectPosition?: string;
};

export const hotelImages = {
  exteriorDay: {
    src: "/images/aira/hotel-exterior-day.webp",
    alt: "AI-generated AIRA HOTEL exterior concept with a landscaped entrance and hills.",
    objectPosition: "68% center",
  },
  exteriorNight: {
    src: "/images/aira/hotel-exterior-night.webp",
    alt: "Separate AI-generated nighttime hotel exterior concept.",
  },
  lobby: {
    src: "/images/aira/hotel-lobby.webp",
    alt: "AI-generated hotel lobby concept with a reception desk and lounge seating.",
  },
  reception: {
    src: "/images/aira/hotel-reception.webp",
    alt: "AI-generated reception concept with a stone counter and lounge chairs.",
  },
  roomSuperior: {
    src: "/images/aira/room-superior.webp",
    alt: "AI-generated Superior room concept with a bed, window, and seating area.",
  },
  roomDeluxe: {
    src: "/images/aira/room-deluxe.webp",
    alt: "AI-generated Deluxe room concept with a bed and lounge chair.",
  },
  roomExecutive: {
    src: "/images/aira/room-executive.webp",
    alt: "AI-generated Executive room concept with a work desk and chair.",
  },
  roomJuniorSuite: {
    src: "/images/aira/room-junior-suite.webp",
    alt: "AI-generated Junior Suite concept with a bed and separate lounge seating.",
  },
  bathroom: {
    src: "/images/aira/hotel-bathroom.webp",
    alt: "AI-generated bathroom concept with a double vanity and walk-in shower.",
  },
  breakfast: {
    src: "/images/aira/hotel-breakfast.webp",
    alt: "AI-generated breakfast setting with pastries, fruit, coffee, and table service.",
  },
  diningArea: {
    src: "/images/aira/hotel-dining-area.webp",
    alt: "AI-generated dining area concept with tables and lounge seating.",
  },
  interiorDetail: {
    src: "/images/aira/hotel-interior-detail.webp",
    alt: "AI-generated bedroom detail with bedside styling, linens, and warm lighting.",
  },
  swimmingPool: {
    src: "/images/aira/swimming-pool.webp",
    alt: "AIRA HOTEL swimming pool concept with landscaped poolside seating.",
  },
  fitnessCenter: {
    src: "/images/aira/fitness-center.webp",
    alt: "AIRA HOTEL fitness center concept with modern exercise equipment.",
  },
} satisfies Record<string, HotelImageAsset>;

const roomImages: Partial<Record<string, HotelImageAsset>> = {
  superior: hotelImages.roomSuperior,
  deluxe: hotelImages.roomDeluxe,
  executive: hotelImages.roomExecutive,
  "junior-suite": hotelImages.roomJuniorSuite,
};

export function getRoomImage(slug: string): HotelImageAsset | undefined {
  return roomImages[slug];
}
