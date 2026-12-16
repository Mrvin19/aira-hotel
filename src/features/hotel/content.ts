import { hotelImages } from "./image-assets";

type HotelFacility = {
  slug: string;
  name: string;
  description: string;
  scene: string;
  photo?: (typeof hotelImages)[keyof typeof hotelImages];
};

type PhotographyAsset = {
  label: string;
  scene: string;
  ratio: "wide" | "square" | "portrait";
  photo?: (typeof hotelImages)[keyof typeof hotelImages];
};

export const hotelLocation = {
  city: "Bandung",
  region: "West Java",
  country: "Indonesia",
  label: "Bandung, West Java, Indonesia",
} as const;

export const hotelFacilities: readonly HotelFacility[] = [
  {
    slug: "swimming-pool",
    name: "Swimming Pool",
    description: "A considered pause in the rhythm of the city.",
    scene: "pool",
    photo: hotelImages.swimmingPool,
  },
  {
    slug: "restaurant-lounge",
    name: "Restaurant & Lounge",
    description: "A welcoming setting for meals and unhurried conversation.",
    scene: "restaurant",
    photo: hotelImages.diningArea,
  },
  {
    slug: "fitness-center",
    name: "Fitness Center",
    description: "Space to keep your routines in balance while away.",
    scene: "fitness",
    photo: hotelImages.fitnessCenter,
  },
] as const;

export const hotelServices = [
  "Free Wi-Fi",
  "Room Service",
  "24-hour Reception",
  "Laundry Service",
] as const;

export type GuestReview = {
  id: string;
  guestName: string;
  text: string;
  rating: number;
};

export type HotelPromotion = {
  id: string;
  title: string;
  description: string;
  code?: string;
};

export const photographyAssets: readonly PhotographyAsset[] = [
  {
    label: "Daytime exterior concept",
    scene: "exterior",
    ratio: "wide",
    photo: hotelImages.exteriorDay,
  },
  { label: "Lobby", scene: "lobby", ratio: "wide", photo: hotelImages.lobby },
  {
    label: "Superior Room",
    scene: "superior",
    ratio: "wide",
    photo: hotelImages.roomSuperior,
  },
  {
    label: "Deluxe Room",
    scene: "deluxe",
    ratio: "wide",
    photo: hotelImages.roomDeluxe,
  },
  {
    label: "Executive Room",
    scene: "executive",
    ratio: "wide",
    photo: hotelImages.roomExecutive,
  },
  {
    label: "Junior Suite",
    scene: "suite",
    ratio: "wide",
    photo: hotelImages.roomJuniorSuite,
  },
  {
    label: "Swimming Pool",
    scene: "pool",
    ratio: "wide",
    photo: hotelImages.swimmingPool,
  },
  {
    label: "Dining Area Concept",
    scene: "restaurant",
    ratio: "wide",
    photo: hotelImages.diningArea,
  },
  {
    label: "Reception Concept",
    scene: "reception",
    ratio: "wide",
    photo: hotelImages.reception,
  },
  {
    label: "Nighttime exterior concept",
    scene: "exterior-night",
    ratio: "wide",
    photo: hotelImages.exteriorNight,
  },
  {
    label: "Bathroom Concept",
    scene: "bathroom",
    ratio: "wide",
    photo: hotelImages.bathroom,
  },
  {
    label: "Breakfast Setting Concept",
    scene: "breakfast",
    ratio: "wide",
    photo: hotelImages.breakfast,
  },
  {
    label: "Interior Detail",
    scene: "details",
    ratio: "wide",
    photo: hotelImages.interiorDetail,
  },
  {
    label: "Fitness Center",
    scene: "fitness",
    ratio: "wide",
    photo: hotelImages.fitnessCenter,
  },
];

export const guestReviews: GuestReview[] = [];

export const activePromotions: HotelPromotion[] = [];
