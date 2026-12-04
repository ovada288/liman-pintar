import { createClient } from "@/lib/supabase/client";
import { validateDocumentFile } from "@/lib/validation";
import { compressImage } from "@/lib/imageCompression";

/**
 * Generates a short-lived Signed URL for secure private documents in 'documents' or 'dokumen-warga' bucket.
 * Default expiration is 300 seconds (5 minutes).
 */
export async function getSignedDocumentUrl(
  pathOrUrl: string,
  expiresInSeconds: number = 300
): Promise<string | null> {
  if (!pathOrUrl) return null;

  let relativePath = pathOrUrl.trim();
  const match = relativePath.match(/(?:documents|dokumen-warga)\/(.+)$/);
  if (match && match[1]) {
    relativePath = match[1].split("?")[0];
  }

  // If path is a data URL
  if (relativePath.startsWith("data:")) {
    return relativePath;
  }

  try {
    const supabase = createClient();
    const { data, error } = await supabase.storage
      .from("documents")
      .createSignedUrl(relativePath, expiresInSeconds);

    if (error || !data?.signedUrl) {
      // Fallback attempt to dokumen-warga bucket
      const { data: fallbackData } = await supabase.storage
        .from("dokumen-warga")
        .createSignedUrl(relativePath, expiresInSeconds);

      if (fallbackData?.signedUrl) return fallbackData.signedUrl;
      return pathOrUrl;
    }

    return data.signedUrl;
  } catch (err) {
    console.error("Kesalahan signed URL storage dokumen:", err);
    return pathOrUrl;
  }
}

/**
 * Generates a short-lived Signed URL (300 seconds / 5 minutes) for private payment proofs.
 */
export async function getSignedPaymentProofUrl(
  pathOrUrl: string,
  expiresInSeconds: number = 300
): Promise<string | null> {
  if (!pathOrUrl) return null;

  let relativePath = pathOrUrl.trim();
  const match = relativePath.match(/bukti-pembayaran\/(.+)$/);
  if (match && match[1]) {
    relativePath = match[1].split("?")[0];
  }

  if (relativePath.startsWith("data:")) {
    return relativePath;
  }

  try {
    const supabase = createClient();
    const { data, error } = await supabase.storage
      .from("bukti-pembayaran")
      .createSignedUrl(relativePath, expiresInSeconds);

    if (error || !data?.signedUrl) {
      return pathOrUrl;
    }

    return data.signedUrl;
  } catch (err) {
    console.error("Kesalahan signed URL bukti pembayaran:", err);
    return pathOrUrl;
  }
}

/**
 * Uploads a resident document (KTP, KK, Syarat Surat, Aduan) to private bucket 'documents'.
 * Uses a secure UUID-based randomized filename inside user subfolder.
 */
export async function uploadPrivateDocument(
  userId: string,
  folder: "kk" | "ktp" | "surat" | "aduan" | "kas" | "pengumuman",
  file: File
): Promise<{ path: string | null; error: string | null }> {
  try {
    const processedFile = file.type.startsWith("image/")
      ? await compressImage(file, { maxWidth: 1280, quality: 0.75 })
      : file;

    const fileVal = validateDocumentFile(processedFile);
    if (!fileVal.isValid) {
      return { path: null, error: fileVal.error || "Berkas tidak diizinkan." };
    }

    const supabase = createClient();
    const fileExt = processedFile.name.split(".").pop()?.toLowerCase() || "pdf";
    const uniqueId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const fileName = `${userId}/${folder}/${uniqueId}.${fileExt}`;

    const { error } = await supabase.storage
      .from("documents")
      .upload(fileName, processedFile, {
        cacheControl: "3600",
        upsert: false,
      });

    if (error) {
      return { path: null, error: error.message };
    }

    return { path: fileName, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah dokumen";
    return { path: null, error: message };
  }
}

/**
 * Uploads a resident payment proof (JPG, PNG, WEBP) to private 'bukti-pembayaran' bucket.
 * Uses a randomized UUID-based filename inside user subfolder.
 */
export async function uploadBuktiPembayaran(
  userId: string,
  file: File
): Promise<{ url: string | null; path: string | null; error: string | null }> {
  try {
    const processedFile = await compressImage(file, { maxWidth: 1280, quality: 0.75 });

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(processedFile.type)) {
      return { url: null, path: null, error: "Format berkas harus berupa JPG, PNG, atau WEBP." };
    }
    if (processedFile.size > 5 * 1024 * 1024) {
      return { url: null, path: null, error: "Ukuran berkas maksimal 5MB." };
    }

    const supabase = createClient();
    const fileExt = processedFile.name.split(".").pop()?.toLowerCase() || "jpg";
    const uniqueId = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const fileName = `${userId}/${uniqueId}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("bukti-pembayaran")
      .upload(fileName, processedFile, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      return { url: null, path: null, error: uploadError.message };
    }

    // Return the relative storage path for private bucket access
    return { url: fileName, path: fileName, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah bukti transfer.";
    return { url: null, path: null, error: message };
  }
}
