import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { NavigationHistoryTracker } from "@/components/layout/navigation-history-tracker";
import "./globals.css";

const cormorantGaramond = Cormorant_Garamond({
  variable: "--font-cormorant-garamond",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "AIRA HOTEL | Stay in Balance.",
    template: "%s | AIRA HOTEL",
  },
  description:
    "Discover AIRA HOTEL, a modern lifestyle hotel in Bandung, West Java.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${cormorantGaramond.variable} ${manrope.variable}`}>
      <body>
        <NavigationHistoryTracker />
        {children}
      </body>
    </html>
  );
}
