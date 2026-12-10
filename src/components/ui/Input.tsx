import React from "react";
import { cn } from "@/components/ui/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

/** Kelas kolom isian, dipakai juga oleh <select>/<textarea> di halaman. */
export const inputClasses =
  "w-full min-h-[52px] px-4 rounded-control bg-white border-[1.5px] border-border-interactive text-ink text-base placeholder:text-text-secondary transition-colors duration-150 focus:border-brand-amber focus:outline-none focus-visible:outline-none focus:ring-[3px] focus:ring-brand-amber disabled:bg-page-bg disabled:text-text-secondary disabled:cursor-not-allowed";

export const inputErrorClasses = "border-danger";

export const labelClasses = "block text-label text-ink mb-1.5 select-none";

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
    const describedBy = error
      ? `${inputId}-error`
      : helperText
        ? `${inputId}-helper`
        : undefined;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className={labelClasses}>
            {label}
          </label>
        )}
        <input
          id={inputId}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(inputClasses, error && inputErrorClasses, className)}
          {...props}
        />
        {error && (
          <p id={`${inputId}-error`} className="mt-1.5 text-caption font-medium text-danger">
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={`${inputId}-helper`} className="mt-1.5 text-caption text-text-secondary">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
