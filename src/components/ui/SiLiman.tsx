import React from "react";
import { getImageProps } from "next/image";

export type SiLimanPose = "sapa" | "melayani" | "verifikasi";

export interface SiLimanProps {
  pose: SiLimanPose;
  /** Lebar tampil dalam px (tinggi mengikuti rasio 4:5). */
  width: number;
  /**
   * Teks alternatif. Kosongkan bila maskot hanya hiasan; isi bila maskot
   * menyampaikan pesan (mis. di state kosong).
   */
  alt?: string;
  /** Hanya untuk maskot di layar masuk. */
  priority?: boolean;
  /** Sapaan sekali saat muncul (lambaian 1,2 detik). */
  greet?: boolean;
  /** Matikan gerak mengambang (mis. di dokumen atau daftar). */
  still?: boolean;
  /** Atribut `sizes` bila lebar tampil berubah per breakpoint. */
  sizes?: string;
  className?: string;
}

const RATIO = 800 / 640;

/**
 * Maskot 3D Si Liman. Gerak hanya `transform` dan `opacity`, berhenti total di
 * `prefers-reduced-motion`. Berkas sudah dioptimasi (AVIF/WebP 320 & 640 px,
 * PNG 320 px sebagai cadangan) sehingga tidak bergantung pada optimizer server
 * dan tetap tampil saat PWA luring.
 */
export function SiLiman({
  pose,
  width,
  alt = "",
  priority = false,
  greet = false,
  still = false,
  sizes,
  className = "",
}: SiLimanProps) {
  const height = Math.round(width * RATIO);
  const base = `/mascot/si-liman-${pose}`;
  const resolvedSizes = sizes ?? `${width}px`;
  const decorative = alt === "";

  const {
    props: { srcSet: _ignored, ...imgProps },
  } = getImageProps({
    src: `${base}.png`,
    alt,
    width,
    height,
    sizes: resolvedSizes,
    priority,
    unoptimized: true,
  });

  return (
    <span
      className={`siliman ${greet ? "siliman--greet" : ""} ${still ? "siliman--still" : ""} ${className}`}
      style={{ width, maxWidth: "100%" }}
      aria-hidden={decorative ? true : undefined}
    >
      <span className="siliman__frame">
        <span className="siliman__shadow" aria-hidden="true" />
        <span className="siliman__float">
          <span className="siliman__lean">
            <span className="siliman__greet">
              <picture>
                <source
                  type="image/avif"
                  srcSet={`${base}-320.avif 320w, ${base}-640.avif 640w`}
                  sizes={resolvedSizes}
                />
                <source
                  type="image/webp"
                  srcSet={`${base}-320.webp 320w, ${base}-640.webp 640w`}
                  sizes={resolvedSizes}
                />
                {/* eslint-disable-next-line jsx-a11y/alt-text -- alt ada di imgProps */}
                <img
                  {...imgProps}
                  style={{ width: "100%", height: "auto", display: "block" }}
                  draggable={false}
                />
              </picture>
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

export default SiLiman;
