import { describe, it, expect } from "vitest";
import {
  detectImageType,
  readUploadedImage,
  MediaValidationError,
  MAX_IMAGE_BYTES,
} from "@/lib/utils/mediaStorage";
import { mediaUrl } from "@/lib/utils/mediaUrl";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const GIF = Buffer.from("GIF89a\x01\x00\x01\x00", "latin1");
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBPVP8 ")]);

const file = (bytes: Buffer | Uint8Array, name: string, type = "") => new File([new Uint8Array(bytes)], name, { type });

describe("detectImageType", () => {
  it("recognises the four allowed formats from their leading bytes", () => {
    expect(detectImageType(PNG)).toBe("image/png");
    expect(detectImageType(JPEG)).toBe("image/jpeg");
    expect(detectImageType(GIF)).toBe("image/gif");
    expect(detectImageType(WEBP)).toBe("image/webp");
  });

  it("rejects everything else", () => {
    expect(detectImageType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(detectImageType(Buffer.from("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(detectImageType(Buffer.from("%PDF-1.4"))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe("readUploadedImage", () => {
  it("accepts a real image and returns its bytes", async () => {
    const img = await readUploadedImage(file(PNG, "diagram.png", "image/png"));
    expect(img.mimeType).toBe("image/png");
    expect(img.sizeBytes).toBe(PNG.length);
    expect(img.data.equals(PNG)).toBe(true);
  });

  it("trusts the file contents, not the type the browser claims", async () => {
    const img = await readUploadedImage(file(JPEG, "photo.png", "image/png"));
    expect(img.mimeType).toBe("image/jpeg");
  });

  it("accepts an image when the browser sends no type at all", async () => {
    const img = await readUploadedImage(file(GIF, "anim.gif", ""));
    expect(img.mimeType).toBe("image/gif");
  });

  it("rejects HTML or script disguised as an image", async () => {
    const fake = file(Buffer.from("<script>alert(1)</script>"), "evil.png", "image/png");
    await expect(readUploadedImage(fake)).rejects.toBeInstanceOf(MediaValidationError);
  });

  it("rejects SVG, which can carry scripts", async () => {
    const svg = file(Buffer.from("<svg onload='alert(1)'/>"), "x.svg", "image/svg+xml");
    await expect(readUploadedImage(svg)).rejects.toThrow(/Only JPEG, PNG, GIF, and WebP/);
  });

  it("rejects files over the size limit", async () => {
    const big = file(Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES)]), "big.png", "image/png");
    await expect(readUploadedImage(big)).rejects.toThrow(/too large/);
  });

  it("keeps the limit under Vercel's 4.5 MB request cap", () => {
    expect(MAX_IMAGE_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });

  it("sanitises awkward filenames", async () => {
    const img = await readUploadedImage(file(PNG, "my diagram (final)!!.png", "image/png"));
    expect(img.filename).toMatch(/^[a-zA-Z0-9._-]+$/);
  });
});

describe("mediaUrl", () => {
  it("points at the database-backed route, not a file on disk", () => {
    expect(mediaUrl("abc123")).toBe("/api/media/abc123");
  });
});
