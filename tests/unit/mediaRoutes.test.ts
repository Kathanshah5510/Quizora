import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const findUnique = vi.fn();
const create = vi.fn();
vi.mock("@/lib/db", () => ({
  db: { mediaAsset: { findUnique: (...a: unknown[]) => findUnique(...a), create: (...a: unknown[]) => create(...a) } },
}));

const requireAdmin = vi.fn();
vi.mock("@/lib/auth", () => ({ requireAdmin: (...a: unknown[]) => requireAdmin(...a) }));

const { GET } = await import("@/app/api/media/[id]/route");
const { POST } = await import("@/app/api/admin/media/route");

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

function uploadRequest(bytes: Buffer, name: string, type: string) {
  const fd = new FormData();
  fd.append("file", new File([new Uint8Array(bytes)], name, { type }));
  return new NextRequest("http://localhost/api/admin/media", { method: "POST", body: fd });
}

beforeEach(() => {
  findUnique.mockReset();
  create.mockReset();
  requireAdmin.mockReset();
});

describe("POST /api/admin/media — upload stores the image in the database", () => {
  it("rejects anonymous uploads", async () => {
    requireAdmin.mockResolvedValue(null);
    const res = await POST(uploadRequest(PNG, "a.png", "image/png"));
    expect(res.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it("saves the bytes in the row and returns an /api/media URL", async () => {
    requireAdmin.mockResolvedValue({ id: "admin-1" });
    create.mockResolvedValue({ id: "asset-1" });

    const res = await POST(uploadRequest(PNG, "chart.png", "image/png"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.id).toBe("asset-1");
    expect(json.url).toBe("/api/media/asset-1");

    const data = create.mock.calls[0][0].data;
    expect(data.storageProvider).toBe("DATABASE");
    expect(data.mimeType).toBe("image/png");
    expect(Buffer.from(data.data).equals(PNG)).toBe(true);
    expect(data.uploadedById).toBe("admin-1");
  });

  it("refuses a non-image even if it claims to be a PNG", async () => {
    requireAdmin.mockResolvedValue({ id: "admin-1" });
    const res = await POST(uploadRequest(Buffer.from("<script>x</script>"), "x.png", "image/png"));
    expect(res.status).toBe(422);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("GET /api/media/[id] — serving", () => {
  const call = (id: string) =>
    GET(new NextRequest(`http://localhost/api/media/${id}`), { params: Promise.resolve({ id }) });

  it("returns the stored bytes with the right type and long-lived cache headers", async () => {
    findUnique.mockResolvedValue({ data: new Uint8Array(PNG), mimeType: "image/png", storageKey: "db/x" });
    const res = await call("asset-1");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("content-length")).toBe(String(PNG.length));
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect(res.headers.get("cache-control")).toContain("s-maxage=31536000");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("is publicly readable — students are not logged in as admins", async () => {
    findUnique.mockResolvedValue({ data: new Uint8Array(PNG), mimeType: "image/png", storageKey: "db/x" });
    await call("asset-1");
    expect(requireAdmin).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown id", async () => {
    findUnique.mockResolvedValue(null);
    expect((await call("nope")).status).toBe(404);
  });

  it("redirects images uploaded before the move to the database", async () => {
    findUnique.mockResolvedValue({ data: null, mimeType: "image/png", storageKey: "uploads/old_abc.png" });
    const res = await call("legacy");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/uploads/old_abc.png");
  });

  it("returns 404 when there are no bytes and no legacy file", async () => {
    findUnique.mockResolvedValue({ data: null, mimeType: "image/png", storageKey: "db/gone" });
    expect((await call("empty")).status).toBe(404);
  });

  it("only selects the columns it needs", async () => {
    findUnique.mockResolvedValue(null);
    await call("asset-1");
    expect(findUnique.mock.calls[0][0].select).toEqual({ data: true, mimeType: true, storageKey: true });
  });
});
