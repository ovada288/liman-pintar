import React from "react";
import { cn } from "@/components/ui/cn";

/** Pembungkus tabel: kartu bergaris 1px, gulir horizontal di layar sempit. */
export function Table({
  className,
  children,
  caption,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement> & { caption?: string }) {
  return (
    <div className="w-full overflow-x-auto rounded-card border border-border-primary bg-white">
      <table className={cn("w-full border-collapse text-left text-body-sm", className)} {...props}>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function THead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("bg-page-bg", className)} {...props} />;
}

export function TBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-border-primary", className)} {...props} />;
}

export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("align-middle", className)} {...props} />;
}

export function TH({
  className,
  scope = "col",
  numeric = false,
  ...props
}: React.ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      scope={scope}
      className={cn(
        "h-12 px-4 text-label text-text-secondary border-b border-border-primary whitespace-nowrap",
        numeric && "text-right",
        className
      )}
      {...props}
    />
  );
}

export function TD({
  className,
  numeric = false,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        "h-14 px-4 py-3 text-ink",
        numeric && "text-right tabular-nums font-bold",
        className
      )}
      {...props}
    />
  );
}

/** Baris total: garis atas 2px. */
export function TotalRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-t-2 border-ink font-bold", className)} {...props} />;
}
