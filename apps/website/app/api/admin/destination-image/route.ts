import { env } from "cloudflare:workers";
import { isAdminRequest } from "../../../../lib/admin-auth";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  if (!env.BUCKET) return Response.json({ error: "Penyimpanan foto belum tersedia. Coba lagi setelah konfigurasi selesai." }, { status: 503 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "File foto tidak terbaca." }, { status: 400 });
  }
  const file = form.get("image");
  if (!(file instanceof File)) return Response.json({ error: "Pilih file foto terlebih dahulu." }, { status: 400 });
  const extension = extensions[file.type];
  if (!extension) return Response.json({ error: "Gunakan foto JPG, PNG, WebP, atau AVIF." }, { status: 400 });
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE) return Response.json({ error: "Ukuran foto maksimal 8 MB." }, { status: 400 });

  const key = `destinations/${crypto.randomUUID()}.${extension}`;
  await env.BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
  });
  return Response.json({ url: `/media/${key.split("/")[1]}` });
}
