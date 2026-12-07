/** Public URL for an uploaded image. Served from the database by /api/media/[id]. */
export function mediaUrl(assetId: string): string {
  return `/api/media/${assetId}`;
}
