"use client";

import { useDialogFocus } from "@/components/ui/Modal";
import React, { useState, useRef } from "react";
import {
  X,
  Key,
  Lock,
  Eye,
  EyeSlash,
  Check,
  WarningCircle,
  ArrowsClockwise,
} from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";

interface ModalUbahPasswordProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ModalUbahPassword({ isOpen, onClose }: ModalUbahPasswordProps) {
  const [passwordBaru, setPasswordBaru] = useState("");
  const [konfirmasiPassword, setKonfirmasiPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(isOpen, dialogRef, () => handleResetAndClose());

  if (!isOpen) return null;

  const handleResetAndClose = () => {
    setPasswordBaru("");
    setKonfirmasiPassword("");
    setErrorMessage(null);
    setSuccessMessage(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanPass = passwordBaru.trim();
    const cleanConfirm = konfirmasiPassword.trim();

    if (cleanPass.length < 6) {
      setErrorMessage("Kata sandi baru minimal 6 karakter.");
      return;
    }

    if (cleanPass !== cleanConfirm) {
      setErrorMessage("Konfirmasi kata sandi tidak cocok. Harap periksa kembali.");
      return;
    }

    setIsLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: cleanPass,
      });

      if (error) {
        throw new Error(error.message || "Gagal memperbarui kata sandi.");
      }

      setSuccessMessage("Kata sandi berhasil diperbarui. Silakan gunakan sandi baru untuk login selanjutnya.");
      setPasswordBaru("");
      setKonfirmasiPassword("");
      setTimeout(() => {
        handleResetAndClose();
      }, 2000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat mengubah kata sandi.";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 animate-in fade-in duration-200">
      <div className="bg-white border border-border-primary w-full max-w-md rounded-2xl shadow-xl overflow-hidden flex flex-col">
        {/* Header */}
        <header className="flex items-center justify-between p-4 sm:p-5 border-b border-border-primary bg-page-bg">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-sky-100 text-brand-blue-press flex items-center justify-center">
              <Key size={20} weight="duotone" />
            </span>
            <div>
              <h2 className="font-headline text-base font-bold text-slate-900">
                Ubah Kata Sandi
              </h2>
              <p className="text-xs text-slate-500">
                Perbarui kata sandi akun Anda untuk keamanan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Tutup jendela"
            className="shrink-0 w-11 h-11 rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors"
          >
            <X size={16} weight="bold" />
          </button>
        </header>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 flex flex-col gap-4 text-xs sm:text-sm">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <WarningCircle size={18} weight="bold" className="text-rose-600 shrink-0 mt-0.5" />
              <span className="text-xs leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-2">
              <Check size={18} weight="bold" className="text-emerald-600 shrink-0 mt-0.5" />
              <span className="text-xs leading-relaxed font-semibold">{successMessage}</span>
            </div>
          )}

          {/* New Password */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Kata Sandi Baru <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Lock size={16} weight="bold" />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={passwordBaru}
                onChange={(e) => setPasswordBaru(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeSlash size={16} weight="bold" /> : <Eye size={16} weight="bold" />}
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Konfirmasi Kata Sandi Baru <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Lock size={16} weight="bold" />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={konfirmasiPassword}
                onChange={(e) => setKonfirmasiPassword(e.target.value)}
                placeholder="Ulangi kata sandi baru"
                className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-base sm:text-base focus:ring-[3px] focus:ring-brand-amber focus:border-brand-amber outline-none"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Tips: Gunakan kombinasi huruf dan angka agar akun Anda tetap aman.
          </p>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 mt-1">
            <button
              type="button"
              onClick={handleResetAndClose}
              disabled={isLoading}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isLoading || !passwordBaru || !konfirmasiPassword}
              className={`px-5 py-2.5 rounded-lg text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all ${
                isLoading || !passwordBaru || !konfirmasiPassword
                  ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                  : "bg-brand-blue hover:bg-brand-blue active:scale-[0.99]"
              }`}
            >
              {isLoading ? (
                <>
                  <ArrowsClockwise size={15} weight="bold" className="animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check size={15} weight="bold" />
                  <span>Simpan Kata Sandi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
