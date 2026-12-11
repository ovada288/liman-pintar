import React from "react";
import { cn } from "@/components/ui/cn";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary  — aksi utama (biru rata)
   * secondary / outline — putih, garis 1,5px
   * ghost    — tanpa latar, untuk aksi ringan
   * mint     — menyetujui (hijau rata)
   * danger   — merusak (putih, garis dan teks merah)
   */
  variant?: "primary" | "secondary" | "outline" | "ghost" | "mint" | "danger";
  /** sm = 44px (target sentuh minimum), md/lg = 52px. */
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-control font-bold select-none transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50";

export const buttonSizes = {
  sm: "min-h-[44px] px-4 text-sm",
  md: "min-h-[52px] px-5 text-base",
  lg: "min-h-[52px] px-6 text-base",
} as const;

export const buttonVariants = {
  primary: "bg-brand-blue text-white hover:bg-brand-blue-press active:bg-brand-blue-press",
  secondary:
    "bg-white text-ink border-[1.5px] border-border-interactive hover:bg-page-bg active:bg-neutral-fill",
  outline:
    "bg-white text-ink border-[1.5px] border-border-interactive hover:bg-page-bg active:bg-neutral-fill",
  ghost: "bg-transparent text-ink hover:bg-neutral-fill active:bg-skeleton",
  // Teks tinta di atas #10B981: putih hanya 2,5:1, tinta 6:1.
  mint: "bg-brand-green text-ink active:bg-brand-green-dark active:text-white",
  danger:
    "bg-white text-danger border-[1.5px] border-danger hover:bg-danger-tint active:bg-danger-tint",
} as const;

export function buttonClasses(
  variant: NonNullable<ButtonProps["variant"]> = "primary",
  size: NonNullable<ButtonProps["size"]> = "md",
  className?: string
) {
  return cn(buttonBase, buttonSizes[size], buttonVariants[variant], className);
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={buttonClasses(variant, size, className)}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin h-5 w-5 text-current"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v8H4z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
