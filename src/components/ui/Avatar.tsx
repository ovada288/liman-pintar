import React from "react";
import { cn } from "@/components/ui/cn";

export interface AvatarProps {
  /** Nama lengkap; dipakai untuk inisial dan teks alternatif foto. */
  name?: string | null;
  /** Foto asli dari database, bila ada. Tanpa foto → inisial. */
  src?: string | null;
  /** Diameter px. Default 40. */
  size?: number;
  className?: string;
}

export function getInitials(name?: string | null) {
  if (!name) return "LP";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || "LP";
}

/**
 * Avatar inisial: lingkaran #E6F1FA, garis 1px #C3DDF2, inisial #075A9B
 * bobot 800. Satu-satunya elemen berbentuk pil di aplikasi.
 */
export function Avatar({ name, src, size = 40, className }: AvatarProps) {
  const style = { width: size, height: size, fontSize: Math.max(12.5, Math.round(size * 0.38)) };
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto unggahan warga dari storage
      <img
        src={src}
        alt={name ? `Foto ${name}` : ""}
        width={size}
        height={size}
        style={style}
        className={cn("shrink-0 rounded-full border border-brand-blue-border object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={style}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full border border-brand-blue-border bg-brand-blue-tint font-extrabold leading-none text-brand-blue-press",
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}

export default Avatar;
