"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useEffect, useRef } from "react";
import { SiLiman } from "@/components/ui/SiLiman";
import {
  X,
  PaperPlaneTilt,
  UploadSimple,
  CheckCircle,
  WarningCircle,
  ShieldWarning,
  WhatsappLogo,
} from "@/components/ui/icons";
import { uploadPrivateDocument } from "@/lib/supabase/storage";
import { compressImage } from "@/lib/imageCompression";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { submitSuratPengantarAction } from "@/app/actions/surat";
import { getPengaturanLingkunganAction } from "@/app/actions/iuran";
import { validateNIK, validateNomorKK, validateDocumentFile } from "@/lib/validation";
import { formatWhatsAppUrl, maskNik } from "@/lib/utils";
import type { PengaturanLingkungan, SuratPengantar } from "@/types/database";

interface ModalAjukanSuratProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitSuccess?: (newSurat?: SuratPengantar) => void;
}

export function ModalAjukanSurat({
  isOpen,
  onClose,
  onSubmitSuccess,
}: ModalAjukanSuratProps) {
  const { user, profile } = useCurrentUser();
  const [formData, setFormData] = useState({
    jenis_surat: "Surat Pengantar Pembuatan KTP Baru",
    nama_pemohon: "",
    nik_pemohon: "",
    nomor_kk: "",
    keperluan: "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [pengaturan, setPengaturan] = useState<PengaturanLingkungan | null>(null);

  useEffect(() => {
    let mounted = true;
    getPengaturanLingkunganAction().then((res) => {
      if (mounted && res.success && res.data) {
        setPengaturan(res.data);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const isPengurus =
    profile?.role && ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);
  const isVerified = profile?.status_verifikasi === "terverifikasi" || isPengurus;

  useEffect(() => {
    if (profile) {
      setFormData((prev) => ({
        ...prev,
        nama_pemohon: prev.nama_pemohon || profile.nama_lengkap || "",
        nik_pemohon: prev.nik_pemohon || profile.nik || "",
        nomor_kk: prev.nomor_kk || profile.nomor_kk || "",
      }));
    }
  }, [profile]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isOpen, dialogRef, onClose);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      const compressedFile = selectedFile.type.startsWith("image/")
        ? await compressImage(selectedFile, { maxWidth: 1280, quality: 0.75 })
        : selectedFile;
      const validation = validateDocumentFile(compressedFile);
      if (!validation.isValid) {
        setErrorMessage(validation.error || "Berkas tidak valid.");
        e.target.value = "";
        setFile(null);
        return;
      }
      setFile(compressedFile);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    // 1. Controlled Resident Access Check
    if (!isVerified) {
      setErrorMessage(
        "Akses Dibatasi: Akun Anda berstatus 'Menunggu Verifikasi Pengurus RT'. Permohonan surat hanya dapat diajukan setelah NIK & KK diverifikasi oleh pengurus."
      );
      setIsSubmitting(false);
      return;
    }

    // 2. Strict Input Validation (NIK, KK, File)
    const nikVal = validateNIK(formData.nik_pemohon);
    if (!nikVal.isValid) {
      setErrorMessage(nikVal.error || "NIK tidak valid.");
      setIsSubmitting(false);
      return;
    }

    const kkVal = validateNomorKK(formData.nomor_kk);
    if (!kkVal.isValid) {
      setErrorMessage(kkVal.error || "Nomor KK tidak valid.");
      setIsSubmitting(false);
      return;
    }

    if (file) {
      const fileVal = validateDocumentFile(file);
      if (!fileVal.isValid) {
        setErrorMessage(fileVal.error || "Berkas lampiran tidak valid.");
        setIsSubmitting(false);
        return;
      }
    }

    try {
      let docUrl: string | null = null;

      // 3. Upload supporting file to private storage if present
      if (file && user?.id) {
        const uploadRes = await uploadPrivateDocument(user.id, "surat", file);
        if (uploadRes.error) {
          console.warn("Upload lampiran gagal, melanjutkan tanpa file:", uploadRes.error);
        } else {
          docUrl = uploadRes.path;
        }
      }

      // 4. Submit via Server Action
      const res = await submitSuratPengantarAction({
        nama_pemohon: formData.nama_pemohon,
        nik_pemohon: formData.nik_pemohon,
        nomor_kk: formData.nomor_kk,
        jenis_surat: formData.jenis_surat,
        keperluan: formData.keperluan,
        dokumen_syarat_url: docUrl,
      });

      if (!res.success) {
        throw new Error(res.error || "Gagal mengajukan surat pengantar.");
      }

      setIsSuccess(true);
      if (onSubmitSuccess) onSubmitSuccess(res.data as SuratPengantar);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal mengajukan permohonan surat.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-ink/50 animate-in fade-in duration-200">
      <div className="bg-white border border-border-primary w-full max-w-lg rounded-t-2xl sm:rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Mobile Drag Indicator */}
        <div className="sm:hidden w-12 h-1.5 bg-border-primary rounded-full mx-auto mt-2.5 mb-1" />

        {/* Modal Header */}
        <header className="flex items-center justify-between gap-3 p-4 sm:p-6 pb-3 border-b border-border-primary bg-page-bg">
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-xs font-semibold text-brand-blue-press">
              Layanan Administrasi RT {profile?.rt || "006"} / RW {profile?.rw || "003"}, Desa Munjul
            </span>
            <h2 className="font-headline text-lg sm:text-headline-md font-bold text-slate-900">
              Formulir Permohonan Surat Pengantar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-border-primary text-slate-500 hover:text-slate-900 min-h-[44px] min-w-[44px]"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </header>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto">
          {/* Anti-Fake Account Warning Notice if Unverified */}
          {!isVerified && (
            <div className="mb-4 p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2.5 text-xs">
              <ShieldWarning size={22} weight="duotone" className="text-amber-600 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold text-amber-800">
                  Status Akun: Menunggu Verifikasi Pengurus RT
                </span>
                <span>
                  Identitas kependudukan Anda sedang dalam antrean verifikasi pengurus RT/RW. Pengajuan surat pengantar resmi baru dapat diproses setelah akun Anda diverifikasi.
                </span>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="mb-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 text-xs">
              <WarningCircle size={18} weight="bold" className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isSuccess ? (
            <div className="py-5 text-center space-y-4 flex flex-col items-center">
              <SiLiman pose="verifikasi" width={96} className="shrink-0" />
              <div className="w-12 h-12 rounded-xl bg-brand-green-tint border border-emerald-200 text-brand-green-dark flex items-center justify-center mx-auto">
                <CheckCircle size={28} weight="duotone" className="text-brand-green-dark" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-headline text-lg font-bold text-slate-900">
                  Permohonan Surat Berhasil Dikirim!
                </h3>
                <p className="font-body text-xs text-slate-600 max-w-sm mx-auto">
                  Permohonan telah diteruskan ke antrean persetujuan Ketua RT 006 / RW 003, Desa Munjul. Anda dapat mengabari Ketua RT via WhatsApp agar segera diproses.
                </p>
              </div>

              <div className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-left flex flex-col gap-1.5">
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">Nama Pemohon:</span>
                  <span className="font-semibold text-slate-800">{formData.nama_pemohon}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">NIK (Tersamarkan):</span>
                  <span className="font-mono text-slate-800">{maskNik(formData.nik_pemohon)}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">Jenis Surat:</span>
                  <span className="font-semibold text-slate-800">{formData.jenis_surat}</span>
                </div>
                <div className="flex justify-between pt-0.5">
                  <span className="text-slate-500">Keperluan:</span>
                  <span className="font-medium text-slate-800 max-w-[200px] truncate">{formData.keperluan}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-2">
                <a
                  href={formatWhatsAppUrl(
                    pengaturan?.no_wa_ketua_rt || "6281234567891",
                    `Halo Ketua RT 006 / RW 003 Desa Munjul, saya telah mengajukan permohonan surat pengantar di portal LIMAN PINTAR.\n\nDetail Permohonan:\n- Nama: ${formData.nama_pemohon}\n- NIK: ${maskNik(formData.nik_pemohon)}\n- Jenis Surat: ${formData.jenis_surat}\n- Keperluan: ${formData.keperluan}\n\nMohon dicek dan diberikan persetujuan melalui sistem LIMAN PINTAR. Terima kasih.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-green-dark hover:bg-brand-green-dark text-white text-xs font-bold shadow-sm transition-all"
                >
                  <WhatsappLogo size={18} weight="fill" />
                  <span>Konfirmasi via WhatsApp Ketua RT</span>
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setIsSuccess(false);
                    onClose();
                  }}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="m1-jenis"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  Jenis Surat Pengantar
                </label>
                <select
                  id="m1-jenis"
                  value={formData.jenis_surat}
                  onChange={(e) => setFormData({ ...formData, jenis_surat: e.target.value })}
                  className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                >
                  <option value="Surat Pengantar Pembuatan KTP Baru">
                    Surat Pengantar Pembuatan KTP Baru
                  </option>
                  <option value="Surat Keterangan Domisili Tinggal">
                    Surat Keterangan Domisili Tinggal
                  </option>
                  <option value="Surat Keterangan Usaha (SKU)">
                    Surat Keterangan Usaha (SKU)
                  </option>
                  <option value="Surat Pengantar SKCK Kepolisian">
                    Surat Pengantar SKCK Kepolisian
                  </option>
                  <option value="Surat Keterangan Tidak Mampu (SKTM)">
                    Surat Keterangan Tidak Mampu (SKTM)
                  </option>
                  <option value="Surat Keterangan Kematian">
                    Surat Keterangan Kematian
                  </option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="m1-nama"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    Nama Pemohon
                  </label>
                  <input
                    id="m1-nama"
                    type="text"
                    required
                    placeholder="Nama Lengkap Sesuai KTP"
                    value={formData.nama_pemohon}
                    onChange={(e) => setFormData({ ...formData, nama_pemohon: e.target.value })}
                    className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="m1-nik"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    NIK Pemohon (16 Digit Numerik)
                  </label>
                  <input
                    id="m1-nik"
                    type="text"
                    maxLength={16}
                    required
                    pattern="[0-9]{16}"
                    placeholder="16 Digit Angka NIK KTP"
                    value={formData.nik_pemohon}
                    onChange={(e) => setFormData({ ...formData, nik_pemohon: e.target.value.replace(/\D/g, "") })}
                    className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="m1-kk"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  Nomor Kartu Keluarga (16 Digit Numerik)
                </label>
                <input
                  id="m1-kk"
                  type="text"
                  maxLength={16}
                  required
                  pattern="[0-9]{16}"
                  placeholder="16 Digit Angka Nomor KK"
                  value={formData.nomor_kk}
                  onChange={(e) => setFormData({ ...formData, nomor_kk: e.target.value.replace(/\D/g, "") })}
                  className="w-full min-h-[52px] px-3.5 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="m1-keperluan"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  Keperluan / Alasan Permohonan
                </label>
                <textarea
                  id="m1-keperluan"
                  rows={3}
                  required
                  placeholder="Jelaskan secara ringkas maksud dan tujuan surat..."
                  value={formData.keperluan}
                  onChange={(e) => setFormData({ ...formData, keperluan: e.target.value })}
                  className="w-full p-3.5 rounded-md bg-white border border-border-interactive font-body text-base text-slate-800 focus:border-brand-amber focus:outline-none focus:ring-[3px] focus:ring-brand-amber resize-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-sm font-semibold text-slate-800">
                  Lampiran Berkas Pendukung (KTP/KK)
                </label>
                <div className="relative border-2 border-dashed border-border-interactive hover:border-brand-blue rounded-lg p-4 text-center cursor-pointer transition-colors bg-page-bg">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    aria-label="Pilih berkas lampiran (JPG, PNG, atau PDF)"
                    onChange={handleFileChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <div className="flex flex-col items-center gap-1.5 pointer-events-none">
                    <UploadSimple size={28} weight="duotone" className="text-brand-blue-press" />
                    <span className="font-label text-xs font-semibold text-slate-800">
                      {file ? file.name : "Pilih atau seret berkas KTP / KK"}
                    </span>
                    <span className="font-body text-xs text-slate-500">
                      Format JPG, PNG, atau PDF (Maksimal 5MB)
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !isVerified}
                className={`w-full min-h-[48px] px-6 py-3 rounded-md font-label text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] mt-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                  !isVerified
                    ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                    : "bg-brand-blue text-white hover:bg-brand-blue"
                }`}
              >
                <PaperPlaneTilt size={18} weight="bold" />
                <span>
                  {isSubmitting
                    ? "Mengirimkan Permohonan..."
                    : !isVerified
                    ? "Menunggu Verifikasi Pengurus RT"
                    : "Kirim Permohonan Surat"}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
