"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { LimanLogo } from "@/components/ui/LimanLogo";
import { Icon } from "@/components/ui/Icon";
import { SiLiman } from "@/components/ui/SiLiman";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";

// Lazy-loaded heavy components for code-splitting (modals, QR, and PDF generator load on demand)
const KuitansiModal = dynamic(
  () => import("@/components/iuran/KuitansiModal").then((m) => m.KuitansiModal),
  { ssr: false }
);
const ModalAjukanSurat = dynamic(
  () => import("@/components/modals/ModalAjukanSurat").then((m) => m.ModalAjukanSurat),
  { ssr: false }
);
const ModalBayarIuranSampah = dynamic(
  () => import("@/components/iuran/ModalBayarIuranSampah").then((m) => m.ModalBayarIuranSampah),
  { ssr: false }
);
const ModalUbahPassword = dynamic(
  () => import("@/components/modals/ModalUbahPassword").then((m) => m.ModalUbahPassword),
  { ssr: false }
);
const AnnouncementPopup = dynamic(
  () => import("@/components/announcement/AnnouncementPopup").then((m) => m.AnnouncementPopup),
  { ssr: false }
);

import { createClient } from "@/lib/supabase/client";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { formatRupiah } from "@/lib/utils";
import { syncIuranSampahOtomatisAction } from "@/app/actions/iuran";
import { fetchWithMemoryCache } from "@/lib/cache";
import type { SuratPengantar, IuranWarga, Pengumuman } from "@/types/database";

export default function BerandaWargaPage() {
  const { user, profile, signOut } = useCurrentUser();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedIuranForReceipt, setSelectedIuranForReceipt] = useState<IuranWarga | null>(null);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [mySuratList, setMySuratList] = useState<SuratPengantar[]>([]);
  const [duesList, setDuesList] = useState<IuranWarga[]>([]);
  const [agendaList, setAgendaList] = useState<Pengumuman[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const currentPeriodName = useMemo(() => {
    return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date());
  }, []);

  const fetchWargaData = useCallback(async () => {
    if (!user?.id) return;
    setIsLoading(true);

    try {
      const supabase = createClient();

      // Parallel data fetching for Surat, Dues, and Agendas (Zero sequential waterfall)
      const [suratRes, duesRes, agendaData] = await Promise.all([
        // 1. My Surat Pengantar (Specific columns, limit 20)
        supabase
          .from("surat_pengantar")
          .select("id, nomor_surat, jenis_surat, keperluan, status, approved_at, rejection_reason, created_at, nama_pemohon, qr_code_url")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),

        // 2. Dues records for this KK
        profile?.nomor_kk
          ? supabase
              .from("iuran_warga")
              .select("id, nomor_kk, kepala_keluarga, nama_kepala_keluarga, blok_rumah, periode, nominal, nominal_pokok, denda, status, tanggal_bayar, metode_bayar, jenis_iuran, total_bayar, bukti_transfer_url, verified_at, verified_by, catatan_penolakan, created_at, updated_at")
              .eq("nomor_kk", profile.nomor_kk)
              .order("created_at", { ascending: false })
              .limit(50)
          : Promise.resolve({ data: null, error: null }),

        // 3. Agenda & Kegiatan Warga (Memory cached SWR 45s)
        fetchWithMemoryCache("warga_agendas", async () => {
          const { data } = await supabase
            .from("pengumuman")
            .select("id, judul, isi, kategori, prioritas, tanggal_kegiatan, lokasi_kegiatan, created_at")
            .eq("is_published", true)
            .order("created_at", { ascending: false })
            .limit(3);
          return (data as unknown as Pengumuman[]) || [];
        }, 45),
      ]);

      // Background non-blocking monthly 8th auto-sync once per session
      if (profile?.nomor_kk && typeof window !== "undefined" && !sessionStorage.getItem(`liman_warga_synced_${profile.nomor_kk}`)) {
        sessionStorage.setItem(`liman_warga_synced_${profile.nomor_kk}`, "1");
        syncIuranSampahOtomatisAction(profile.nomor_kk).catch((syncErr) => {
          console.warn("Info sinkronisasi otomatis iuran sampah:", syncErr);
        });
      }

      if (suratRes.error) throw suratRes.error;
      setMySuratList((suratRes.data as unknown as SuratPengantar[]) || []);

      if (profile?.nomor_kk) {
        const allDues = duesRes.data;
        if (!duesRes.error && allDues && allDues.length > 0) {
          setDuesList((allDues as unknown as IuranWarga[]) || []);
        } else {
          // If no record exists yet, provide draft for current month
          setDuesList([
            {
              id: "draft-" + profile.nomor_kk,
              nomor_kk: profile.nomor_kk,
              nama_kepala_keluarga: profile.nama_lengkap || "Warga",
              blok_rumah: profile.alamat_blok || `RT ${profile.rt || "006"}`,
              periode: currentPeriodName,
              jenis_iuran: "Iuran Sampah",
              nominal_pokok: 20000,
              denda: 0,
              nominal: 20000,
              status: "belum_lunas",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]);
        }
      } else {
        setDuesList([]);
      }

      setAgendaList(agendaData || []);
    } catch (err) {
      console.warn("Gagal memuat data warga mandiri:", err);
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, profile?.nomor_kk, profile?.nama_lengkap, profile?.alamat_blok, profile?.rt, currentPeriodName]);

  useEffect(() => {
    fetchWargaData();
  }, [fetchWargaData]);

  const maskedNik = profile?.nik
    ? `${profile.nik.slice(0, 6)}******${profile.nik.slice(-4)}`
    : "Belum terdata";

  const isPengurus =
    profile?.role && ["ketua_rt", "ketua_rw", "sekretaris", "bendahara", "admin"].includes(profile.role);
  const isVerified = profile?.status_verifikasi === "terverifikasi" || isPengurus;

  // Dues calculations
  const unpaidBills = useMemo(() => {
    return duesList.filter((d) => !["lunas", "Lunas"].includes(d.status));
  }, [duesList]);

  const paidBills = useMemo(() => {
    return duesList.filter((d) => ["lunas", "Lunas"].includes(d.status));
  }, [duesList]);

  const latestPaid = paidBills.length > 0 ? paidBills[0] : null;

  const isWaitingVerification = useMemo(() => {
    return unpaidBills.some((d) =>
      ["menunggu_verifikasi", "Menunggu Verifikasi"].includes(d.status)
    );
  }, [unpaidBills]);

  const isOverdue = useMemo(() => {
    return unpaidBills.some((d) => ["menunggak", "Menunggak"].includes(d.status));
  }, [unpaidBills]);

  const isRejected = useMemo(() => {
    return unpaidBills.some((d) => ["ditolak", "Ditolak"].includes(d.status));
  }, [unpaidBills]);

  const waitingItem = useMemo(() => {
    return unpaidBills.find((d) =>
      ["menunggu_verifikasi", "Menunggu Verifikasi"].includes(d.status)
    );
  }, [unpaidBills]);

  const rejectedItem = useMemo(() => {
    return unpaidBills.find(
      (d) => ["ditolak", "Ditolak"].includes(d.status) && d.catatan_penolakan
    );
  }, [unpaidBills]);

  const totalPokok = useMemo(() => {
    return unpaidBills.reduce(
      (acc, b) => acc + (b.nominal_pokok !== undefined ? b.nominal_pokok : 20000),
      0
    );
  }, [unpaidBills]);

  const totalDenda = useMemo(() => {
    return unpaidBills.reduce(
      (acc, b) => acc + (b.denda !== undefined ? b.denda : 0),
      0
    );
  }, [unpaidBills]);

  const totalTagihanMenumpuk = totalPokok + totalDenda;

  const formatTanggal = (iso: string) =>
    new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-page-bg text-ink flex flex-col">
      {/* Kepala halaman */}
      <header className="sticky top-0 z-30 w-full bg-white border-b border-border-primary">
        <div className="mx-auto flex h-16 w-full max-w-portal items-center justify-between gap-3 px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <LimanLogo size={36} className="h-9 w-9" />
            <div className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-2">
              <span className="text-body-strong text-ink whitespace-nowrap">LIMAN PINTAR</span>
              <Badge variant="mint" dot={false} className="w-fit">Portal Warga</Badge>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isPengurus && (
              <Link
                href="/"
                prefetch={true}
                title="Mode Pengurus RT"
                className={buttonClasses("secondary", "sm", "px-3 text-brand-blue")}
              >
                <span className="hidden sm:inline">Mode Pengurus RT</span>
                <span className="sm:hidden">Pengurus</span>
                <Icon name="arrow-right" size={18} />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              title="Ubah Kata Sandi"
              aria-label="Ubah Sandi"
              className={buttonClasses("secondary", "sm", "w-11 px-0 sm:w-auto sm:px-3")}
            >
              <Icon name="lock" size={20} />
              <span className="hidden sm:inline">Ubah Sandi</span>
            </button>

            <button
              type="button"
              onClick={signOut}
              title="Keluar Akun"
              aria-label="Keluar Akun"
              className={buttonClasses("secondary", "sm", "w-11 px-0 sm:w-auto sm:px-3 hover:text-danger hover:bg-danger-tint")}
            >
              <Icon name="logout" size={20} />
              <span className="hidden sm:inline">Keluar Akun</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-portal min-w-0 flex-1 flex-col gap-6 px-5 py-6 lg:py-8">
        {/* Peringatan akun belum diverifikasi */}
        {!isVerified && (
          <div className="flex flex-col items-start justify-between gap-3 rounded-card border border-brand-amber bg-brand-amber-tint p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Icon name="shield-alert" size={24} className="mt-0.5 text-brand-amber-dark" />
              <div>
                <h2 className="text-label text-ink">
                  Status Akun: Menunggu Verifikasi Pengurus RT 006 / RW 003, Desa Munjul
                </h2>
                <p className="mt-1 text-body-sm text-ink">
                  Identitas kependudukan Anda sedang dalam tahap verifikasi oleh Pengurus RT/RW demi keamanan data warga. Pembuatan surat pengantar resmi akan aktif setelah NIK & KK diverifikasi.
                </p>
              </div>
            </div>
            <Badge variant="sunshine">Menunggu Verifikasi</Badge>
          </div>
        )}

        {/* Sapaan */}
        <section aria-labelledby="resident-heading" className="flex items-center gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1
                id="resident-heading"
                className="text-page-title-mobile lg:text-page-title text-ink"
              >
                Selamat Datang, {profile?.nama_lengkap || "Warga Mandiri"}
              </h1>
              {isVerified ? (
                <Badge variant="mint">Terverifikasi</Badge>
              ) : (
                <Badge variant="sunshine">Menunggu Verifikasi</Badge>
              )}
            </div>
            <p className="text-body-sm text-text-secondary">
              {profile?.alamat_blok || "Lingkungan LIMAN"} · RT {profile?.rt || "006"} / RW {profile?.rw || "003"}, Desa Munjul
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-text-secondary">
              <Icon
                name={isVerified ? "shield-check" : "shield-alert"}
                size={16}
                className={isVerified ? "text-brand-green-dark" : "text-brand-amber-dark"}
              />
              <span className="font-bold text-ink tabular-nums">NIK: {maskedNik}</span>
              <span>
                {isVerified
                  ? `Data kependudukan terverifikasi aktif di RT ${profile?.rt || "006"}`
                  : `Akun warga menunggu verifikasi pengurus RT ${profile?.rt || "006"}`}
              </span>
            </p>
          </div>
          <div className="hidden shrink-0 min-[360px]:block sm:hidden">
            <SiLiman pose="sapa" width={72} greet sizes="72px" />
          </div>
          <div className="hidden shrink-0 sm:block">
            <SiLiman pose="sapa" width={96} greet sizes="96px" />
          </div>
        </section>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Kolom kiri: status iuran */}
          <section
            aria-labelledby="dues-heading"
            className="lg:col-span-5 flex flex-col gap-5 rounded-card border border-border-primary bg-white p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="dues-heading" className="text-section text-ink">
                  Status Iuran Keluarga
                </h2>
                <p className="mt-0.5 text-body-sm text-text-secondary">Iuran Sampah</p>
              </div>

              {!profile?.nomor_kk ? (
                <Badge variant="sunshine">Belum Tertaut</Badge>
              ) : unpaidBills.length === 0 ? (
                <Badge variant="mint">Lunas</Badge>
              ) : isWaitingVerification ? (
                <Badge variant="brand">Menunggu Verifikasi</Badge>
              ) : isRejected ? (
                <Badge variant="danger">Ditolak</Badge>
              ) : isOverdue ? (
                <Badge variant="danger">Menunggak</Badge>
              ) : (
                <Badge variant="sunshine">Belum Lunas</Badge>
              )}
            </div>

            {!profile?.nomor_kk ? (
              /* KK belum tertaut */
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-3 rounded-control border border-brand-amber-border bg-brand-amber-tint p-4">
                  <Icon name="shield-alert" size={22} className="mt-0.5 text-brand-amber-dark" />
                  <div className="flex flex-col gap-1">
                    <span className="text-label text-ink">
                      Akun belum tertaut ke data KK, hubungi Pengurus RT
                    </span>
                    <p className="text-body-sm text-ink">
                      Data akun Anda belum dihubungkan dengan nomor Kartu Keluarga resmi RT {profile?.rt || "006"}. Hubungi Ketua RT untuk sinkronisasi data KK Anda.
                    </p>
                  </div>
                </div>

                <button type="button" disabled className={buttonClasses("secondary", "md", "w-full")}>
                  <Icon name="receipt" size={20} />
                  <span>Unduh Kuitansi PDF</span>
                </button>
              </div>
            ) : unpaidBills.length > 0 ? (
              /* Belum lunas / menunggak / menunggu verifikasi / ditolak */
              <div className="flex flex-col gap-5">
                {rejectedItem && (
                  <div role="alert" className="flex flex-col gap-1.5 rounded-control border border-danger bg-danger-tint p-4">
                    <div className="flex items-center gap-2 text-label text-danger">
                      <Icon name="error" size={20} />
                      <span>Bukti Pembayaran Ditolak:</span>
                    </div>
                    <p className="text-body-sm text-ink">&ldquo;{rejectedItem.catatan_penolakan}&rdquo;</p>
                    <span className="text-caption text-danger">
                      Silakan klik tombol &ldquo;Bayar Sekarang&rdquo; di bawah untuk mengunggah ulang bukti transfer yang valid.
                    </span>
                  </div>
                )}

                {isWaitingVerification && waitingItem ? (
                  <div role="status" className="flex flex-col gap-1.5 rounded-control border border-brand-blue-border bg-brand-blue-tint p-4">
                    <div className="flex items-center gap-2 text-label text-brand-blue-press">
                      <Icon name="clock" size={20} />
                      <span>Bukti Transfer Sedang Diverifikasi</span>
                    </div>
                    <p className="text-body-sm text-ink">
                      Bukti pembayaran sebesar <strong className="font-bold tabular-nums">{formatRupiah(waitingItem.total_transfer || totalTagihanMenumpuk)}</strong>{" "}
                      (Kode: <strong className="font-bold tabular-nums">{waitingItem.kode_unik || "—"}</strong>) telah dikirim. Menunggu persetujuan Bendahara RT.
                    </p>
                  </div>
                ) : null}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                    <span className="text-caption text-text-secondary">Total Tagihan Menumpuk:</span>
                    <span className="text-caption text-text-secondary tabular-nums">KK: {profile.nomor_kk}</span>
                  </div>
                  <p className="mt-1 text-display text-ink tabular-nums">
                    {formatRupiah(totalTagihanMenumpuk)}
                  </p>
                </div>

                <div>
                  <h3 className="text-label text-text-secondary">Rincian Bulan & Denda:</h3>
                  <ul className="mt-2 max-h-60 overflow-y-auto border-t border-border-primary divide-y divide-border-primary">
                    {unpaidBills.map((b) => {
                      const pokok = b.nominal_pokok !== undefined ? b.nominal_pokok : 20000;
                      const denda = b.denda !== undefined ? b.denda : 0;
                      const subtotal = pokok + denda;
                      const isLate = denda > 0 || (b.status || "").toLowerCase() === "menunggak";

                      return (
                        <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <span className="block text-body text-ink">{b.periode}</span>
                            <span className="block text-caption text-text-secondary tabular-nums">
                              Pokok: {formatRupiah(pokok)}
                              {denda > 0 && ` + Denda: ${formatRupiah(denda)}`}
                            </span>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-body-strong text-ink tabular-nums">
                              {formatRupiah(subtotal)}
                            </span>
                            {isLate ? (
                              <Badge variant="danger">Menunggak</Badge>
                            ) : (
                              <Badge variant="sunshine">Belum Lunas</Badge>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {isWaitingVerification ? (
                  <button type="button" disabled className={buttonClasses("secondary", "md", "w-full")}>
                    <Icon name="receipt" size={20} />
                    <span>Kuitansi Aktif Setelah Diverifikasi Bendahara</span>
                  </button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPayModalOpen(true)}
                      className={buttonClasses("primary", "md", "w-full")}
                    >
                      <Icon name="wallet" size={20} />
                      <span>
                        Bayar Sekarang (<span className="tabular-nums">{formatRupiah(totalTagihanMenumpuk)}</span>)
                      </span>
                    </button>
                    <span className="text-center text-caption text-text-secondary">
                      Transfer bank / QRIS dengan kode unik 3 digit untuk verifikasi instan.
                    </span>
                  </div>
                )}

                {paidBills.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-primary pt-3">
                    <span className="text-caption text-text-secondary">Riwayat Kuitansi Lunas:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIuranForReceipt(paidBills[0]);
                        setIsReceiptModalOpen(true);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-label text-brand-blue hover:text-brand-blue-press hover:underline"
                    >
                      <Icon name="receipt" size={18} />
                      <span>Kuitansi {paidBills[0].periode}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Lunas */
              <>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-caption text-text-secondary">
                      Periode: {latestPaid?.periode || currentPeriodName}
                    </span>
                    <span className="text-caption text-text-secondary tabular-nums">KK: {profile.nomor_kk}</span>
                  </div>
                  <p className="mt-1 text-display text-brand-green-dark tabular-nums">
                    {formatRupiah(latestPaid?.nominal || 20000)}
                  </p>
                </div>

                <dl className="border-t border-border-primary divide-y divide-border-primary text-body-sm">
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-text-secondary">Status Iuran:</dt>
                    <dd><Badge variant="mint">Lunas Semua Periode</Badge></dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-text-secondary">Metode Pembayaran:</dt>
                    <dd className="font-bold text-ink">{latestPaid?.metode_bayar || "Transfer Bank"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-text-secondary">Tanggal Pelunasan:</dt>
                    <dd className="font-bold text-ink">
                      {latestPaid?.tanggal_bayar
                        ? new Date(latestPaid.tanggal_bayar).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "Tercatat di Sistem"}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => {
                    const itemToOpen =
                      latestPaid ||
                      (paidBills.length > 0 ? paidBills[0] : null) ||
                      (duesList.length > 0 ? duesList[0] : null) || {
                        id: "KWT-" + (profile.nomor_kk || "KK"),
                        nomor_kk: profile.nomor_kk || "3201010000000001",
                        nama_kepala_keluarga: profile.nama_lengkap || "Warga Lingkungan",
                        blok_rumah: profile.alamat_blok || `RT ${profile.rt || "006"}`,
                        periode: currentPeriodName,
                        jenis_iuran: "Iuran Kebersihan & Sampah Bulanan",
                        nominal_pokok: 20000,
                        denda: 0,
                        nominal: 20000,
                        total_bayar: 20000,
                        status: "lunas",
                        metode_bayar: "Transfer Bank",
                        tanggal_bayar: new Date().toISOString(),
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                      };
                    setSelectedIuranForReceipt(itemToOpen);
                    setIsReceiptModalOpen(true);
                  }}
                  className={buttonClasses("primary", "md", "w-full")}
                >
                  <Icon name="download" size={20} />
                  <span>Unduh Kuitansi PDF (QR Code)</span>
                </button>
              </>
            )}
          </section>

          {/* Kolom kanan */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Layanan */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className={`flex min-h-[148px] flex-col justify-between gap-4 rounded-card border p-5 text-left transition-colors duration-150 ${
                  isVerified
                    ? "border-border-primary bg-white hover:border-brand-blue-border hover:bg-brand-blue-tint"
                    : "border-border-primary bg-page-bg hover:border-brand-amber-border"
                }`}
              >
                <span className="flex w-full items-start justify-between gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-control ${
                      isVerified ? "bg-brand-blue-tint text-brand-blue" : "bg-neutral-fill text-text-secondary"
                    }`}
                  >
                    <Icon name="document-add" size={24} />
                  </span>
                  {!isVerified && <Badge variant="sunshine">Menunggu RT</Badge>}
                </span>
                <span>
                  <span className="block text-body-strong text-ink">Ajukan Surat Pengantar</span>
                  <span className="mt-1 block text-body-sm text-text-secondary">
                    {isVerified
                      ? "Surat KTP, SKCK, Domisili, SKU, dan Keterangan RT/RW resmi ber-QR Code"
                      : "Layanan surat aktif otomatis setelah Pengurus RT memverifikasi NIK & KK Anda."}
                  </span>
                </span>
              </button>

              <Link
                href="/kas"
                prefetch={true}
                className="flex min-h-[148px] flex-col justify-between gap-4 rounded-card border border-border-primary bg-white p-5 transition-colors duration-150 hover:border-brand-blue-border hover:bg-brand-blue-tint"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-control bg-brand-blue-tint text-brand-blue">
                  <Icon name="wallet" size={24} />
                </span>
                <span>
                  <span className="block text-body-strong text-ink">Cek Kas & Iuran Warga</span>
                  <span className="mt-1 block text-body-sm text-text-secondary">
                    Transparansi buku kas umum RT dan status pembayaran iuran keluarga
                  </span>
                </span>
              </Link>
            </div>

            <Link
              href="/aduan"
              prefetch={true}
              className="flex min-h-[72px] items-center justify-between gap-4 rounded-card border border-border-primary bg-white px-5 py-4 transition-colors duration-150 hover:border-brand-blue-border hover:bg-brand-blue-tint"
            >
              <span className="flex min-w-0 items-center gap-3.5">
                <Icon name="announcement" size={24} className="text-brand-blue" />
                <span className="min-w-0">
                  <span className="block text-label text-ink">Lapor Masalah Lingkungan</span>
                  <span className="block text-caption text-text-secondary">
                    Sampaikan laporan lampu jalan padam, saluran air mampet, atau sampah
                  </span>
                </span>
              </span>
              <Icon name="chevron-right" size={22} className="text-text-secondary" />
            </Link>

            {/* Agenda */}
            <section aria-labelledby="agenda-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 id="agenda-heading" className="text-section text-ink">
                  Agenda & Kegiatan Warga
                </h2>
                <Link
                  href="/pengumuman"
                  prefetch={true}
                  className="inline-flex min-h-[44px] items-center gap-1 text-label text-brand-blue hover:text-brand-blue-press hover:underline"
                >
                  <span>Lihat Semua</span>
                  <Icon name="arrow-right" size={18} />
                </Link>
              </div>

              {agendaList.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-card border border-border-primary bg-white px-5 py-8 text-center">
                  <Icon name="calendar" size={28} className="text-text-secondary" />
                  <p className="text-body-sm text-text-secondary">Belum ada agenda kegiatan warga terbaru.</p>
                </div>
              ) : (
                <div className="flex flex-col rounded-card border border-border-primary bg-white divide-y divide-border-primary">
                  {agendaList.map((item) => {
                    const tanggal = item.tanggal_kegiatan ? new Date(item.tanggal_kegiatan) : null;
                    return (
                      <article key={item.id} className="flex items-start gap-4 p-5">
                        <div
                          className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-control border border-brand-amber-dark bg-brand-amber-tint text-brand-amber-dark"
                          aria-hidden={tanggal ? undefined : true}
                        >
                          {tanggal ? (
                            <>
                              <span className="text-title-lg leading-none tabular-nums">
                                {tanggal.toLocaleDateString("id-ID", { day: "numeric" })}
                              </span>
                              <span className="mt-1 text-caption-sm font-bold">
                                {tanggal.toLocaleDateString("id-ID", { month: "short" })}
                              </span>
                            </>
                          ) : (
                            <Icon name="event" size={24} />
                          )}
                        </div>
                        <div className="flex min-w-0 flex-col gap-1.5">
                          <Badge variant="brand" dot={false} className="w-fit">{item.kategori}</Badge>
                          <h3 className="text-body-strong text-ink">{item.judul}</h3>
                          {item.lokasi_kegiatan && (
                            <span className="flex items-center gap-1.5 text-body-sm text-text-secondary">
                              <Icon name="location" size={18} />
                              <span className="truncate">{item.lokasi_kegiatan}</span>
                            </span>
                          )}
                          <p className="line-clamp-2 text-body-sm text-text-secondary">{item.isi}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Riwayat surat */}
            <section aria-labelledby="letters-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 id="letters-heading" className="text-section text-ink">
                  Lacak Permohonan Surat Anda (<span className="tabular-nums">{mySuratList.length}</span>)
                </h2>
                <button
                  type="button"
                  onClick={fetchWargaData}
                  title="Segarkan riwayat surat"
                  aria-label="Segarkan riwayat surat"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-control text-text-secondary hover:bg-neutral-fill hover:text-ink"
                >
                  <Icon name="refresh" size={20} className={isLoading ? "animate-spin" : ""} />
                </button>
              </div>

              {isLoading ? (
                <div role="status" className="flex flex-col rounded-card border border-border-primary bg-white divide-y divide-border-primary">
                  <span className="sr-only">Memuat riwayat permohonan surat...</span>
                  {[0, 1].map((i) => (
                    <div key={i} aria-hidden="true" className="flex flex-col gap-2 p-5">
                      <span className="skeleton h-5 w-2/5" />
                      <span className="skeleton h-4 w-3/5" />
                    </div>
                  ))}
                </div>
              ) : mySuratList.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-card border border-border-primary bg-white px-5 py-8 text-center">
                  <SiLiman
                    pose="melayani"
                    width={112}
                    sizes="112px"
                    alt="Si Liman siap membantu Anda mengajukan surat pengantar pertama"
                  />
                  <p className="text-body-strong text-ink">Belum Ada Permohonan Surat</p>
                  <p className="max-w-sm text-body-sm text-text-secondary">
                    Anda belum pernah mengajukan surat pengantar. Klik tombol &ldquo;Ajukan Surat Pengantar&rdquo; di atas jika membutuhkan surat pengantar resmi.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col rounded-card border border-border-primary bg-white divide-y divide-border-primary">
                  {mySuratList.map((item) => {
                    const selesai = item.status === "disetujui_rt" || item.status === "selesai";
                    return (
                      <li key={item.id} className="flex flex-col gap-3 p-5 xl:flex-row xl:items-center xl:justify-between">
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <h3 className="text-body-strong text-ink">{item.jenis_surat}</h3>
                          <p className="text-body-sm text-text-secondary">Keperluan: {item.keperluan}</p>
                          <p className="text-caption text-text-secondary tabular-nums">
                            {item.nomor_surat || "DRAFT PERMOHONAN"} · Diajukan {formatTanggal(item.created_at)}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-3">
                          <Badge variant={selesai ? "mint" : "sunshine"}>
                            {selesai ? "Selesai & Sah Ber-QR" : "Menunggu TTD RT"}
                          </Badge>
                          <Link
                            href={`/surat/${item.id}/cetak`}
                            prefetch={true}
                            className={buttonClasses("secondary", "sm", "text-brand-blue")}
                          >
                            <Icon name="print" size={18} />
                            <span>Lihat & Cetak PDF</span>
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-border-primary bg-white px-5 py-4 text-center text-caption text-text-secondary">
        <p>
          © 2026 Lingkungan LIMAN PINTAR — Dikembangkan & Dirancang oleh Programmer:{" "}
          <strong className="font-bold text-ink">Ovada Dharma Yudha</strong>
        </p>
      </footer>

      {/* Modal Ajukan Surat */}
      <ModalAjukanSurat
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmitSuccess={(newSurat) => {
          if (newSurat) {
            setMySuratList((prev) => [newSurat, ...prev]);
          } else {
            fetchWargaData();
          }
        }}
      />

      {/* Modal Kuitansi Pembayaran */}
      {isReceiptModalOpen && (
        <KuitansiModal
          isOpen={isReceiptModalOpen}
          onClose={() => {
            setIsReceiptModalOpen(false);
            setSelectedIuranForReceipt(null);
          }}
          iuran={selectedIuranForReceipt || latestPaid || (paidBills.length > 0 ? paidBills[0] : (duesList.length > 0 ? duesList[0] : null))}
          rt={profile?.rt || "006"}
          rw={profile?.rw || "003"}
          nik={profile?.nik || null}
          availableIuranList={paidBills}
        />
      )}

      {/* Modal Bayar Iuran Sampah */}
      <ModalBayarIuranSampah
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        unpaidBills={unpaidBills}
        nomorKK={profile?.nomor_kk || ""}
        defaultNama={profile?.nama_lengkap || ""}
        userId={user?.id || ""}
        onSuccess={(updatedInfo) => {
          if (updatedInfo?.iuranIds?.length) {
            const nowIso = new Date().toISOString();
            setDuesList((prev) =>
              prev.map((d) =>
                updatedInfo.iuranIds.includes(d.id)
                  ? {
                      ...d,
                      status: "menunggu_verifikasi",
                      metode_bayar: updatedInfo.metodeBayar,
                      total_transfer: updatedInfo.totalTransfer,
                      updated_at: nowIso,
                    }
                  : d
              )
            );
          } else {
            fetchWargaData();
          }
        }}
      />

      {/* Modal Ubah Kata Sandi Warga */}
      <ModalUbahPassword
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      {/* Pop-up Pengumuman & Agenda Terbaru */}
      <AnnouncementPopup />
    </div>
  );
}
