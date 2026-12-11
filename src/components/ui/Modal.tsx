"use client";

import React, { useEffect, useId, useRef } from "react";
import { cn } from "@/components/ui/cn";
import { X } from "lucide-react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** Baris tombol di bawah, tetap terlihat saat isi digulir. */
  footer?: React.ReactNode;
  /** sm = 420px, md = 600px. */
  size?: "sm" | "md";
  /** Label tombol tutup untuk pembaca layar. */
  closeLabel?: string;
  /** Matikan tutup lewat klik latar/Esc (mis. saat sedang mengirim). */
  dismissible?: boolean;
  className?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Dialog modal bersama. Fokus pindah ke dalam saat terbuka, Tab terkunci di
 * dalam, Esc menutup, dan fokus kembali ke elemen pemicu saat ditutup.
 * Seluler: lembar dari bawah; desktop: di tengah, lebar 420–600px.
 */
/**
 * Fokus dialog: pindah ke elemen pertama, Tab terkurung, Esc menutup,
 * gulir halaman dikunci, fokus kembali ke pembuka saat ditutup.
 */
export function useDialogFocus(
  open: boolean,
  panelRef: React.RefObject<HTMLElement | null>,
  onClose: () => void,
  dismissible = true
) {
  const openerRef = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    const panel = panelRef.current;
    // Dialog tanpa nama aksesibel: pakai judul pertama di dalamnya.
    if (panel && !panel.getAttribute("aria-label") && !panel.getAttribute("aria-labelledby")) {
      const heading = panel.querySelector<HTMLElement>("h1, h2, h3");
      if (heading) {
        heading.id ||= `dlg-${Math.random().toString(36).slice(2, 8)}`;
        panel.setAttribute("aria-labelledby", heading.id);
      }
    }
    const first = panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissibleRef.current) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      const opener = openerRef.current as HTMLElement | null;
      if (opener && typeof opener.focus === "function" && document.contains(opener)) {
        opener.focus();
      }
    };
  }, [open, panelRef]);
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  closeLabel = "Tutup",
  dismissible = true,
  className,
}: ModalProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, panelRef, onClose, dismissible);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-6">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-ink/50"
        onClick={() => dismissible && onClose()}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "relative flex w-full flex-col bg-white border border-border-primary",
          "max-h-[92dvh] rounded-t-card sm:rounded-card",
          size === "sm" ? "sm:max-w-modal-sm" : "sm:max-w-modal",
          "focus:outline-none",
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 sm:px-6 border-b border-border-primary">
          <div className="min-w-0">
            <h2 id={titleId} className="text-title-lg text-ink">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-body-sm text-text-secondary">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            disabled={!dismissible}
            className="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-neutral-fill hover:text-ink disabled:opacity-40"
          >
            <X size={22} aria-hidden="true" className="shrink-0" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-3 border-t border-border-primary px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default Modal;
