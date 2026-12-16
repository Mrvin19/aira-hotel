import type { Metadata } from "next";
import { PageIntro } from "@/components/site/page-intro";
import { PhotoFrame } from "@/components/site/photo-placeholder";
import { photographyAssets } from "@/features/hotel/content";

export const metadata: Metadata = {
  title: "Gallery",
  description:
    "Explore owner-approved AI-generated visual concepts for AIRA HOTEL.",
};

export default function GalleryPage() {
  return (
    <>
      <PageIntro
        eyebrow="Visual archive"
        title="A glimpse of the AIRA experience."
        description="Explore owner-approved AI-generated concepts for AIRA HOTEL. These images are visual direction, not documentary photographs of a built property."
      />
      <section className="section-block section-block--soft">
        <div className="content-container">
          <p className="asset-note">
            The exterior, room, and interior images are independent AI-generated
            concepts and may not depict a single built property. This collection
            contains only the approved AIRA HOTEL visual assets.
          </p>
          <div className="photo-grid">
            {photographyAssets.map((asset) => (
              <PhotoFrame
                key={asset.label}
                label={asset.label}
                scene={asset.scene}
                ratio={asset.ratio}
                photo={asset.photo}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
