import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";
import { BackButton } from "@/components/layout/back-button";
import { StaffLoginForm } from "@/components/site/staff-login-form";
import { getCurrentStaff } from "@/server/auth/authorization";
import { BrandLogo } from "@/components/layout/brand-logo";
import { hotelImages } from "@/features/hotel/image-assets";

export default async function StaffLoginPage() {
  const staff = await getCurrentStaff();
  if (staff) {
    redirect("/staff");
  }

  return (
    <main className="staff-login-page">
      <section className="staff-login-story" aria-labelledby="staff-login-title">
        <Image
          alt=""
          className="staff-login-story__image"
          fill
          fetchPriority="high"
          loading="eager"
          quality={82}
          sizes="(max-width: 760px) 100vw, 55vw"
          src={hotelImages.exteriorDay.src}
        />
        <div aria-hidden="true" className="staff-login-story__scrim" />
        <div className="staff-login-story__top">
          <Link className="staff-login-brand" href="/">
            <BrandLogo className="staff-login-brand__image" light />
          </Link>
          <BackButton
            className="back-button--light"
            fallback="/"
            label="Kembali"
          />
        </div>
        <div className="staff-login-story__copy">
          <p className="staff-eyebrow">Team AIRA · Bandung</p>
          <h1 id="staff-login-title">
            A thoughtful stay starts with thoughtful care.
          </h1>
          <p>
            Sign in to your staff workspace to continue with your role-specific
            hotel operations.
          </p>
        </div>
        <p className="staff-login-story__note">
          Architectural visual concept · AIRA HOTEL
        </p>
      </section>

      <section className="staff-login-content" aria-labelledby="sign-in-heading">
        <div className="staff-login-panel">
          <p className="staff-eyebrow">Staff access</p>
          <h2 id="sign-in-heading">Welcome back.</h2>
          <p>Use the work account provisioned for you by an administrator.</p>
          <StaffLoginForm />
        </div>
      </section>
    </main>
  );
}
