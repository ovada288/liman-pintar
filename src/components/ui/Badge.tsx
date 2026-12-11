import React from "react";
import { cn } from "@/components/ui/cn";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "brand" | "mint" | "sunshine" | "danger" | "neutral";
  size?: "sm" | "md";
  /** Kotak kecil 6px di kiri. Default tampil. */
  dot?: boolean;
}

/**
 * Lencana status: persegi radius 6, latar tint, garis 1px warna gelapnya,
 * teks 12,5px tebal. Warna tidak pernah jadi satu-satunya pembeda — teks
 * status selalu ada.
 */
export const badgeVariants = {
  brand: { box: "bg-brand-blue-tint text-brand-blue-press border-brand-blue-press", dot: "bg-brand-blue-press" },
  mint: { box: "bg-brand-green-tint text-brand-green-dark border-brand-green-dark", dot: "bg-brand-green-dark" },
  sunshine: { box: "bg-brand-amber-tint text-brand-amber-dark border-brand-amber-dark", dot: "bg-brand-amber-dark" },
  danger: { box: "bg-danger-tint text-danger border-danger", dot: "bg-danger" },
  neutral: { box: "bg-page-bg text-text-secondary border-text-secondary", dot: "bg-text-secondary" },
} as const;

export function badgeClasses(variant: NonNullable<BadgeProps["variant"]> = "neutral", className?: string) {
  return cn(
    "inline-flex items-center gap-1.5 rounded-badge border px-2 py-0.5 text-caption-sm font-bold whitespace-nowrap",
    badgeVariants[variant].box,
    className
  );
}

export function Badge({
  className,
  variant = "neutral",
  size = "md",
  dot = true,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(badgeClasses(variant), size === "md" && "min-h-[24px]", className)}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-[1px]", badgeVariants[variant].dot)}
        />
      )}
      {children}
    </span>
  );
}
