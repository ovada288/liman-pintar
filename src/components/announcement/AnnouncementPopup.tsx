"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  CalendarBlank,
  MapPin,
  ArrowRight,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import type { Pengumuman } from "@/types/database";

const SESSION_STORAGE_KEY = "lp_announcement_seen_id";

export function AnnouncementPopup() {
  const router = useRouter();
  const [announcement, setAnnouncement] = useState<Pengumuman | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let timer: NodeJS.Timeout;

    async function checkLatestAnnouncement() {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from("pengumuman")
          .select("id, judul, isi, kategori, prioritas, tanggal_kegiatan, lokasi_kegiatan, is_published, created_at, rt")
          .eq("is_published", true)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (error || !data || !isMounted) return;

        const latest = data as unknown as Pengumuman;
        const seenId =
          typeof window !== "undefined"
            ? sessionStorage.getItem(SESSION_STORAGE_KEY)
            : null;

        // Only display if this announcement hasn't been closed in this session
        if (seenId !== latest.id) {
          setAnnouncement(latest);
          setIsOpen(true);

          // Brief delay ~300ms before starting smooth entrance animation
          timer = setTimeout(() => {
            if (isMounted) {
              setIsAnimating(true);
            }
          }, 300);
        }
      } catch (err) {
        console.warn("Gagal memuat pop-up pengumuman terbaru:", err);
      }
    }

    checkLatestAnnouncement();

    return () => {
      isMounted = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const handleClose = useCallback(() => {
    if (!announcement) return;
    sessionStorage.setItem(SESSION_STORAGE_KEY, announcement.id);

    // Smooth exit transition (280ms)
    setIsAnimating(false);
    setTimeout(() => {
      setIsOpen(false);
    }, 280);
  }, [announcement]);

  const handleActionClick = () => {
    if (!announcement) return;
    sessionStorage.setItem(SESSION_STORAGE_KEY, announcement.id);
    setIsAnimating(false);
    setTimeout(() => {
      setIsOpen(false);
      router.push("/pengumuman");
    }, 280);
  };

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen || !announcement) return null;

  // Format date display
  const dateToFormat = announcement.tanggal_kegiatan || announcement.created_at;
  const formattedDate = new Date(dateToFormat).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const rtDisplay = announcement.rt || "006";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="announcement-modal-title"
      onClick={handleClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 transition-opacity duration-[280ms] ease-out ${
        isAnimating ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      {/* Modal Card - 16px radius, pure white #FFFFFF, border #E2E8F0, 4px Emerald Accent Strip */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-[560px] bg-white border border-border-primary rounded-[16px] shadow-2xl overflow-hidden flex flex-col transition-all duration-[280ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isAnimating
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 translate-y-3 scale-95"
        }`}
      >
        {/* Strip Aksen Atas 4px Warna Emerald (#10B981) */}
        <div className="h-1 w-full bg-brand-green shrink-0" />

        {/* Modal Header & Content */}
        <div className="p-5 sm:p-6 flex flex-col gap-4 text-slate-800 font-body">
          {/* Header Row: Pills & 44x44px Close Button */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Pill AGENDA TERBARU (#ECFDF5 / #065F46) */}
              <span className="inline-flex items-center px-3 py-1 rounded-badge bg-brand-green-tint text-brand-green-dark border border-emerald-200/80 font-bold text-xs">
                AGENDA TERBARU
              </span>

              {/* Pill Kategori Agenda (#E0F2FE / #0369A1) */}
              <span className="inline-flex items-center px-3 py-1 rounded-badge bg-brand-blue-tint text-brand-blue-press border border-sky-200/80 font-semibold text-xs">
                {announcement.kategori || "Kegiatan Lingkungan"}
              </span>
            </div>

            {/* Tombol Silang (X) 44x44px Touch Target */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup Pengumuman"
              className="w-[44px] h-[44px] min-w-[44px] min-h-[44px] rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0 -mr-2 -mt-2"
            >
              <X size={20} weight="bold" />
            </button>
          </div>

          {/* Judul Pengumuman */}
          <h2
            id="announcement-modal-title"
            className="font-headline text-lg sm:text-xl font-bold text-slate-900 leading-snug tracking-tight"
          >
            {announcement.judul}
          </h2>

          {/* Kotak Metadata (#F8FAFC) - 2 Kolom di Desktop, 1 Kolom Menumpuk di Mobile */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-page-bg border border-border-primary grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Jadwal Pelaksanaan */}
            <div className="flex items-start gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-sky-100 text-brand-blue-press flex items-center justify-center shrink-0 mt-0.5">
                <CalendarBlank size={18} weight="duotone" />
              </span>
              <div className="flex flex-col">
                <span className="text-xs text-slate-500 font-medium">
                  Jadwal Pelaksanaan:
                </span>
                <strong className="text-slate-900 font-semibold leading-tight mt-0.5">
                  {formattedDate}
                </strong>
              </div>
            </div>

            {/* Lokasi Kegiatan */}
            <div className="flex items-start gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-emerald-100 text-brand-green-dark flex items-center justify-center shrink-0 mt-0.5">
                <MapPin size={18} weight="duotone" />
              </span>
              <div className="flex flex-col">
                <span className="text-xs text-slate-500 font-medium">
                  Lokasi Kegiatan:
                </span>
                <strong className="text-slate-900 font-semibold leading-tight mt-0.5">
                  {announcement.lokasi_kegiatan || "Balai Warga / Lingkungan RT 006"}
                </strong>
              </div>
            </div>
          </div>

          {/* Isi Deskripsi Pengumuman (min 15px body copy sesuai DESIGN.md) */}
          <p className="text-base text-slate-700 leading-relaxed font-body line-clamp-4">
            {announcement.isi}
          </p>

          {/* Footer - Keterangan Penerbit & Action Buttons (Menumpuk Full-Width di HP) */}
          <div className="pt-3 border-t border-border-primary flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-slate-500 font-medium text-center sm:text-left">
              Diterbitkan oleh Pengurus RT {rtDisplay} • Lingkungan Liman
            </span>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] px-5 rounded-lg border border-border-interactive text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center justify-center"
              >
                Tutup
              </button>

              <button
                type="button"
                onClick={handleActionClick}
                className="min-h-[44px] px-5 rounded-lg bg-brand-blue hover:bg-brand-blue text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <span>Lihat Detail Agenda</span>
                <ArrowRight size={16} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Export alias for AnnouncementModal
export { AnnouncementPopup as AnnouncementModal };
