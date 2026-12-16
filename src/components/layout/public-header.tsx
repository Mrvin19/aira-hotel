"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";

const navigation = [
  { href: "/", label: "Home" },
  { href: "/rooms", label: "Rooms" },
  { href: "/gallery", label: "Experience" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/staff/login", label: "Staff Login" },
] as const;

const mobileNavigation = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/rooms", label: "Rooms", icon: "bed" },
  { href: "/gallery", label: "Explore", icon: "spark" },
  { href: "/booking", label: "Book", icon: "calendar" },
  { href: "/staff/login", label: "Staff", icon: "staff" },
] as const;

export function PublicHeader() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const updateScrollState = () => setIsScrolled(window.scrollY > 24);
    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  const isEditorialHome = pathname === "/";

  return (
    <>
      <header
        className={`public-header${isEditorialHome ? " public-header--hero" : ""}${isScrolled ? " is-scrolled" : ""}`}
      >
        <Link className="brand-lockup" href="/" aria-label="AIRA HOTEL home">
          <BrandLogo
            className="brand-lockup__image"
            light={isEditorialHome && !isScrolled}
          />
        </Link>
        <nav className="desktop-navigation" aria-label="Main navigation">
          {navigation.map((item) => {
            const isCurrent =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(`${item.href}/`));
            return (
              <Link
                aria-current={isCurrent ? "page" : undefined}
                href={item.href}
                key={item.href}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <Link className="button button-primary header-booking" href="/booking">
          Book Your Stay <span aria-hidden="true">↗</span>
        </Link>
      </header>
      <nav className="public-bottom-navigation" aria-label="Primary mobile navigation">
        {mobileNavigation.map((item) => {
          const isCurrent =
            pathname === item.href ||
            (item.href !== "/" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              aria-current={isCurrent ? "page" : undefined}
              aria-label={item.href === "/staff/login" ? "Staff Login" : undefined}
              className={isCurrent ? "is-current" : undefined}
              href={item.href}
              key={item.href}
            >
              <span className="public-bottom-navigation__icon">
                <NavigationIcon name={item.icon} />
              </span>
              <span className="public-bottom-navigation__label">{item.label}</span>
              {isCurrent ? (
                <span
                  aria-hidden="true"
                  className="public-bottom-navigation__indicator"
                />
              ) : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function NavigationIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    home: "M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5M9 21v-7h6v7",
    bed: "M3 19V7m0 8h18v4M3 12h18v3M7 12V9h5v3m2 0V8h5v4",
    spark: "m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 12 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z",
    calendar: "M7 3v4m10-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Zm3 8h3m-3 4h3",
    staff: "M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  };

  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
      viewBox="0 0 24 24"
      width="20"
    >
      <path d={paths[name] ?? paths.home} />
    </svg>
  );
}
