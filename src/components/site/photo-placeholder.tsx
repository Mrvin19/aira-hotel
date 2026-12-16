import Image from "next/image";
import type { HotelImageAsset } from "@/features/hotel/image-assets";

type PhotoPlaceholderProps = {
  label: string;
  scene: string;
  ratio?: "wide" | "square" | "portrait";
};

type PhotoFrameProps = PhotoPlaceholderProps & {
  photo?: HotelImageAsset;
  sizes?: string;
  preload?: boolean;
  caption?: boolean;
};

export function PhotoFrame({
  label,
  scene,
  ratio = "wide",
  photo,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  preload = false,
  caption,
}: PhotoFrameProps) {
  const showCaption = caption ?? !photo;

  return (
    <figure
      className={`photo-placeholder photo-placeholder--${ratio}${photo ? " photo-placeholder--photographic" : ""}`}
      data-scene={scene}
      role={photo ? undefined : "img"}
      aria-label={
        photo
          ? undefined
          : `${label} photo placeholder. Approved hotel photography is not yet available.`
      }
    >
      {photo ? (
        <Image
          alt={photo.alt}
          className="photo-placeholder__image"
          fill
          preload={preload}
          quality={85}
          sizes={sizes}
          src={photo.src}
          style={{ objectPosition: photo.objectPosition ?? "center" }}
        />
      ) : (
        <span className="photo-placeholder__mark" aria-hidden="true">
          AIRA / VISUAL ARCHIVE
        </span>
      )}
      {showCaption ? (
        <figcaption className="photo-placeholder__caption">
          <span>{label}</span>
          {!photo ? <span>Approved photo pending</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function PhotoPlaceholder(props: PhotoPlaceholderProps) {
  return <PhotoFrame {...props} />;
}
