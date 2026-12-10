"use client";

import React, { useState, useEffect, useCallback } from "react";
import { SiLiman } from "@/components/ui/SiLiman";
import {
  ChatCircleDots,
  Plus,
  MapPin,
  PaperPlaneTilt,
  ArrowsClockwise,
  X,
  WarningCircle,
  UploadSimple,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { uploadPrivateDocument } from "@/lib/supabase/storage";
import { compressImage } from "@/lib/imageCompression";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import type { AduanWarga, StatusAduan } from "@/types/database";

export default function AduanPage() {
  const { user, profile } = useCurrentUser();
  const [filterCategory, setFilterCategory] = useState("all");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [aduanList, setAduanList] = useState<AduanWarga[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);

  const [formState, setFormState] = useState({
    judul: "",
    kategori: "Infrastruktur",
    lokasi: "",
    deskripsi: "",
    nama_pelapor: "",
  });

  useEffect(() => {
    return () => {
      if (fotoPreview && fotoPreview.startsWith("blob:")) {
        URL.revokeObjectURL(fotoPreview);
      }
    };
  }, [fotoPreview]);

  const handleFotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Lampiran aduan harus berupa gambar (JPG, PNG, WEBP).");
      return;
    }
    setErrorMessage(null);
    const compressed = await compressImage(file, { maxWidth: 1280, quality: 0.75 });
    setFotoFile(compressed);
    if (fotoPreview && fotoPreview.startsWith("blob:")) {
      URL.revokeObjectURL(fotoPreview);
    }
    setFotoPreview(URL.createObjectURL(compressed));
  };

  const fetchAduanData = useCallback(async () => {
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("aduan_warga")
        .select("id, judul, deskripsi, kategori, lokasi, status, tanggapan_pengurus, foto_url, created_at, updated_at, nama_pelapor, user_id")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      setAduanList((data as unknown as AduanWarga[]) || []);
    } catch (err) {
      console.warn("Gagal memuat aduan warga:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAduanData();
  }, [fetchAduanData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();
      const pelaporName =
        formState.nama_pelapor.trim() || profile?.nama_lengkap || "Warga Lingkungan";

      let uploadedFotoUrl: string | null = null;
      if (fotoFile && user?.id) {
        const upRes = await uploadPrivateDocument(user.id, "aduan", fotoFile);
        if (upRes.path) {
          uploadedFotoUrl = upRes.path;
        }
      }

      const { data, error } = await (supabase.from("aduan_warga") as any)
        .insert({
          user_id: user?.id || null,
          nama_pelapor: pelaporName,
          blok_pelapor: profile?.alamat_blok || null,
          kategori: formState.kategori,
          judul: formState.judul,
          lokasi: formState.lokasi,
          deskripsi: formState.deskripsi,
          foto_url: uploadedFotoUrl,
          status: "baru",
        })
        .select("id, judul, deskripsi, kategori, lokasi, status, tanggapan_pengurus, foto_url, created_at, updated_at, nama_pelapor, user_id")
        .single();

      if (error) throw error;

      // Instant optimistic UI prepend without re-fetch waterfall
      if (data) {
        setAduanList((prev) => [data as AduanWarga, ...prev]);
      }

      setFormState({
        judul: "",
        kategori: "Infrastruktur",
        lokasi: "",
        deskripsi: "",
        nama_pelapor: "",
      });
      setFotoFile(null);
      setFotoPreview(null);
      setIsFormOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengirim laporan aduan.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: StatusAduan) => {
    if (updatingId) return;
    setUpdatingId(id);
    const nowIso = new Date().toISOString();

    // Instant optimistic UI update
    setAduanList((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: newStatus, updated_at: nowIso } : item
      )
    );

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("aduan_warga")
        .update({
          status: newStatus,
          updated_at: nowIso,
        })
        .eq("id", id);

      if (error) throw error;
    } catch (err) {
      console.error("Gagal memperbarui status aduan:", err);
      fetchAduanData();
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered = aduanList.filter((item) => {
    if (filterCategory === "all") return true;
    return item.kategori.toLowerCase() === filterCategory.toLowerCase();
  });

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* 1. Page Header & Primary Action */}
      <section
        aria-labelledby="page-heading"
        className="bg-white border border-border-primary border-t-[3px] border-t-logo-sky rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="flex items-center gap-4">
          <span className="hidden sm:block shrink-0"><SiLiman pose="melayani" width={88} /></span>
          <div className="flex flex-col gap-1 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-badge bg-sunshine-container text-sunshine-text font-label text-xs font-semibold">
                Kanal Aspirasi & Ketertiban
              </span>
              <span className="font-label text-xs font-medium text-on-surface-secondary">
                Layanan Tanggap Cepat RT/RW
              </span>
            </div>

            <h1
              id="page-heading"
              className="font-headline text-2xl sm:text-headline-lg font-bold text-on-surface"
            >
              Laporan & Aduan Warga
            </h1>
            <p className="font-body text-body-md text-on-surface-secondary">
              Sampaikan kendala fasilitas umum, saluran air, lampu jalan, dan ketertiban lingkungan secara transparan untuk segera ditindaklanjuti pengurus.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={fetchAduanData}
            title="Muat ulang data"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-on-surface-secondary hover:text-primary transition-colors shrink-0"
          >
            <ArrowsClockwise size={18} weight="bold" className={isLoading ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            onClick={() => setIsFormOpen(!isFormOpen)}
            aria-expanded={isFormOpen}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Plus size={18} weight="bold" className="shrink-0" />
            <span>Buat Laporan Baru</span>
          </button>
        </div>
      </section>

      {/* 2. Collapsible Quick Report Form */}
      {isFormOpen && (
        <section
          aria-labelledby="form-heading"
          className="bg-white border-2 border-primary/20 rounded-xl p-6 animate-in slide-in-from-top-4 duration-200"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-border-primary mb-4 gap-3">
            <div className="flex items-center gap-3">
              <SiLiman pose="melayani" width={64} className="shrink-0" />
              <div>
                <h2 id="form-heading" className="font-headline text-base font-bold text-on-surface">
                  Formulir Laporan Masalah Lingkungan
                </h2>
                <p className="font-body text-xs text-on-surface-secondary mt-0.5">
                  Petugas RT & Ketertiban siap menindaklanjuti kendala fasilitas warga.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              aria-label="Tutup formulir laporan"
              className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-control text-text-secondary hover:text-ink hover:bg-page-bg"
            >
              <X size={20} weight="bold" />
            </button>
          </div>

          {errorMessage && (
            <div className="mb-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-expense-text text-xs flex items-center gap-2">
              <WarningCircle size={16} weight="bold" className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="f-judul-ringkas-masalah" className="font-label text-sm font-semibold text-on-surface">
                  Judul Ringkas Masalah
                </label>
                <input id="f-judul-ringkas-masalah"
                  type="text"
                  required
                  placeholder="Contoh: Lampu Penerangan Gang 2 Padam"
                  value={formState.judul}
                  onChange={(e) => setFormState({ ...formState, judul: e.target.value })}
                  className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-input font-body text-base text-on-surface focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="f-kategori-masalah" className="font-label text-sm font-semibold text-on-surface">
                  Kategori Masalah
                </label>
                <select id="f-kategori-masalah"
                  value={formState.kategori}
                  onChange={(e) => setFormState({ ...formState, kategori: e.target.value })}
                  className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-input font-body text-base text-on-surface focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                >
                  <option value="Infrastruktur">Infrastruktur & Jalan</option>
                  <option value="Kebersihan">Kebersihan & Saluran Air</option>
                  <option value="Keamanan">Keamanan & Pos Ronda</option>
                  <option value="Penerangan">Penerangan Jalan</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="f-titik-lokasi-kendala" className="font-label text-sm font-semibold text-on-surface">
                  Titik Lokasi Kendala
                </label>
                <input id="f-titik-lokasi-kendala"
                  type="text"
                  required
                  placeholder="Contoh: Depan Rumah No. B-12 Gang 2"
                  value={formState.lokasi}
                  onChange={(e) => setFormState({ ...formState, lokasi: e.target.value })}
                  className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-input font-body text-base text-on-surface focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="f-nama-pelapor-opsional-boleh-dikosongkan" className="font-label text-sm font-semibold text-on-surface">
                  Nama Pelapor (Opsional / Boleh Dikosongkan)
                </label>
                <input id="f-nama-pelapor-opsional-boleh-dikosongkan"
                  type="text"
                  placeholder={profile?.nama_lengkap || "Nama Anda atau 'Warga'"}
                  value={formState.nama_pelapor}
                  onChange={(e) => setFormState({ ...formState, nama_pelapor: e.target.value })}
                  className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-input font-body text-base text-on-surface focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="f-uraian-lengkap-masalah" className="font-label text-sm font-semibold text-on-surface">
                Uraian Lengkap Masalah
              </label>
              <textarea id="f-uraian-lengkap-masalah"
                rows={3}
                required
                placeholder="Jelaskan kondisi kendala secara rinci agar pengurus dapat segera menyiapkan peralatan yang sesuai..."
                value={formState.deskripsi}
                onChange={(e) => setFormState({ ...formState, deskripsi: e.target.value })}
                className="w-full p-3.5 rounded-md bg-white border border-border-input font-body text-base text-on-surface focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber resize-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-sm font-semibold text-on-surface">
                Foto Kondisi Lapangan (Opsional, otomatis dikompresi)
              </label>
              <label className="border-2 border-dashed border-border-interactive hover:border-brand-blue rounded-lg p-3 flex items-center gap-3 cursor-pointer bg-surface-snow transition-colors">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFotoChange}
                  className="hidden"
                />
                <UploadSimple size={22} weight="duotone" className="text-brand-blue-press shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {fotoFile ? `${fotoFile.name} (${Math.round(fotoFile.size / 1024)} KB)` : "Pilih foto bukti kendala"}
                  </span>
                  <span className="text-xs text-slate-500">
                    Format JPG, PNG, WEBP (otomatis diperkecil di browser)
                  </span>
                </div>
              </label>
              {fotoPreview && (
                <img
                  src={fotoPreview}
                  alt="Pratinjau foto aduan"
                  className="mt-1 max-h-40 w-auto rounded-lg border border-slate-200 object-contain self-start"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-6 py-2.5 rounded bg-primary text-on-primary hover:bg-logo-sky font-label text-sm font-semibold inline-flex items-center justify-center gap-2 self-start disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <PaperPlaneTilt size={16} weight="bold" />
              <span>{isSubmitting ? "Mengirimkan Laporan..." : "Kirimkan Laporan ke Pengurus RT"}</span>
            </button>
          </form>
        </section>
      )}

      {/* 3. Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="font-label text-xs font-semibold text-on-surface-secondary flex items-center gap-1.5 shrink-0">
          Kategori:
        </span>
        {[
          { id: "all", label: "Semua Laporan" },
          { id: "Infrastruktur", label: "Infrastruktur" },
          { id: "Kebersihan", label: "Kebersihan" },
          { id: "Keamanan", label: "Keamanan" },
          { id: "Penerangan", label: "Penerangan" },
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilterCategory(c.id)}
            className={`min-h-[44px] px-4 py-1.5 rounded-badge font-label text-xs font-semibold whitespace-nowrap transition-all ${
              filterCategory === c.id
                ? "bg-primary text-on-primary shadow-sm"
                : "bg-white text-on-surface-secondary hover:text-on-surface border border-border-hairline"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* 4. Issue Cards Grid */}
      <section aria-labelledby="issues-heading" className="flex flex-col gap-4">
        <h2 id="issues-heading" className="sr-only">
          Daftar Aduan Warga
        </h2>

        {isLoading ? (
          <div className="p-12 text-center text-on-surface-secondary text-sm bg-white rounded-lg border border-border-hairline">
            Memuat daftar aduan warga...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 sm:p-12 text-center flex flex-col items-center justify-center gap-3 bg-white rounded-lg border border-border-hairline">
            <SiLiman pose="melayani" width={104} className="shrink-0" />
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Lingkungan Tertib & Bersih
            </h3>
            <p className="font-body text-xs sm:text-sm text-on-surface-secondary max-w-sm">
              {filterCategory !== "all"
                ? `Tidak ada laporan aduan warga untuk kategori ${filterCategory}.`
                : "Belum ada laporan atau aduan fasilitas dari warga saat ini. Seluruh sarana terpantau aman dan terkendali."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((aduan) => (
              <article
                key={aduan.id}
                className="bg-white border border-border-primary rounded-xl p-5 hover:border-primary-highlight transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold bg-surface-snow border border-border-hairline text-on-surface">
                      {aduan.kategori}
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-badge font-label text-xs font-semibold capitalize ${
                        aduan.status === "selesai"
                          ? "bg-mint-container text-mint-text border border-logo-mint/20"
                          : aduan.status === "diproses"
                          ? "bg-sunshine-container text-sunshine-text border border-sunshine-accent/20"
                          : "bg-surface-snow text-on-surface-secondary border border-border-hairline"
                      }`}
                    >
                      {aduan.status === "selesai"
                        ? "Selesai Ditangani"
                        : aduan.status === "diproses"
                        ? "Sedang Ditindaklanjuti"
                        : "Laporan Baru"}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-headline text-base font-bold text-on-surface">
                      {aduan.judul}
                    </h3>
                    <p className="font-body text-xs text-on-surface-secondary flex items-center gap-1.5 mt-1">
                      <MapPin size={16} weight="duotone" className="text-primary shrink-0" />
                      <span>{aduan.lokasi}</span>
                    </p>
                  </div>

                  <p className="font-body text-xs text-slate-700 bg-surface-snow p-3 rounded-lg border border-border-primary">
                    {aduan.deskripsi}
                  </p>

                  {aduan.tanggapan_pengurus && (
                    <div className="p-3 rounded-lg bg-mint-container/40 border border-logo-mint/20 text-xs">
                      <strong className="text-mint-text block mb-0.5">Tanggapan Pengurus:</strong>
                      <p className="text-slate-800">{aduan.tanggapan_pengurus}</p>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-border-primary flex items-center justify-between text-xs text-on-surface-secondary">
                  <span>Pelapor: {aduan.nama_pelapor}</span>
                  {profile?.role !== "warga" && aduan.status !== "selesai" && (
                    <button
                      type="button"
                      disabled={updatingId === aduan.id}
                      onClick={() =>
                        handleUpdateStatus(
                          aduan.id,
                          aduan.status === "baru" ? "diproses" : "selesai"
                        )
                      }
                      className="min-h-[44px] px-3.5 rounded-control bg-brand-blue-tint text-brand-blue-press border border-brand-blue-border text-label hover:bg-brand-blue hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {updatingId === aduan.id
                        ? "Menyimpan..."
                        : aduan.status === "baru"
                        ? "Proses Laporan"
                        : "Tandai Selesai"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
