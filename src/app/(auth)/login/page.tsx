"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "@/components/ui/Icon";
import { SiLiman } from "@/components/ui/SiLiman";
import { Modal } from "@/components/ui/Modal";
import { buttonClasses } from "@/components/ui/Button";
import { inputClasses, inputErrorClasses, labelClasses } from "@/components/ui/Input";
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
      localStorage.removeItem("liman_last_login_id"); // bersihkan NIK yang dulu tersimpan permanen
      const savedId = sessionStorage.getItem("liman_last_login_id");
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
        sessionStorage.setItem("liman_last_login_id", cleanId);
      } catch {}
    }

    try {
      const res = await loginAction({
        identifier: cleanId,
        password: password,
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

  const valuePoints: { icon: IconName; text: string }[] = [
    { icon: "qr-code", text: "Surat pengantar ber-QR" },
    { icon: "wallet", text: "Kas lingkungan terbuka" },
    { icon: "forum", text: "Agenda & aduan warga" },
  ];

  return (
    <div className="min-h-screen flex flex-col text-ink">
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2">
        {/* Kolom kiri (desktop): merek & nilai layanan */}
        <section
          aria-labelledby="login-welcome-heading"
          className="hidden lg:flex flex-col justify-between bg-brand-blue text-white px-12 py-14 xl:px-16"
        >
          <div className="w-full max-w-md my-auto py-6">
            <div className="flex items-center gap-4 mb-8">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-control bg-white">
                <LimanLogo size={40} />
              </span>
              <div>
                <p className="text-title-lg text-white">LIMAN PINTAR</p>
                <p className="text-caption-sm text-white">RT 006 / RW 003, Desa Munjul</p>
              </div>
            </div>

            <h1 id="login-welcome-heading" className="text-display text-white mb-10">
              Pelayanan Warga & Administrasi Lingkungan Terpadu
            </h1>

            <ul className="flex flex-col gap-5">
              {valuePoints.map((point) => (
                <li key={point.text} className="flex items-center gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-brand-blue-border">
                    <Icon name={point.icon} size={22} />
                  </span>
                  <span className="text-body text-white">{point.text}</span>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex items-center gap-4">
              <span className="shrink-0 rounded-card bg-white px-2 pt-2">
                <SiLiman pose="sapa" width={112} priority greet />
              </span>
              <div>
                <p className="text-label text-white">Halo, Warga!</p>
                <p className="mt-1 text-caption text-white">
                  Si Liman siap membantu urusan administrasi RT 006 Anda.
                </p>
              </div>
            </div>
          </div>

          <p className="w-full max-w-md pt-6 border-t border-brand-blue-border/60 flex items-center gap-2 text-caption text-white">
            <Icon name="shield-check" size={18} />
            <span>Perlindungan data kependudukan sesuai UU PDP No. 27/2022</span>
          </p>
        </section>

        {/* Kolom kanan: formulir masuk */}
        <section
          aria-labelledby="login-form-heading"
          className="flex justify-center bg-white px-5 py-8 sm:px-10 lg:items-center lg:py-14"
        >
          <div className="w-full max-w-auth flex flex-col gap-6">
            {/* Kepala merek (mobile) */}
            <div className="flex items-center gap-3 lg:hidden">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-border-primary bg-white">
                <LimanLogo size={30} />
              </span>
              <div className="min-w-0">
                <p className="text-body-strong text-ink">LIMAN <span className="text-logo-teal">PINTAR</span></p>
                <p className="text-caption-sm text-text-secondary">
                  Pelayanan Lingkungan RT 006 / RW 003, Desa Munjul
                </p>
              </div>
            </div>

            <header className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-2 min-w-0">
                <h2
                  id="login-form-heading"
                  className="text-page-title-mobile lg:text-page-title text-ink"
                >
                  Masuk ke Akun
                </h2>
                <p className="text-body-sm text-text-secondary">
                  Pilih peran di bawah ini dan masukkan kredensial terdaftar untuk mengakses layanan.
                </p>
              </div>
              <span className="shrink-0 lg:hidden">
                <SiLiman pose="sapa" width={84} priority greet />
              </span>
            </header>

            {/* Pilihan peran */}
            <div className="flex flex-col gap-2">
              <div
                role="tablist"
                aria-label="Pilih peran masuk"
                className="grid grid-cols-2 gap-1 p-1 rounded-card bg-page-bg border border-border-primary"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === "warga"}
                  onClick={() => setRole("warga")}
                  className={`min-h-[44px] px-3 rounded-control text-label inline-flex items-center justify-center gap-2 transition-colors duration-150 ${
                    role === "warga"
                      ? "bg-brand-blue text-white"
                      : "text-text-secondary hover:text-ink"
                  }`}
                >
                  <Icon name="user" size={18} className="hidden min-[400px]:block" />
                  <span>Warga Mandiri</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === "pengurus"}
                  onClick={() => setRole("pengurus")}
                  className={`min-h-[44px] px-3 rounded-control text-label inline-flex items-center justify-center gap-2 transition-colors duration-150 ${
                    role === "pengurus"
                      ? "bg-brand-blue text-white"
                      : "text-text-secondary hover:text-ink"
                  }`}
                >
                  <Icon name="shield-check" size={18} className="hidden min-[400px]:block" />
                  <span>Pengurus RT / RW</span>
                </button>
              </div>
              <p className="text-caption-sm text-text-secondary">
                Pilihan ini hanya mengatur tampilan. Hak akses ditentukan oleh akun Anda.
              </p>
            </div>

            {/* 0. Sesi berakhir */}
            {isSessionExpired && !isLocked && !errorMessage && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-control border border-brand-blue-border bg-brand-blue-tint p-4"
              >
                <Icon name="clock" size={22} className="mt-0.5 text-brand-blue-press" />
                <div className="flex flex-col gap-1">
                  <strong className="text-label text-ink">Sesi Akses Telah Berakhir</strong>
                  <p className="text-body-sm text-ink">
                    Sesi login Anda telah berakhir demi keamanan (batas waktu akses 2 jam untuk Warga dan 12 jam untuk Pengurus). Silakan masuk kembali.
                  </p>
                </div>
              </div>
            )}

            {/* 1. Akun terkunci (5 jam) */}
            {isLocked && (
              <div
                role="alert"
                className="flex flex-col gap-4 rounded-card border border-brand-amber bg-brand-amber-tint p-5"
              >
                <div className="flex items-start gap-3">
                  <Icon name="lock" size={24} className="mt-0.5 text-brand-amber-dark" />
                  <div className="flex flex-col gap-1">
                    <strong className="text-body-strong text-ink">
                      Akses Masuk Terkunci Sementara (5 Jam)
                    </strong>
                    <p className="text-body-sm text-ink">
                      {errorMessage ||
                        "Akun ini dikunci sementara selama 5 jam demi alasan keamanan setelah 5 kali percobaan masuk yang tidak sesuai."}
                    </p>
                  </div>
                </div>
                <p className="flex items-center gap-2 text-label text-brand-amber-dark tabular-nums">
                  <Icon name="clock" size={18} />
                  <span>
                    Sisa Waktu: {countdownText || "5 Jam"} {unlockTimeWIB ? `(Buka Pukul ${unlockTimeWIB})` : ""}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={openResetModalWithCurrent}
                  className={buttonClasses("primary", "md", "w-full")}
                >
                  <Icon name="key" size={18} />
                  <span>Buka Kunci via Email</span>
                </button>
              </div>
            )}

            {/* 2. Galat masuk + sisa percobaan */}
            {!isLocked && errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-control border border-danger bg-danger-tint p-3.5"
              >
                <Icon name="error" size={20} className="mt-0.5 text-danger" />
                <div className="flex-1 text-body-sm text-danger">
                  <span className="font-medium">{errorMessage}</span>
                  {typeof attemptsRemaining === "number" && attemptsRemaining <= 2 && attemptsRemaining > 0 && (
                    <p className="mt-1.5 font-bold">
                      Perhatian: Akun akan dikunci otomatis selama 5 jam jika tersisa 0 percobaan.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Formulir */}
            <form onSubmit={handleSubmit} className="flex flex-col gap-5" aria-busy={isLoading || undefined}>
              <div>
                <label htmlFor="user-identity" className={labelClasses}>
                  {role === "warga"
                    ? "Nomor Induk Kependudukan (NIK) / Email Warga"
                    : "Email Dinas Pengurus RT/RW"}
                </label>
                <input
                  id="user-identity"
                  type="text"
                  autoComplete="username"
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
                        sessionStorage.setItem("liman_last_login_id", val);
                      } catch {}
                      checkLockStatus(val);
                    }
                  }}
                  aria-invalid={!isLocked && errorMessage ? true : undefined}
                  className={`${inputClasses} ${!isLocked && errorMessage ? inputErrorClasses : ""}`}
                />
              </div>

              <div>
                <label htmlFor="user-password" className={labelClasses}>
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="user-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={isLocked}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={!isLocked && errorMessage ? true : undefined}
                    className={`${inputClasses} pr-14 ${!isLocked && errorMessage ? inputErrorClasses : ""}`}
                  />
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-control text-text-secondary hover:text-ink disabled:opacity-50"
                    aria-label="Lihat kata sandi"
                    aria-pressed={showPassword}
                  >
                    <Icon name={showPassword ? "visibility-off" : "visibility"} size={22} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 -mt-1">
                <span className="text-caption text-text-secondary tabular-nums">
                  {typeof attemptsRemaining === "number" && !isLocked
                    ? `Sisa percobaan: ${attemptsRemaining}`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={openResetModalWithCurrent}
                  className="min-h-[44px] px-1 text-label text-brand-blue hover:text-brand-blue-press hover:underline"
                >
                  Lupa Kata Sandi?
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading || isLocked}
                className={buttonClasses("primary", "md", "w-full")}
              >
                {isLoading && <Icon name="spinner" size={20} className="animate-spin" />}
                <span>
                  {isLoading
                    ? "Memverifikasi Kredensial..."
                    : isLocked
                    ? `Akses Akun Terkunci (${countdownText || "5 Jam"})`
                    : role === "warga"
                    ? "Masuk ke Beranda Warga"
                    : "Masuk ke Dashboard RT/RW"}
                </span>
                {!isLoading && <Icon name={isLocked ? "lock" : "arrow-right"} size={20} />}
              </button>
            </form>

            <p className="pt-5 border-t border-border-primary text-center text-caption text-text-secondary">
              Belum terdata sebagai warga? Hubungi{" "}
              <strong className="font-bold text-ink">Ketua RT 006 / RW 003, Desa Munjul</strong> untuk verifikasi data kependudukan.
            </p>

            {/* Nilai layanan (mobile) */}
            <div className="grid grid-cols-3 gap-2 lg:hidden">
              {valuePoints.map((point) => (
                <div
                  key={point.text}
                  className="flex flex-col items-center gap-1.5 rounded-control border border-border-primary bg-white p-2.5 text-center"
                >
                  <Icon name={point.icon} size={22} className="text-brand-blue" />
                  <span className="text-caption-sm text-ink">{point.text}</span>
                </div>
              ))}
            </div>
            <p className="text-center text-caption-sm text-text-secondary lg:hidden">
              Perlindungan data kependudukan sesuai UU PDP No. 27/2022
            </p>
          </div>
        </section>
      </main>

      {/* Modal: Lupa Kata Sandi / Buka Kunci via Email */}
      <Modal
        open={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        title="Pemulihan Kata Sandi & Buka Kunci"
        size="sm"
        closeLabel="Tutup jendela pemulihan"
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsResetModalOpen(false)}
              className={buttonClasses("secondary", "md")}
            >
              Tutup
            </button>
            <button
              type="submit"
              form="reset-form"
              disabled={isSubmittingReset}
              className={buttonClasses("primary", "md")}
            >
              <Icon name="send" size={18} />
              <span>{isSubmittingReset ? "Mengirim Tautan..." : "Kirim Tautan Buka Kunci"}</span>
            </button>
          </>
        }
      >
        <form id="reset-form" onSubmit={handlePasswordResetSubmit} className="flex flex-col gap-4">
          <p className="text-body-sm text-text-secondary">
            Masukkan alamat Email atau 16-digit NIK yang terdaftar. Kami akan mengirimkan tautan aman untuk mengatur ulang kata sandi dan langsung membuka kunci akun Anda.
          </p>

          <div className="flex items-start gap-3 rounded-control border border-brand-amber-border bg-brand-amber-tint p-3.5 text-body-sm text-ink">
            <Icon name="info" size={20} className="mt-0.5 text-brand-amber-dark" />
            <p>
              <strong className="font-bold">Catatan Warga:</strong> Bagi warga yang belum mendaftarkan email pribadi (menggunakan akun kependudukan NIK), silakan hubungi langsung <strong className="font-bold">Pengurus RT 006 / RW 003</strong> untuk dibantu reset kata sandi ke sandi sementara.
            </p>
          </div>

          {resetFeedback && (
            <div
              role={resetFeedback.type === "success" ? "status" : "alert"}
              className={`flex items-start gap-3 rounded-control border p-3.5 text-body-sm ${
                resetFeedback.type === "success"
                  ? "border-brand-green-dark bg-brand-green-tint text-brand-green-dark"
                  : "border-danger bg-danger-tint text-danger"
              }`}
            >
              <Icon name={resetFeedback.type === "success" ? "check-circle" : "error"} size={20} className="mt-0.5" />
              <span className="font-medium">{resetFeedback.message}</span>
            </div>
          )}

          <div>
            <label htmlFor="reset-id" className={labelClasses}>
              Email Terdaftar atau 16-Digit NIK
            </label>
            <input
              id="reset-id"
              type="text"
              required
              placeholder="16 digit NIK atau alamat email terdaftar"
              value={resetIdentifier}
              onChange={(e) => setResetIdentifier(e.target.value)}
              className={inputClasses}
            />
          </div>
        </form>
      </Modal>

      <footer className="w-full border-t border-border-primary bg-white px-5 py-4 text-center text-caption text-text-secondary">
        <p>
          © 2026 Lingkungan LIMAN PINTAR — Dikembangkan & Dirancang oleh Programmer:{" "}
          <strong className="font-bold text-ink">Ovada Dharma Yudha</strong>
        </p>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page-bg" />}>
      <LoginForm />
    </Suspense>
  );
}
