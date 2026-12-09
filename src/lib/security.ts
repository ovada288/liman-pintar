/**
 * Fungsi murni terkait keamanan (tanpa dependensi framework) agar mudah diuji.
 */
import { randomInt } from "node:crypto";

/**
 * Hanya menerima path internal ("/kas", "/surat/1?x=2"). Menolak "//evil.com",
 * "/\evil.com", "http://...", path tanpa awalan "/", dan karakter kontrol.
 */
export function safeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  if (!raw.startsWith("/")) return null;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return null;
  return raw;
}

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

/** Kata sandi sementara 14 karakter dari CSPRNG; selalu memuat huruf besar, kecil, angka, simbol. */
export function generateTemporaryPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digit = "23456789";
  const symbol = "!@#$%*?";
  const all = upper + lower + digit + symbol;
  const pick = (set: string) => set[randomInt(set.length)];

  const chars = [pick(upper), pick(lower), pick(digit), pick(symbol)];
  while (chars.length < 14) chars.push(pick(all));
  // Fisher-Yates dengan CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** Minimal 10 karakter, mengandung huruf besar, kecil, dan angka. */
export function isStrongPassword(pw: string): boolean {
  return (
    typeof pw === "string" &&
    pw.length >= 10 &&
    pw.length <= 72 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /\d/.test(pw)
  );
}

/** Nomor WhatsApp format internasional tanpa "+": 62 diikuti 8-13 digit. */
export function normalizeWaNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/[^0-9]/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return /^62\d{8,13}$/.test(normalized) ? normalized : null;
}

export function isDigitsOnly(value: string | null | undefined, min: number, max: number): boolean {
  return typeof value === "string" && new RegExp(`^\\d{${min},${max}}$`).test(value);
}

/** Path penyimpanan milik user: "<uid>/..." tanpa traversal. */
export function isOwnStoragePath(path: string | null | undefined, userId: string): boolean {
  return (
    typeof path === "string" &&
    path.startsWith(`${userId}/`) &&
    !path.includes("..") &&
    !path.includes("\\") &&
    path.length <= 300
  );
}
