import React from "react";
import { cn } from "@/components/ui/cn";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverEffect?: boolean;
  /** Garis atas 4px untuk kartu verifikasi dokumen. */
  accent?: "valid" | "invalid";
}

export const cardClasses =
  "bg-white rounded-card border border-border-primary p-5 sm:p-6";

export function Card({
  className,
  hoverEffect = false,
  accent,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        cardClasses,
        hoverEffect && "transition-colors duration-150 hover:border-brand-blue-border",
        accent === "valid" && "border-t-4 border-t-brand-green",
        accent === "invalid" && "border-t-4 border-t-danger",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 pb-4 mb-4 border-b border-border-primary",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn("text-section text-ink", className)} {...props}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-body-sm text-text-secondary mt-1", className)} {...props}>
      {children}
    </p>
  );
}
