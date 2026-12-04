/**
 * Client-side HTML5 Canvas image compression utility.
 * Shrinks oversized camera photos (e.g. 5MB) to ~150-250 KB JPEG in <300ms
 * with max width 1280px and 0.75 quality while preserving receipt/KTP legibility.
 */

export interface ImageCompressionOptions {
  maxWidth?: number;
  quality?: number;
}

export async function compressImage(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<File> {
  const { maxWidth = 1280, quality = 0.75 } = options;

  // Skip non-image files (e.g., PDF documents) or animated GIFs
  if (
    typeof window === "undefined" ||
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
    return file;
  }

  try {
    const img = await loadImageElement(file);
    const origWidth = img.naturalWidth || img.width;
    const origHeight = img.naturalHeight || img.height;

    if (!origWidth || !origHeight) {
      return file;
    }

    // Calculate proportional target dimensions without upscaling
    let targetWidth = origWidth;
    let targetHeight = origHeight;
    if (origWidth > maxWidth) {
      targetWidth = maxWidth;
      targetHeight = Math.round((origHeight * maxWidth) / origWidth);
    }

    // If image is already compact (< 180 KB) and fits maxWidth, skip unnecessary re-encoding
    if (origWidth <= maxWidth && file.size <= 180 * 1024) {
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    // White background so transparent PNGs become crisp JPEG documents
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
    });

    if (!blob) {
      return file;
    }

    // Only replace with compressed version if it actually reduced size or resized width
    if (blob.size >= file.size && origWidth <= maxWidth) {
      return file;
    }

    const baseName = file.name.replace(/\.[^/.]+$/, "");
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch {
    // Fallback cleanly to original file if canvas operations fail
    return file;
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}
