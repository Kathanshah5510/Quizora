const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

// Vercel rejects request bodies over 4.5 MB (and caps responses at the same
// size), so the limit has to sit below that.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export interface ValidatedImage {
  filename: string; // sanitised original filename
  mimeType: string; // detected from the file contents, not from the upload headers
  sizeBytes: number;
  data: Buffer;
}

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaValidationError";
  }
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .slice(0, 120);
}

/** Identifies an image from its leading bytes. The browser-supplied type is not trusted. */
export function detectImageType(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "image/png";
  }
  if (buf.length >= 6 && (buf.toString("latin1", 0, 6) === "GIF87a" || buf.toString("latin1", 0, 6) === "GIF89a")) {
    return "image/gif";
  }
  if (buf.length >= 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export async function readUploadedImage(file: File): Promise<ValidatedImage> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new MediaValidationError(`File too large. Maximum size is ${MAX_IMAGE_BYTES / 1024 / 1024} MB`);
  }

  const data = Buffer.from(await file.arrayBuffer());
  const mimeType = detectImageType(data);
  if (!mimeType || !ALLOWED_MIME.has(mimeType)) {
    throw new MediaValidationError("Only JPEG, PNG, GIF, and WebP images are allowed");
  }

  return {
    filename: sanitizeFilename(file.name) || "image",
    mimeType,
    sizeBytes: data.length,
    data,
  };
}
