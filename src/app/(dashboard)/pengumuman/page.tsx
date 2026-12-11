"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { SiLiman } from "@/components/ui/SiLiman";
import {
  Megaphone,
  CalendarBlank,
  MapPin,
  Plus,
  ArrowsClockwise,
  X,
  WarningCircle,
  UploadSimple,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { uploadPrivateDocument } from "@/lib/supabase/storage";
import { compressImage } from "@/lib/imageCompression";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { fetchWithMemoryCache, invalidateMemoryCache } from "@/lib/cache";
import type { Pengumuman, PrioritasPengumuman } from "@/types/database";
import { canPublishPengumuman } from "@/lib/auth/roles";

export default function PengumumanPage() {
  const { user, profile } = useCurrentUser();
  const [activeFilter, setActiveFilter] = useState("all");
  const [announcements, setAnnouncements] = useState<Pengumuman[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal Terbitkan Pengumuman
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isModalOpenRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isModalOpen, isModalOpenRef, () => setIsModalOpen(false));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [formState, setFormState] = useState({
    judul: "",
    kategori: "Kerja Bakti",
    prioritas: "sedang" as PrioritasPengumuman,
    tanggal_kegiatan: "",
    lokasi_kegiatan: "",
    isi: "",
  });

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setModalError("Poster pengumuman harus berupa gambar (JPG, PNG, WEBP).");
      return;
    }
    setModalError(null);
    const compressed = await compressImage(file, { maxWidth: 1280, quality: 0.75 });
    setBannerFile(compressed);
  };

  const fetchPengumuman = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchWithMemoryCache(
        "pengumuman_page_list",
        async () => {
          const supabase = createClient();
          const { data: resData, error } = await supabase
            .from("pengumuman")
            .select("id, judul, isi, kategori, prioritas, tanggal_kegiatan, lokasi_kegiatan, is_published, created_at, updated_at, rt, rw, penulis_nama, penulis_id, banner_url")
            .eq("is_published", true)
            .order("created_at", { ascending: false })
            .limit(50);

          if (error) throw error;
          return (resData as unknown as Pengumuman[]) || [];
        },
        45
      );
      setAnnouncements(data);
    } catch (err) {
      console.warn("Gagal memuat pengumuman:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPengumuman();
  }, [fetchPengumuman]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setModalError(null);

    try {
      const supabase = createClient();
      let uploadedBannerUrl: string | null = null;
      if (bannerFile && user?.id) {
        const upRes = await uploadPrivateDocument(user.id, "pengumuman", bannerFile);
        if (upRes.path) {
          uploadedBannerUrl = upRes.path;
        }
      }

      const { data, error } = await (supabase.from("pengumuman") as any)
        .insert({
          judul: formState.judul,
          kategori: formState.kategori,
          prioritas: formState.prioritas,
          tanggal_kegiatan: formState.tanggal_kegiatan || null,
          lokasi_kegiatan: formState.lokasi_kegiatan || null,
          isi: formState.isi,
          banner_url: uploadedBannerUrl,
          penulis_id: user?.id || null,
          penulis_nama: profile?.nama_lengkap || "Pengurus RT/RW",
          rt: profile?.rt || "006",
          rw: profile?.rw || "003",
          is_published: true,
        })
        .select("id, judul, isi, kategori, prioritas, tanggal_kegiatan, lokasi_kegiatan, is_published, created_at, updated_at, rt, rw, penulis_nama, penulis_id, banner_url")
        .single();

      if (error) throw error;

      // Invalidate memory cache & immediately prepend item to UI state
      invalidateMemoryCache("pengumuman");
      invalidateMemoryCache("dashboard_agendas");
      if (data) {
        setAnnouncements((prev) => [data as Pengumuman, ...prev]);
      }

      setIsModalOpen(false);
      setBannerFile(null);
      setFormState({
        judul: "",
        kategori: "Kerja Bakti",
        prioritas: "sedang",
        tanggal_kegiatan: "",
        lokasi_kegiatan: "",
        isi: "",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menerbitkan pengumuman.";
      setModalError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filtered = announcements.filter((item) => {
    if (activeFilter === "all") return true;
    return item.kategori.toLowerCase() === activeFilter.toLowerCase();
  });

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Page Header */}
      <section
        aria-labelledby="page-heading"
        className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <span className="hidden sm:block shrink-0"><SiLiman pose="melayani" width={88} /></span>
          <div className="flex flex-col gap-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-badge bg-primary-container text-on-primary-container font-label text-xs font-semibold">
                Informasi Resmi RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
              </span>
              <span className="font-label text-xs font-medium text-on-surface-secondary">
                Papan Pengumuman & Agenda Warga
              </span>
            </div>

            <h1
              id="page-heading"
              className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
            >
              Papan Pengumuman & Agenda Warga
            </h1>
            <p className="font-body text-body-md text-on-surface-secondary">
              Pusat informasi kegiatan gotong royong, jadwal posyandu, dan rapat kemasyarakatan lingkungan warga.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={fetchPengumuman}
            title="Muat ulang data"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary transition-colors shrink-0"
          >
            <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
          </button>

          {canPublishPengumuman(profile?.role) && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus size={18} weight="bold" className="shrink-0" />
              <span>Terbitkan Pengumuman</span>
            </button>
          )}
        </div>
      </section>

      {/* 2. Filter Pills */}
      <div className="w-full min-w-0">
        <span className="block text-xs font-medium text-slate-500 mb-2">
          Kategori:
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: "all", label: "Semua Berita" },
            { id: "Kerja Bakti", label: "Kerja Bakti" },
            { id: "Kesehatan", label: "Kesehatan & Posyandu" },
            { id: "Rapat Warga", label: "Rapat Warga" },
            { id: "Keamanan", label: "Keamanan Lingkungan" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={`shrink-0 min-h-[44px] px-4 py-1.5 rounded-badge font-label text-xs font-semibold whitespace-nowrap transition-all ${
                activeFilter === f.id
                  ? "bg-primary text-on-primary shadow-sm"
                  : "bg-white text-on-surface-secondary hover:text-on-surface border border-border-hairline"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Announcements Grid */}
      <section aria-labelledby="announcements-heading" className="flex flex-col gap-4">
        <h2 id="announcements-heading" className="sr-only">
          Daftar Pengumuman Warga
        </h2>

        {isLoading ? (
          <div className="p-12 text-center text-on-surface-secondary text-sm bg-white rounded-lg border border-border-hairline">
            Memuat pengumuman lingkungan...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-3 bg-white rounded-lg border border-border-hairline">
            <SiLiman pose="melayani" width={104} className="shrink-0" />
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Belum Ada Pengumuman
            </h3>
            <p className="font-body text-xs sm:text-sm text-on-surface-secondary max-w-sm">
              {activeFilter !== "all"
                ? `Tidak ada pengumuman untuk kategori ${activeFilter}.`
                : "Belum ada pengumuman warga yang diterbitkan saat ini."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-border-primary rounded-xl p-6 hover:border-primary-highlight transition-all flex flex-col justify-between gap-5"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center px-3 py-1 rounded-badge font-label text-xs font-semibold bg-primary-container text-brand-blue-press">
                      {item.kategori}
                    </span>
                    <span className="text-xs text-on-surface-secondary">
                      {new Date(item.created_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <h3 className="font-headline text-lg font-bold text-on-surface leading-snug">
                    {item.judul}
                  </h3>

                  {(item.tanggal_kegiatan || item.lokasi_kegiatan) && (
                    <div className="p-3 rounded-lg bg-surface-snow border border-border-primary flex flex-col gap-1.5 text-xs text-on-surface">
                      {item.tanggal_kegiatan && (
                        <div className="flex items-center gap-2">
                          <CalendarBlank size={16} weight="duotone" className="text-primary shrink-0" />
                          <span>
                            Jadwal:{" "}
                            <strong>
                              {new Date(item.tanggal_kegiatan).toLocaleDateString("id-ID", {
                                weekday: "long",
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })}
                            </strong>
                          </span>
                        </div>
                      )}
                      {item.lokasi_kegiatan && (
                        <div className="flex items-center gap-2">
                          <MapPin size={16} weight="duotone" className="text-primary shrink-0" />
                          <span>
                            Lokasi: <strong>{item.lokasi_kegiatan}</strong>
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="font-body text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {item.isi}
                  </p>
                </div>

                <div className="pt-4 border-t border-border-primary flex items-center justify-between text-xs text-on-surface-secondary">
                  <span>Diterbitkan oleh: <strong className="text-on-surface">{item.penulis_nama}</strong></span>
                  <span className="font-medium text-primary">RT {item.rt} / RW {item.rw}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Modal Terbitkan Pengumuman */}
      {isModalOpen && (
        <div ref={isModalOpenRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in duration-200">
          <div className="bg-white border border-border-input w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <header className="flex items-center justify-between p-4 border-b border-border-primary bg-surface">
              <h3 className="font-headline text-base font-bold text-on-surface">
                Terbitkan Pengumuman Lingkungan Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup jendela"
                className="shrink-0 w-11 h-11 rounded flex items-center justify-center text-on-surface-secondary hover:text-primary"
              >
                <X size={20} weight="bold" />
              </button>
            </header>

            <form onSubmit={handlePublish} className="p-4 flex flex-col gap-4 overflow-y-auto">
              {modalError && (
                <div className="p-3 rounded bg-rose-50 border border-rose-200 text-expense-text text-xs flex items-center gap-2">
                  <WarningCircle size={16} weight="bold" className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="f-judul-pengumuman" className="text-xs font-semibold text-on-surface">Judul Pengumuman</label>
                <input id="f-judul-pengumuman"
                  type="text"
                  required
                  placeholder="Contoh: Kerja Bakti Saluran Air Menyambut Musim Hujan"
                  value={formState.judul}
                  onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
                  className="min-h-[52px] px-3.5 rounded border border-border-input text-base bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="f-kategori" className="text-xs font-semibold text-on-surface">Kategori</label>
                  <select id="f-kategori"
                    value={formState.kategori}
                    onChange={(e) => setFormState({ ...formState, kategori: e.target.value })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  >
                    <option value="Kerja Bakti">Kerja Bakti</option>
                    <option value="Kesehatan">Kesehatan & Posyandu</option>
                    <option value="Rapat Warga">Rapat Warga</option>
                    <option value="Keamanan">Keamanan Lingkungan</option>
                    <option value="Sosial & Bantuan">Sosial & Bantuan</option>
                    <option value="Informasi Umum">Informasi Umum</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="f-tanggal-kegiatan-opsional" className="text-xs font-semibold text-on-surface">Tanggal Kegiatan (Opsional)</label>
                  <input id="f-tanggal-kegiatan-opsional"
                    type="date"
                    value={formState.tanggal_kegiatan}
                    onChange={(e) => setFormState({ ...formState, tanggal_kegiatan: e.target.value })}
                    className="min-h-[52px] px-3 rounded border border-border-input text-base bg-white"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="f-titik-lokasi-opsional" className="text-xs font-semibold text-on-surface">Titik Lokasi (Opsional)</label>
                <input id="f-titik-lokasi-opsional"
                  type="text"
                  placeholder="Contoh: Pos Ronda Blok A & Saluran Air Utama"
                  value={formState.lokasi_kegiatan}
                  onChange={(e) => setFormState({ ...formState, lokasi_kegiatan: e.target.value })}
                  className="min-h-[52px] px-3.5 rounded border border-border-input text-base bg-white"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="f-isi-pengumuman-lengkap" className="text-xs font-semibold text-on-surface">Isi Pengumuman Lengkap</label>
                <textarea id="f-isi-pengumuman-lengkap"
                  rows={4}
                  required
                  placeholder="Tuliskan detail informasi, perlengkapan yang perlu dibawa, dan imbauan kepada warga..."
                  value={formState.isi}
                  onChange={(e) => setFormState({ ...formState, isi: e.target.value })}
                  className="p-3 rounded border border-border-input text-base resize-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-on-surface">
                  Gambar / Poster Agenda (Opsional, otomatis dikompresi)
                </label>
                <label className="border-2 border-dashed border-border-interactive hover:border-brand-blue rounded-lg p-3 flex items-center gap-2.5 cursor-pointer bg-surface-snow transition-colors">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleBannerChange}
                    className="hidden"
                  />
                  <UploadSimple size={20} weight="duotone" className="text-brand-blue-press shrink-0" />
                  <span className="text-xs font-medium text-slate-700 truncate">
                    {bannerFile ? `${bannerFile.name} (${Math.round(bannerFile.size / 1024)} KB)` : "Pilih gambar/poster kegiatan (JPG, PNG, WEBP)"}
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[44px] px-4 rounded bg-primary text-on-primary font-semibold text-xs mt-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isSubmitting ? "Menerbitkan..." : "Terbitkan Pengumuman Sekarang"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
