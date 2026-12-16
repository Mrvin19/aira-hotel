import type { ReactNode } from "react";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { BrandLogo } from "@/components/layout/brand-logo";
import { PublicPointer } from "@/components/layout/public-pointer";
import { PublicScrollReveal } from "@/components/layout/public-scroll-reveal";
import { PublicSmoothScroll } from "@/components/layout/public-smooth-scroll";

const footerNavigation = [
  { href: "/rooms", label: "Rooms" },
  { href: "/facilities", label: "Facilities" },
  { href: "/gallery", label: "Experience" },
  { href: "/about", label: "About AIRA" },
  { href: "/contact", label: "Contact" },
  { href: "/booking/lookup", label: "Manage booking" },
  { href: "/staff/login", label: "Staff login" },
  { href: "/promotions", label: "Promotions" },
  { href: "/reviews", label: "Reviews" },
] as const;

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="public-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <PublicHeader />
      <PublicPointer />
      <PublicSmoothScroll />
      <PublicScrollReveal />
      <main className="public-main" id="main-content">
        {children}
      </main>
      <footer className="public-footer">
        <div className="public-footer__top">
          <div className="public-footer__brand">
            <Link className="brand-lockup" href="/">
              <BrandLogo className="brand-lockup__image" />
            </Link>
            <p>Modern lifestyle hospitality in Bandung.</p>
          </div>
          <nav aria-label="Footer navigation">
            {footerNavigation.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </nav>
          <p className="public-footer__location">
            Bandung
            <br />
            West Java, Indonesia
          </p>
        </div>
        <div className="public-footer__bottom">
          <span>AIRA HOTEL</span>
          <span>Modern Lifestyle Hotel</span>
          <span>Copyright {new Date().getFullYear()} AIRA HOTEL</span>
        </div>
      </footer>
    </div>
  );
}
