import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * Serves an uploaded question image from the database. Public on purpose:
 * students load these while taking an exam. Asset ids are random and the
 * content never changes once uploaded, so responses are cached for a year.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const asset = await db.mediaAsset.findUnique({
    where: { id },
    select: { data: true, mimeType: true, storageKey: true },
  });
  if (!asset) return new NextResponse("Not found", { status: 404 });

  if (asset.data) {
    return new NextResponse(new Uint8Array(asset.data), {
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(asset.data.byteLength),
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
        // Belt and braces: even if something other than an image were ever stored
        // here, the browser would neither sniff it nor run it.
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }

  // Images uploaded before images moved into the database lived under public/uploads.
  if (asset.storageKey.startsWith("uploads/")) {
    return NextResponse.redirect(new URL(`/${asset.storageKey}`, req.url));
  }

  return new NextResponse("Not found", { status: 404 });
}
