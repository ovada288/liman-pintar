"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle,
  ShieldCheck,
  ArrowRight,
  User,
  LockKey,
  Eye,
  EyeSlash,
  WarningCircle,
  UserCircle,
  Clock,
  Key,
  X,
  EnvelopeSimple,
  PaperPlaneTilt,
} from "@phosphor-icons/react";
import { LimanLogo } from "@/components/ui/LimanLogo";
import {
  loginAction,
  requestPasswordResetAction,
  checkAccountLockStatusAction,
} from "@/app/actions/auth";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get("redirect") || "";
  const reason = searchParams.get("reason") || "";
  const isSessionExpired = reason === "session_expired";

  const [role, setRole] = useState<"warga" | "pengurus">("warga");
  const [emailOrNik, setEmailOrNik] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Lockout & Error States
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [unlockTimeWIB, setUnlockTimeWIB] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);

  // Check lockout status against PostgreSQL (public.login_lockouts) via Service Role
  const checkLockStatus = useCallback(async (idToCheck: string) => {
    const clean = idToCheck.trim();
    if (!clean) return;

    try {
      const res = await checkAccountLockStatusAction(clean);
      if (res.isLocked && res.lockedUntil) {
        setIsLocked(true);
        setLockedUntil(res.lockedUntil);
        setUnlockTimeWIB(res.unlockTimeWIB || null);
        setAttemptsRemaining(0);
        setErrorMessage(
          res.error ||
            `Akun dikunci sementara selama 5 jam karena 5 kali percobaan masuk gagal. Silakan coba lagi pukul ${res.unlockTimeWIB || ""} atau gunakan tombol Buka Kunci via Email.`
        );
      } else {
        setIsLocked(false);
        setLockedUntil(null);
        setUnlockTimeWIB(null);
        setCountdownText(null);
        if (typeof res.attemptsRemaining === "number") {
          setAttemptsRemaining(res.attemptsRemaining);
        }
      }
    } catch (err) {
      console.warn("Gagal memeriksa status kunci akun:", err);
    }
  }, []);

  // Restore last-attempted identifier from localStorage and verify lockout on mount (survives F5 / browser restart / dev server restart)
  useEffect(() => {
    try {
      const savedId = localStorage.getItem("liman_last_login_id");
      if (savedId && savedId.trim()) {
        const cleanSaved = savedId.trim();
        setEmailOrNik(cleanSaved);
        checkLockStatus(cleanSaved);
      }
    } catch {
      // Ignore localStorage access restrictions
    }
  }, [checkLockStatus]);

  // Live countdown timer while account is locked (hours, minutes, seconds)
  useEffect(() => {
    if (!isLocked || !lockedUntil) {
      setCountdownText(null);
      return;
    }

    const calculateRemaining = () => {
      const targetTime = new Date(lockedUntil).getTime();
      const now = Date.now();
      const diff = targetTime - now;

      if (diff <= 0) {
        setIsLocked(false);
        setLockedUntil(null);
        setUnlockTimeWIB(null);
        setCountdownText(null);
        setErrorMessage(null);
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      const parts: string[] = [];
      if (hours > 0) parts.push(`${hours} Jam`);
      if (minutes > 0 || hours > 0) parts.push(`${minutes} Menit`);
      parts.push(`${seconds} Detik`);

      setCountdownText(parts.join(" "));
    };

    calculateRemaining();
    const timer = setInterval(calculateRemaining, 1000);
    return () => clearInterval(timer);
  }, [isLocked, lockedUntil]);

  // Forgot Password / Unlock Modal
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState("");
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    setIsLoading(true);
    setErrorMessage(null);

    const cleanId = emailOrNik.trim();
    if (cleanId) {
      try {
        localStorage.setItem("liman_last_login_id", cleanId);
      } catch {}
    }

    try {
      const res = await loginAction({
        identifier: cleanId,
        password: password,
        role: role,
        redirectPath: redirectPath,
      });

      if (!res.success) {
        setErrorMessage(res.error || "Gagal masuk. Periksa kembali kredensial Anda.");
        setIsLocked(!!res.isLocked);
        if (res.lockedUntil) {
          setLockedUntil(res.lockedUntil);
        }
        if (typeof res.attemptsRemaining === "number") {
          setAttemptsRemaining(res.attemptsRemaining);
        }
        return;
      }

      // Success
      if (res.redirectUrl) {
        router.push(res.redirectUrl);
      } else {
        router.push(role === "warga" ? "/beranda-warga" : "/");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Terjadi kendala jaringan saat memverifikasi akun.";
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingReset(true);
    setResetFeedback(null);

    try {
      const res = await requestPasswordResetAction(resetIdentifier);
      if (res.success) {
        setResetFeedback({ type: "success", message: res.message });
      } else {
        setResetFeedback({ type: "error", message: res.message || "Gagal memproses permohonan." });
      }
    } catch {
      setResetFeedback({
        type: "error",
        message: "Kendala jaringan saat memproses permohonan buka kunci.",
      });
    } finally {
      setIsSubmittingReset(false);
    }
  };

  const openResetModalWithCurrent = () => {
    setResetIdentifier(emailOrNik.trim());
    setResetFeedback(null);
    setIsResetModalOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F8FAFC] text-slate-800 font-body">
      {/* Centered Split Card Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-[960px] bg-white border border-[#E2E8F0] rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-sm">
          {/* Left Panel (Soft Sky Tint #F0F9FF) */}
          <section
            aria-labelledby="login-welcome-heading"
            className="md:col-span-5 bg-[#F0F9FF] border-b md:border-b-0 md:border-r border-[#E2E8F0] p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="flex flex-col gap-6">
              {/* Custom LIMAN PINTAR Emblem Logo */}
              <div className="flex items-center gap-3">
                <LimanLogo size={42} />
                <div className="flex flex-col">
                  <span className="font-headline text-lg font-bold tracking-tight text-slate-900">
                    LIMAN PINTAR
                  </span>
                  <span className="font-label text-xs font-semibold text-[#0369A1] uppercase tracking-wider">
                    Pelayanan Lingkungan RT 006 / RW 003, Desa Munjul
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <h1
                  id="login-welcome-heading"
                  className="font-headline text-xl sm:text-2xl font-bold text-slate-900 leading-snug"
                >
                  Pelayanan Warga & Administrasi Lingkungan Terpadu
                </h1>
                <p className="font-body text-sm text-slate-600">
                  Layanan permohonan surat pengantar resmi, pencatatan kas lingkungan terbuka, dan agenda warga.
                </p>
              </div>

              {/* Spot Illustration: Maskot Tim LIMAN PINTAR */}
              <div className="py-1 flex items-center justify-center">
                <img
                  src="/mascot/tim-liman-pintar.png"
                  alt="Maskot Tim LIMAN PINTAR"
                  className="h-[68px] sm:h-[88px] w-auto object-contain drop-shadow-sm select-none pointer-events-none animate-mascot"
                />
              </div>

              {/* 3 Clear Civic Bullets */}
              <ul className="flex flex-col gap-3 pt-1">
                <li className="flex items-start gap-2.5">
                  <CheckCircle size={20} weight="duotone" className="text-[#059669] shrink-0 mt-0.5" />
                  <span className="font-body text-sm text-slate-700">
                    Permohonan Surat Pengantar resmi bertanda tangan digital QR Code
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle size={20} weight="duotone" className="text-[#059669] shrink-0 mt-0.5" />
                  <span className="font-body text-sm text-slate-700">
                    Buku kas umum dan pencatatan iuran lingkungan yang terbuka
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle size={20} weight="duotone" className="text-[#059669] shrink-0 mt-0.5" />
                  <span className="font-body text-sm text-slate-700">
                    Informasi agenda kegiatan gotong royong dan kanal aduan fasilitas
                  </span>
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-sky-200/60 flex items-center gap-2 text-slate-600 text-xs">
              <ShieldCheck size={18} weight="duotone" className="text-[#0369A1] shrink-0" />
              <span className="font-label font-medium">Perlindungan data kependudukan sesuai UU PDP No. 27/2022</span>
            </div>
          </section>

          {/* Right Panel (Pure White #FFFFFF) */}
          <section
            aria-labelledby="login-form-heading"
            className="md:col-span-7 bg-white p-6 sm:p-8 flex flex-col justify-center gap-5"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="login-form-heading"
                className="font-headline text-2xl font-bold text-slate-900"
              >
                Masuk ke Akun
              </h2>
              <p className="font-body text-sm text-slate-600">
                Pilih peran di bawah ini dan masukkan kredensial terdaftar untuk mengakses layanan.
              </p>
            </div>

            {/* Role Selector Pills */}
            <div
              role="tablist"
              aria-label="Pilih peran masuk"
              className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={role === "warga"}
                onClick={() => setRole("warga")}
                className={`min-h-[44px] px-3 py-2 rounded font-label text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                  role === "warga"
                    ? "bg-white text-[#0369A1] border border-[#E2E8F0]"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <User size={18} weight="bold" />
                <span>Warga Mandiri</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={role === "pengurus"}
                onClick={() => setRole("pengurus")}
                className={`min-h-[44px] px-3 py-2 rounded font-label text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                  role === "pengurus"
                    ? "bg-white text-[#0369A1] border border-[#E2E8F0]"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ShieldCheck size={18} weight="bold" />
                <span>Pengurus RT / RW</span>
              </button>
            </div>

            {/* 0. Session Expired Friendly Notification Banner */}
            {isSessionExpired && !isLocked && !errorMessage && (
              <div
                role="status"
                className="p-4 rounded-xl border border-sky-300 bg-[#F0F9FF] text-[#0369A1] flex items-start gap-3 text-xs sm:text-sm animate-in fade-in duration-200"
              >
                <span className="p-2 rounded-lg bg-sky-100 text-[#0284C7] shrink-0 mt-0.5">
                  <Clock size={20} weight="duotone" />
                </span>
                <div className="flex flex-col gap-1">
                  <strong className="font-semibold text-slate-900 text-sm">
                    Sesi Akses Telah Berakhir
                  </strong>
                  <p className="text-slate-600 leading-relaxed text-xs">
                    Sesi login Anda telah berakhir demi keamanan (batas waktu akses 2 jam untuk Warga dan 12 jam untuk Pengurus). Silakan masuk kembali.
                  </p>
                </div>
              </div>
            )}

            {/* 1. Account Lockout Alert Banner (5 Hours Lock) */}
            {isLocked && (
              <div
                role="alert"
                className="p-4 rounded-xl border border-[#D97706] bg-[#FFFBEB] text-[#92400E] flex flex-col gap-3 text-sm animate-in fade-in duration-200"
              >
                <div className="flex items-start gap-3">
                  <span className="p-2 rounded-lg bg-amber-100 text-[#D97706] shrink-0 mt-0.5">
                    <LockKey size={22} weight="duotone" />
                  </span>
                  <div className="flex flex-col gap-1">
                    <strong className="font-semibold text-slate-900 text-sm">
                      Akses Masuk Terkunci Sementara (5 Jam)
                    </strong>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      {errorMessage ||
                        "Akun ini dikunci sementara selama 5 jam demi alasan keamanan setelah 5 kali percobaan masuk yang tidak sesuai."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/80 text-xs">
                  <span className="flex items-center gap-1.5 text-amber-900 font-semibold">
                    <Clock size={16} weight="bold" className="text-[#D97706]" />
                    <span>Sisa Waktu: {countdownText || "5 Jam"} {unlockTimeWIB ? `(Buka Pukul ${unlockTimeWIB})` : ""}</span>
                  </span>
                  <button
                    type="button"
                    onClick={openResetModalWithCurrent}
                    className="font-semibold text-[#0369A1] hover:underline flex items-center gap-1"
                  >
                    <Key size={14} weight="bold" />
                    <span>Buka Kunci via Email</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2. Standard Warning Banner (Remaining Attempts) */}
            {!isLocked && errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-[#D97706] bg-[#FFFBEB] text-[#92400E] flex items-start gap-2.5 text-xs animate-in fade-in duration-200"
              >
                <WarningCircle size={20} weight="duotone" className="text-[#D97706] shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">
                  <span>{errorMessage}</span>
                  {typeof attemptsRemaining === "number" && attemptsRemaining <= 2 && attemptsRemaining > 0 && (
                    <div className="mt-1.5 font-semibold text-amber-950">
                      Perhatian: Akun akan dikunci otomatis selama 5 jam jika tersisa 0 percobaan.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="user-identity"
                  className="font-label text-sm font-semibold text-slate-800"
                >
                  {role === "warga"
                    ? "Nomor Induk Kependudukan (NIK) / Email Warga"
                    : "Email Dinas Pengurus RT/RW"}
                </label>
                <input
                  id="user-identity"
                  type="text"
                  required
                  disabled={isLocked}
                  placeholder={
                    role === "warga"
                      ? "16 digit NIK atau surel (email) terdaftar"
                      : "Alamat surel (email) resmi pengurus"
                  }
                  value={emailOrNik}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEmailOrNik(val);
                    if (isLocked && !val.trim()) {
                      setIsLocked(false);
                      setLockedUntil(null);
                      setUnlockTimeWIB(null);
                      setCountdownText(null);
                      setErrorMessage(null);
                    }
                  }}
                  onBlur={(e) => {
                    const val = e.target.value.trim();
                    if (val) {
                      try {
                        localStorage.setItem("liman_last_login_id", val);
                      } catch {}
                      checkLockStatus(val);
                    }
                  }}
                  className="w-full min-h-[48px] px-4 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="user-password"
                    className="font-label text-sm font-semibold text-slate-800"
                  >
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={openResetModalWithCurrent}
                    className="text-xs text-[#0369A1] hover:underline font-semibold"
                  >
                    Lupa Kata Sandi?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="user-password"
                    type={showPassword ? "text" : "password"}
                    required
                    disabled={isLocked}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[48px] px-4 pr-11 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20 disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    aria-label="Lihat kata sandi"
                  >
                    {showPassword ? <EyeSlash size={20} weight="regular" /> : <Eye size={20} weight="regular" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || isLocked}
                className="w-full min-h-[48px] px-6 py-3 rounded-md bg-[#0369A1] text-white hover:bg-[#0284C7] font-label text-base font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>
                  {isLoading
                    ? "Memverifikasi Kredensial..."
                    : isLocked
                    ? `Akses Akun Terkunci (${countdownText || "5 Jam"})`
                    : role === "warga"
                    ? "Masuk ke Beranda Warga"
                    : "Masuk ke Dashboard RT/RW"}
                </span>
                {isLocked ? (
                  <LockKey size={18} weight="bold" />
                ) : (
                  <ArrowRight size={18} weight="bold" />
                )}
              </button>
            </form>

            <div className="text-center text-xs text-slate-500 pt-2 border-t border-[#E2E8F0]">
              Belum terdata sebagai warga? Hubungi{" "}
              <strong className="text-slate-800">Ketua RT 006 / RW 003, Desa Munjul</strong> untuk verifikasi data kependudukan.
            </div>
          </section>
        </div>
      </main>

      {/* Modal: Lupa Kata Sandi / Buka Kunci via Email */}
      {isResetModalOpen && (
        <div
          role="dialog"
          aria-labelledby="reset-modal-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden flex flex-col">
            <header className="p-4 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <EnvelopeSimple size={20} weight="duotone" className="text-[#0369A1]" />
                <h3 id="reset-modal-heading" className="font-headline text-base font-bold text-slate-900">
                  Pemulihan Kata Sandi & Buka Kunci
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 transition-colors"
                aria-label="Tutup jendela pemulihan"
              >
                <X size={20} weight="bold" />
              </button>
            </header>

            <form onSubmit={handlePasswordResetSubmit} className="p-5 flex flex-col gap-4">
              <p className="font-body text-xs text-slate-600 leading-relaxed">
                Masukkan alamat Email atau 16-digit NIK yang terdaftar. Kami akan mengirimkan tautan aman untuk mengatur ulang kata sandi dan langsung membuka kunci akun Anda.
              </p>

              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                <strong>Catatan Warga:</strong> Bagi warga yang belum mendaftarkan email pribadi (menggunakan akun kependudukan NIK), silakan hubungi langsung <strong>Pengurus RT 006 / RW 003</strong> untuk dibantu reset kata sandi ke sandi sementara.
              </div>

              {resetFeedback && (
                <div
                  className={`p-3 rounded-lg text-xs flex items-start gap-2 ${
                    resetFeedback.type === "success"
                      ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                      : "bg-rose-50 border border-rose-200 text-rose-800"
                  }`}
                >
                  {resetFeedback.type === "success" ? (
                    <CheckCircle size={18} weight="duotone" className="text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <WarningCircle size={18} weight="duotone" className="text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{resetFeedback.message}</span>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="reset-id" className="font-label text-xs font-semibold text-slate-800">
                  Email Terdaftar atau 16-Digit NIK
                </label>
                <input
                  id="reset-id"
                  type="text"
                  required
                  placeholder="16 digit NIK atau alamat email terdaftar"
                  value={resetIdentifier}
                  onChange={(e) => setResetIdentifier(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-md bg-[#F8FAFC] border border-[#CBD5E1] font-body text-sm text-slate-900 focus:bg-white focus:border-[#0369A1] focus:outline-none focus:ring-2 focus:ring-[#0369A1]/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-md border border-[#E2E8F0] font-label text-xs font-semibold text-slate-700 hover:bg-[#F8FAFC]"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReset}
                  className="min-h-[44px] px-5 py-2 rounded-md bg-[#0369A1] hover:bg-[#0284C7] text-white font-label text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <PaperPlaneTilt size={16} weight="bold" />
                  <span>{isSubmittingReset ? "Mengirim Tautan..." : "Kirim Tautan Buka Kunci"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grounded Pure-White Footer with Mandatory Credit */}
      <footer className="w-full bg-white border-t border-[#E2E8F0] py-4 px-4 text-center text-xs text-slate-500 select-none">
        <p>
          © 2026 Lingkungan LIMAN PINTAR — Dikembangkan & Dirancang oleh Programmer:{" "}
          <strong className="text-slate-800 font-semibold">Ovada Dharma Yudha</strong>
        </p>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <LoginForm />
    </Suspense>
  );
}
