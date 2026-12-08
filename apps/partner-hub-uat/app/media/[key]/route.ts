import { env } from "cloudflare:workers";

const allowedKey = /^[a-f0-9-]+\.(?:jpe?g|png|webp|avif)$/i;

export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  if (!allowedKey.test(key) || !env.BUCKET) return new Response("Not found", { status: 404 });
  const object = await env.BUCKET.get(`destinations/${key}`);
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  return new Response(object.body, { headers });
}
