import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BookingEntry } from "@/components/site/booking-entry";
import { FacilityCarousel } from "@/components/site/facility-carousel";
import { PhotoFrame } from "@/components/site/photo-placeholder";
import { HeroSceneEffects } from "@/components/layout/hero-scene-effects";
import { RoomCard } from "@/components/site/room-card";
import { SectionIntro } from "@/components/site/section-intro";
import {
  activePromotions,
  hotelFacilities,
  hotelLocation,
  hotelServices,
} from "@/features/hotel/content";
import { hotelImages } from "@/features/hotel/image-assets";
import { roomTypes } from "@/features/rooms/data";
import styles from "./home.module.css";

export const metadata: Metadata = {
  title: "Stay in Balance",
  description:
    "Discover AIRA HOTEL, a modern lifestyle hotel in Bandung, West Java.",
};

export default function HomePage() {
  const featuredFacilities = hotelFacilities.slice(0, 3);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-title">
        <div
          aria-hidden="true"
          className={styles.heroVisual}
          data-hero-visual
        >
          <Image
            alt=""
            className={styles.heroPhoto}
            fetchPriority="high"
            fill
            loading="lazy"
            quality={85}
            sizes="100vw"
            src={hotelImages.exteriorDay.src}
          />
        </div>
        <div aria-hidden="true" className={styles.heroScrim} />
        <HeroSceneEffects />
        <div className={styles.heroContent}>
          <div className={styles.heroCopy}>
            <p className={styles.heroKicker}>Modern lifestyle hotel · Bandung</p>
            <h1 className={styles.heroTitle} id="home-title">
              <span>Stay in</span>
              <em>balance.</em>
            </h1>
            <p className={styles.heroDescription}>
              A thoughtful base for your time in Bandung—designed around ease,
              connection, and a pace that feels your own.
            </p>
            <div className={styles.heroActions}>
              <Link className={`button ${styles.heroPrimary}`} href="#booking">
                Find your stay <span aria-hidden="true">↗</span>
              </Link>
              <Link className={`button ${styles.heroSecondary}`} href="/rooms">
                Explore rooms
              </Link>
              <Link className={styles.heroKiosk} href="/kiosk">
                Book in person
              </Link>
            </div>
          </div>
          <p className={styles.heroMeta}>
            <span>01</span>
            <span>
              AIRA HOTEL
              <br />
              {hotelLocation.city}, Indonesia
            </span>
          </p>
        </div>
        <p className={styles.heroImageNote}>
          Approved architectural concept
        </p>
        <a className={styles.heroScrollCue} href="#about">
          <span aria-hidden="true" />
          Discover AIRA
        </a>
      </section>

      <section
        aria-labelledby="booking-title"
        className={styles.bookingBand}
        id="booking"
      >
        <div className="booking-panel">
          <div className="booking-panel__heading">
            <div>
              <p className="eyebrow">Your time at AIRA</p>
              <h2 id="booking-title">Find your stay</h2>
            </div>
            <p>Choose your dates and party size to continue.</p>
          </div>
          <BookingEntry />
          <p className="form-note">
            Search live room-type inventory, review your stay, and place a
            temporary 30-minute reservation hold.
          </p>
        </div>
      </section>

      <section
        aria-labelledby="about-title"
        className={`section-block ${styles.story}`}
        id="about"
      >
        <div className={`content-container ${styles.storyGrid}`}>
          <div className={styles.storyCopy}>
            <p className="eyebrow">01 / The AIRA feeling</p>
            <h2 id="about-title">A place to settle into your own pace.</h2>
            <p>
              AIRA HOTEL is a modern lifestyle hotel in Bandung, West Java. A
              considered base for time well spent—whether the city brings you
              together, offers a change of scene, or simply gives you room to
              pause.
            </p>
            <div className={styles.storyLocation}>
              <span>AIRA HOTEL</span>
              <span>{hotelLocation.label}</span>
            </div>
            <Link className="text-link" href="/about">
              Discover our story <span aria-hidden="true">-&gt;</span>
            </Link>
          </div>
          <div className={styles.storyMedia} data-scroll-reveal>
            <PhotoFrame
              label="AIRA HOTEL lobby visual concept"
              scene="lobby"
              ratio="wide"
              photo={hotelImages.lobby}
              sizes="(max-width: 760px) 100vw, 48vw"
            />
            <p className={styles.visualNote}>
              Lobby visual concept · approved for AIRA HOTEL
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="signature-title"
        className={`section-block ${styles.signature}`}
      >
        <div className={`content-container ${styles.signatureGrid}`}>
          <div className={styles.signatureCopy}>
            <p className={styles.signatureKicker}>02 / AIRA after hours</p>
            <h2 id="signature-title">A quieter side of the city.</h2>
            <p>
              Let the day find its own rhythm. At AIRA, the spaces and details
              are imagined around the feeling of arriving, unwinding, and
              making time your own.
            </p>
            <Link className={styles.signatureLink} href="/gallery">
              Explore the visual archive <span aria-hidden="true">-&gt;</span>
            </Link>
          </div>
          <figure className={styles.signatureMedia} data-scroll-reveal>
            <Image
              alt={hotelImages.exteriorNight.alt}
              className={styles.signaturePhoto}
              fill
              quality={85}
              sizes="(max-width: 900px) 100vw, 58vw"
              src={hotelImages.exteriorNight.src}
            />
            <figcaption>AI-generated nighttime exterior concept</figcaption>
          </figure>
        </div>
      </section>

      <section
        aria-labelledby="rooms-title"
        className={`section-block ${styles.roomSection}`}
        id="rooms"
      >
        <div className="content-container">
          <div className={styles.roomsIntro}>
            <SectionIntro
              eyebrow="03 / Rest your way"
              title="Find a room for your rhythm."
              titleId="rooms-title"
              description="Compare room details, guest capacity, and breakfast inclusions before you reserve."
            />
            <Link className="text-link" href="/rooms">
              View all rooms <span aria-hidden="true">-&gt;</span>
            </Link>
          </div>
          <div className={`room-grid ${styles.roomGrid}`}>
            {roomTypes.map((room) => (
              <RoomCard key={room.slug} room={room} />
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="facilities-title"
        className={`section-block ${styles.facilitySection}`}
        id="facilities"
      >
        <div className="content-container">
          <div className={styles.facilityIntro}>
            <SectionIntro
              eyebrow="04 / Made for your moments"
              title="Room to unwind, meet, and move."
              titleId="facilities-title"
              description="Explore the facilities and services available at AIRA HOTEL."
            />
            <Link className="text-link" href="/facilities">
              Explore facilities <span aria-hidden="true">-&gt;</span>
            </Link>
          </div>
          <FacilityCarousel facilities={featuredFacilities} />
        </div>
      </section>

      <section
        aria-labelledby="service-title"
        className={`section-block ${styles.serviceSection}`}
        id="experience"
      >
        <div className={`content-container ${styles.serviceGrid}`}>
          <div className={styles.serviceCopy}>
            <p className="eyebrow">05 / Guest experience</p>
            <h2 id="service-title">Good to know. Easy to settle into.</h2>
            <p>
              Practical hotel services, available to support the pace of your
              stay.
            </p>
            <ul className={styles.serviceList}>
              {hotelServices.map((service) => (
                <li key={service}>{service}</li>
              ))}
            </ul>
          </div>
          <div className={styles.serviceMedia} data-scroll-reveal>
            <PhotoFrame
              label="AIRA HOTEL reception visual concept"
              scene="reception"
              ratio="wide"
              photo={hotelImages.reception}
              sizes="(max-width: 760px) 100vw, 48vw"
            />
            <p className={styles.visualNote}>
              Reception visual concept · approved for AIRA HOTEL
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="details-title"
        className={`section-block ${styles.archiveSection}`}
        id="details"
      >
        <div className="content-container">
          <div className={styles.archiveIntro}>
            <SectionIntro
              eyebrow="06 / AIRA visual archive"
              title="A sense of place, in the details."
              titleId="details-title"
              description="A considered collection of visual concepts created for AIRA HOTEL."
            />
            <Link className="text-link" href="/gallery">
              View the gallery <span aria-hidden="true">-&gt;</span>
            </Link>
          </div>
          <div className={styles.archiveGrid}>
            <div className={styles.archiveFeature} data-scroll-reveal>
              <PhotoFrame
                label="Interior detail visual concept"
                scene="details"
                ratio="wide"
                photo={hotelImages.interiorDetail}
                sizes="(max-width: 760px) 100vw, 58vw"
              />
              <span>Quiet details</span>
            </div>
            <div className={styles.archiveStack}>
              <div className={styles.archiveTile} data-scroll-reveal>
                <PhotoFrame
                  label="Breakfast setting visual concept"
                  scene="breakfast"
                  ratio="wide"
                  photo={hotelImages.breakfast}
                  sizes="(max-width: 760px) 50vw, 30vw"
                />
                <span>A considered morning</span>
              </div>
              <div className={styles.archiveTile} data-scroll-reveal>
                <PhotoFrame
                  label="Bathroom visual concept"
                  scene="bathroom"
                  ratio="wide"
                  photo={hotelImages.bathroom}
                  sizes="(max-width: 760px) 50vw, 30vw"
                />
                <span>Room to reset</span>
              </div>
            </div>
          </div>
          <p className={styles.archiveNote}>
            Concept imagery is illustrative; confirmed room and facility
            information is provided on the relevant pages.
          </p>
        </div>
      </section>

      {activePromotions.length > 0 ? (
        <section
          aria-label="Current hotel offers"
          className={`section-block ${styles.offerSection}`}
        >
          <div className="content-container">
            <SectionIntro
              eyebrow="Limited-time offers"
              title="A little more for your stay."
              description="Current offers available through AIRA HOTEL."
            />
            <div className={styles.offerList}>
              {activePromotions.map((promotion) => (
                <article className={styles.offer} key={promotion.id}>
                  <p className="eyebrow">AIRA HOTEL offer</p>
                  <h3>{promotion.title}</h3>
                  <p>{promotion.description}</p>
                  {promotion.code ? (
                    <p className={styles.offerCode}>
                      Offer code: <strong>{promotion.code}</strong>
                    </p>
                  ) : null}
                  <Link className="text-link" href="/booking">
                    Check availability <span aria-hidden="true">-&gt;</span>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section
        aria-labelledby="location-title"
        className={`section-block ${styles.locationSection}`}
        id="location"
      >
        <div className="content-container">
          <div className={styles.locationPanel} data-scroll-reveal>
            <div>
              <p className="eyebrow">07 / Find your way to AIRA</p>
              <h2 id="location-title">{hotelLocation.city}</h2>
              <p>{hotelLocation.label}</p>
              <p className={styles.locationNote}>
                Official address and map details will be added when confirmed.
              </p>
            </div>
            <Link className={`button ${styles.locationButton}`} href="/contact">
              Contact &amp; location <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="closing-title"
        className={styles.closing}
      >
        <div
          className={`content-container ${styles.closingInner}`}
          data-scroll-reveal
        >
          <p className={styles.closingKicker}>AIRA HOTEL · {hotelLocation.city}</p>
          <h2 id="closing-title">Make room for balance.</h2>
          <p>Your time in Bandung begins with a stay that feels your own.</p>
          <div className={styles.closingActions}>
            <Link className={`button ${styles.closingPrimary}`} href="#booking">
              Check availability <span aria-hidden="true">↗</span>
            </Link>
            <Link className={styles.closingSecondary} href="/kiosk">
              Book in person
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
