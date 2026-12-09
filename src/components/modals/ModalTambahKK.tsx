"use client";

import React, { useState } from "react";
import {
  X,
  Plus,
  UploadSimple,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import { uploadPrivateDocument } from "@/lib/supabase/storage";
import { compressImage } from "@/lib/imageCompression";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { tambahKartuKeluargaAction } from "@/app/actions/warga";
import { validateNIK, validateNomorKK, validateDocumentFile } from "@/lib/validation";
import type { KartuKeluarga } from "@/types/database";

interface ModalTambahKKProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitSuccess?: (newKK?: KartuKeluarga) => void;
}

export function ModalTambahKK({
  isOpen,
  onClose,
  onSubmitSuccess,
}: ModalTambahKKProps) {
  const { user, profile } = useCurrentUser();
  const [formData, setFormData] = useState({
    nomor_kk: "",
    nama_kepala: "",
    nik_kepala: "",
    alamat_blok: "",
    no_wa: "",
    status_hunian: "Tetap",
    jenis_kelamin: "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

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
        setErrorMessage(validation.error || "Format atau ukuran berkas tidak valid.");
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

    // 1. Strict Input Validation (16 Digits Numeric)
    const valKK = validateNomorKK(formData.nomor_kk);
    if (!valKK.isValid) {
      setErrorMessage(valKK.error || "Nomor KK tidak valid.");
      setIsSubmitting(false);
      return;
    }

    const valNIK = validateNIK(formData.nik_kepala);
    if (!valNIK.isValid) {
      setErrorMessage(valNIK.error || "NIK Kepala Keluarga tidak valid.");
      setIsSubmitting(false);
      return;
    }

    if (file) {
      const valFile = validateDocumentFile(file);
      if (!valFile.isValid) {
        setErrorMessage(valFile.error || "Berkas tidak valid.");
        setIsSubmitting(false);
        return;
      }
    }

    try {
      let scanUrl: string | null = null;

      // 2. Upload scan file if provided
      if (file && user?.id) {
        const uploadRes = await uploadPrivateDocument(user.id, "kk", file);
        if (uploadRes.path) {
          scanUrl = uploadRes.path;
        }
      }

      // 3. Invoke Server Action
      const res = await tambahKartuKeluargaAction({
        nomor_kk: formData.nomor_kk,
        nama_kepala: formData.nama_kepala,
        nik_kepala: formData.nik_kepala,
        alamat_blok: formData.alamat_blok,
        no_wa: formData.no_wa,
        status_hunian: formData.status_hunian,
        jenis_kelamin: formData.jenis_kelamin,
        scan_kk_url: scanUrl,
      });

      if (!res.success) {
        throw new Error(res.error || "Gagal menyimpan data Kartu Keluarga.");
      }

      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        onClose();
        if (onSubmitSuccess) onSubmitSuccess(res.data as KartuKeluarga);
      }, 900);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal menyimpan data Kartu Keluarga.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white border border-[#E2E8F0] w-full max-w-lg rounded-t-2xl sm:rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Mobile Drag Indicator */}
        <div className="sm:hidden w-12 h-1.5 bg-[#E2E8F0] rounded-full mx-auto mt-2.5 mb-1" />

        {/* Modal Header */}
        <header className="flex items-center justify-between gap-3 p-4 sm:p-6 pb-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-xs font-semibold text-[#0369A1]">
              Kependudukan • RT {profile?.rt || "006"} / RW {profile?.rw || "003"}
            </span>
            <h2 className="font-headline text-lg sm:text-headline-md font-bold text-slate-900">
              Formulir Pendaftaran Kartu Keluarga (KK)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form"
            className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-white border border-[#E2E8F0] text-slate-500 hover:text-slate-900 min-h-[44px] min-w-[44px]"
          >
            <X size={20} weight="bold" aria-hidden="true" />
          </button>
        </header>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto">
          {errorMessage && (
            <div className="mb-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 text-xs">
              <WarningCircle size={18} weight="bold" className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isSuccess ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-xl bg-[#ECFDF5] border border-emerald-200 text-[#059669] flex items-center justify-center mx-auto">
                <CheckCircle size={32} weight="duotone" className="text-[#059669]" />
              </div>
              <h3 className="font-headline text-lg font-bold text-slate-900">
                Data KK Berhasil Disimpan
              </h3>
              <p className="font-body text-sm text-slate-600 max-w-sm mx-auto">
                Kartu Keluarga baru telah terdaftar di database kependudukan RT {profile?.rt || "006"} / RW {profile?.rw || "003"}.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="m2-nokk"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  Nomor Kartu Keluarga (16 Digit Numerik)
                </label>
                <input
                  id="m2-nokk"
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  required
                  pattern="[0-9]{16}"
                  placeholder="16 digit nomor Kartu Keluarga"
                  value={formData.nomor_kk}
                  onChange={(e) => setFormData({ ...formData, nomor_kk: e.target.value.replace(/\D/g, "") })}
                  className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="m2-kepala"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    Nama Kepala Keluarga
                  </label>
                  <input
                    id="m2-kepala"
                    type="text"
                    required
                    placeholder="Nama lengkap kepala KK"
                    value={formData.nama_kepala}
                    onChange={(e) => setFormData({ ...formData, nama_kepala: e.target.value })}
                    className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="m2-nik"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    NIK Kepala Keluarga (16 Digit Numerik)
                  </label>
                  <input
                    id="m2-nik"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    required
                    pattern="[0-9]{16}"
                    placeholder="16 digit NIK kepala keluarga"
                    value={formData.nik_kepala}
                    onChange={(e) => setFormData({ ...formData, nik_kepala: e.target.value.replace(/\D/g, "") })}
                    className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="m2-blok"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    Alamat / Blok Rumah
                  </label>
                  <input
                    id="m2-blok"
                    type="text"
                    required
                    placeholder="Contoh: Blok B2 No. 14"
                    value={formData.alamat_blok}
                    onChange={(e) => setFormData({ ...formData, alamat_blok: e.target.value })}
                    className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="m2-wa"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    No. WhatsApp Kontak
                  </label>
                  <input
                    id="m2-wa"
                    type="tel"
                    required
                    placeholder="Nomor WhatsApp aktif warga"
                    value={formData.no_wa}
                    onChange={(e) => setFormData({ ...formData, no_wa: e.target.value })}
                    className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="m2-jenis-kelamin"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  Jenis Kelamin Kepala Keluarga
                </label>
                <select
                  id="m2-jenis-kelamin"
                  required
                  value={formData.jenis_kelamin}
                  onChange={(e) => setFormData({ ...formData, jenis_kelamin: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                >
                  <option value="" disabled>
                    Pilih jenis kelamin
                  </option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="m2-status-hunian"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  Status Hunian
                </label>
                <select
                  id="m2-status-hunian"
                  value={formData.status_hunian}
                  onChange={(e) => setFormData({ ...formData, status_hunian: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-800 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                >
                  <option value="Tetap">Rumah Sendiri (Tetap)</option>
                  <option value="Kontrak">Sewa / Kontrak</option>
                  <option value="Kos">Kos</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-label text-sm font-semibold text-slate-800">
                  Unggah Berkas Scan Kartu Keluarga (KK)
                </label>
                <div className="relative border-2 border-dashed border-[#CBD5E1] hover:border-[#0369A1] rounded-lg p-4 text-center cursor-pointer transition-colors bg-[#F8FAFC]">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={handleFileChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <div className="flex flex-col items-center gap-1.5 pointer-events-none">
                    <UploadSimple size={28} weight="duotone" className="text-[#0369A1]" />
                    <span className="font-label text-xs font-semibold text-slate-800">
                      {file ? file.name : "Pilih atau seret scan Kartu Keluarga"}
                    </span>
                    <span className="font-body text-[11px] text-slate-500">
                      Format JPG, PNG, atau PDF (Maksimal 5MB)
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-6 py-3 rounded-md bg-[#0369A1] text-white hover:bg-[#0284C7] font-label text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus size={18} weight="bold" />
                <span>{isSubmitting ? "Menyimpan Data..." : "Simpan Data Kartu Keluarga"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
