import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { readUploadedImage, MediaValidationError } from "@/lib/utils/mediaStorage";
import { mediaUrl } from "@/lib/utils/mediaUrl";

export async function POST(req: NextRequest) {
  const user = await requireAdmin();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let file: File | null = null;
  try {
    const fd = await req.formData();
    const f = fd.get("file");
    if (!f || typeof f === "string") {
      return NextResponse.json({ error: "Missing file (field name: file)" }, { status: 400 });
    }
    file = f as File;
  } catch {
    return NextResponse.json({ error: "Failed to parse multipart data" }, { status: 400 });
  }

  try {
    const image = await readUploadedImage(file);

    const asset = await db.mediaAsset.create({
      data: {
        filename: image.filename,
        mimeType: image.mimeType,
        sizeBytes: image.sizeBytes,
        storageKey: `db/${crypto.randomUUID()}`,
        storageProvider: "DATABASE",
        data: new Uint8Array(image.data),
        uploadedById: user.id,
      },
      select: { id: true },
    });

    return NextResponse.json({
      id: asset.id,
      url: mediaUrl(asset.id),
      filename: image.filename,
      sizeBytes: image.sizeBytes,
    });
  } catch (err) {
    if (err instanceof MediaValidationError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("[media upload]", err);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
