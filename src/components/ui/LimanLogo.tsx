import React from "react";
import Image from "next/image";

interface LimanLogoProps {
  size?: number;
  className?: string;
  /** Dipertahankan agar pemanggil lama tetap jalan; logo kini selalu berupa gambar. */
  useImage?: boolean;
}

/** Tanda logo LIMAN PINTAR (huruf L dengan aksen hijau, biru, jingga). */
export function LimanLogo({ size = 38, className = "" }: LimanLogoProps) {
  return (
    <Image
      src="/brand/liman-mark-192.webp"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      unoptimized
      priority
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
