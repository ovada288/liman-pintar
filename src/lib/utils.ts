import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatDateIndo(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

/**
 * Converts a number to Indonesian written words (Terbilang)
 */
function toTerbilangWords(n: number): string {
  const bilangan = [
    "",
    "Satu",
    "Dua",
    "Tiga",
    "Empat",
    "Lima",
    "Enam",
    "Tujuh",
    "Delapan",
    "Sembilan",
    "Sepuluh",
    "Sebelas",
  ];
  const num = Math.floor(Math.abs(n));
  if (num < 12) return bilangan[num];
  if (num < 20) return toTerbilangWords(num - 10) + " Belas";
  if (num < 100)
    return (
      toTerbilangWords(Math.floor(num / 10)) +
      " Puluh " +
      toTerbilangWords(num % 10)
    );
  if (num < 200) return "Seratus " + toTerbilangWords(num - 100);
  if (num < 1000)
    return (
      toTerbilangWords(Math.floor(num / 100)) +
      " Ratus " +
      toTerbilangWords(num % 100)
    );
  if (num < 2000) return "Seribu " + toTerbilangWords(num - 1000);
  if (num < 1000000)
    return (
      toTerbilangWords(Math.floor(num / 1000)) +
      " Ribu " +
      toTerbilangWords(num % 1000)
    );
  if (num < 1000000000)
    return (
      toTerbilangWords(Math.floor(num / 1000000)) +
      " Juta " +
      toTerbilangWords(num % 1000000)
    );
  return "";
}

export function terbilangRupiah(amount: number): string {
  if (amount <= 0) return "Nol Rupiah";
  const words = toTerbilangWords(amount).trim().replace(/\s+/g, " ");
  return `${words} Rupiah`;
}

/**
 * Masks 16-digit NIK in compliance with UU PDP No. 27/2022 (e.g. 320101*******4712)
 */
export function maskNik(nik?: string | null): string {
  if (!nik) return "-";
  const clean = nik.trim();
  if (clean.length <= 8) return clean;
  if (clean.length === 16) {
    return clean.slice(0, 6) + "*******" + clean.slice(-3);
  }
  return clean.slice(0, 4) + "*******" + clean.slice(-3);
}

/**
 * Resolves full public verification URL for QR Code generation (iOS/Android camera friendly).
 * Strictly prioritizes process.env.NEXT_PUBLIC_APP_URL with fallback to window.location.origin.
 */
export function getVerificationUrl(kode: string): string {
  if (!kode) return "https://limanpintar.id/verifikasi";
  const cleanCode = encodeURIComponent(kode.trim());

  const envAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  let origin = "https://limanpintar.id";
  if (envAppUrl && envAppUrl.startsWith("http")) {
    origin = envAppUrl;
  } else if (envSiteUrl && envSiteUrl.startsWith("http")) {
    origin = envSiteUrl;
  } else if (typeof window !== "undefined" && window.location.origin) {
    origin = window.location.origin;
  }

  return `${origin.replace(/\/+$/, "")}/verifikasi/${cleanCode}`;
}

/**
 * Constructs a wa.me direct chat link with pre-filled encoded message.
 */
export function formatWhatsAppUrl(rawPhone: string, message: string): string {
  let cleanPhone = (rawPhone || "").replace(/\D/g, "");
  if (cleanPhone.startsWith("0")) {
    cleanPhone = "62" + cleanPhone.slice(1);
  } else if (!cleanPhone.startsWith("62") && cleanPhone.length > 5) {
    cleanPhone = "62" + cleanPhone;
  }
  const encodedText = encodeURIComponent(message.trim());
  return `https://wa.me/${cleanPhone}?text=${encodedText}`;
}

/**
 * Exports data rows to CSV file formatted for Excel (with UTF-8 BOM).
 */
export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
) {
  if (typeof window === "undefined") return;

  const escapeCsv = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const csvRows = [
    headers.map(escapeCsv).join(";"),
    ...rows.map((row) => row.map(escapeCsv).join(";")),
  ];

  // Prepend UTF-8 BOM for Microsoft Excel compatibility
  const blob = new Blob(["\uFEFF" + csvRows.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
