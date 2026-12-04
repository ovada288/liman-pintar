/**
 * LIMAN PINTAR - Input Validation & Security Rules
 * Engineered by Programmer: Ovada Dharma Yudha
 */

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates that NIK is strictly 16 numeric digits.
 */
export function validateNIK(nik: string | undefined | null): ValidationResult {
  if (!nik || typeof nik !== "string") {
    return {
      isValid: false,
      error: "Nomor Induk Kependudukan (NIK) wajib diisi.",
    };
  }

  const trimmed = nik.trim();
  const nikRegex = /^\d{16}$/;

  if (!nikRegex.test(trimmed)) {
    return {
      isValid: false,
      error: "NIK harus terdiri dari tepat 16 digit angka numerik valid sesuai KTP.",
    };
  }

  return { isValid: true };
}

/**
 * Validates that Nomor KK is strictly 16 numeric digits.
 */
export function validateNomorKK(nomorKK: string | undefined | null): ValidationResult {
  if (!nomorKK || typeof nomorKK !== "string") {
    return {
      isValid: false,
      error: "Nomor Kartu Keluarga (KK) wajib diisi.",
    };
  }

  const trimmed = nomorKK.trim();
  const kkRegex = /^\d{16}$/;

  if (!kkRegex.test(trimmed)) {
    return {
      isValid: false,
      error: "Nomor Kartu Keluarga harus terdiri dari tepat 16 digit angka numerik valid.",
    };
  }

  return { isValid: true };
}

/**
 * Validates uploaded document files:
 * Strictly restricted to image/jpeg, image/png, image/webp, and application/pdf under 5MB.
 * Explicitly rejects SVG, HTML, scripts, and executable extensions to prevent stored XSS or RCE.
 */
export function validateDocumentFile(
  file: File | { type?: string; size?: number; name?: string } | null | undefined
): ValidationResult {
  if (!file) {
    return { isValid: true }; // Optional file
  }

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB in bytes
  const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];
  const ALLOWED_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "pdf"];
  const BLOCKED_EXTENSIONS = [
    "svg",
    "html",
    "htm",
    "xhtml",
    "xml",
    "exe",
    "bat",
    "cmd",
    "sh",
    "js",
    "mjs",
    "ts",
    "php",
    "py",
    "jar",
    "vbs",
    "scr",
  ];

  if (file.size && file.size > MAX_FILE_SIZE) {
    return {
      isValid: false,
      error: "Ukuran berkas melebihi batas maksimum 5MB. Silakan kompres berkas Anda.",
    };
  }

  const fileName = file.name || "";
  const ext = fileName.split(".").pop()?.toLowerCase() || "";

  if (BLOCKED_EXTENSIONS.includes(ext)) {
    return {
      isValid: false,
      error: "Format berkas berisiko (SVG/HTML/Executable) ditolak demi keamanan dokumen warga.",
    };
  }

  if (file.type && !ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
    return {
      isValid: false,
      error: "Format berkas tidak diizinkan. Hanya format JPG, PNG, WEBP, dan PDF yang diperbolehkan.",
    };
  }

  if (ext && !ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      isValid: false,
      error: "Ekstensi berkas tidak diizinkan. Hanya berkas .jpg, .jpeg, .png, .webp, dan .pdf yang diperbolehkan.",
    };
  }

  return { isValid: true };
}

/**
 * Validates full Surat Pengantar submission
 */
export function validateSuratPengantarInput(data: {
  nama_pemohon: string;
  nik_pemohon: string;
  nomor_kk: string;
  jenis_surat: string;
  keperluan: string;
  file?: File | null;
}): ValidationResult {
  if (!data.nama_pemohon || data.nama_pemohon.trim().length < 3) {
    return {
      isValid: false,
      error: "Nama pemohon wajib diisi minimal 3 karakter sesuai KTP.",
    };
  }

  const nikVal = validateNIK(data.nik_pemohon);
  if (!nikVal.isValid) return nikVal;

  const kkVal = validateNomorKK(data.nomor_kk);
  if (!kkVal.isValid) return kkVal;

  if (!data.jenis_surat || data.jenis_surat.trim().length === 0) {
    return {
      isValid: false,
      error: "Jenis surat pengantar wajib dipilih.",
    };
  }

  if (!data.keperluan || data.keperluan.trim().length < 5) {
    return {
      isValid: false,
      error: "Keperluan surat wajib dijelaskan secara rinci (minimal 5 karakter).",
    };
  }

  if (data.file) {
    const fileVal = validateDocumentFile(data.file);
    if (!fileVal.isValid) return fileVal;
  }

  return { isValid: true };
}

/**
 * Validates Kartu Keluarga registration
 */
export function validateKartuKeluargaInput(data: {
  nomor_kk: string;
  nama_kepala: string;
  nik_kepala: string;
  alamat_blok: string;
  file?: File | null;
}): ValidationResult {
  const kkVal = validateNomorKK(data.nomor_kk);
  if (!kkVal.isValid) return kkVal;

  if (!data.nama_kepala || data.nama_kepala.trim().length < 3) {
    return {
      isValid: false,
      error: "Nama kepala keluarga wajib diisi minimal 3 karakter.",
    };
  }

  const nikVal = validateNIK(data.nik_kepala);
  if (!nikVal.isValid) return nikVal;

  if (!data.alamat_blok || data.alamat_blok.trim().length < 3) {
    return {
      isValid: false,
      error: "Alamat/Blok rumah wajib diisi dengan jelas.",
    };
  }

  if (data.file) {
    const fileVal = validateDocumentFile(data.file);
    if (!fileVal.isValid) return fileVal;
  }

  return { isValid: true };
}
