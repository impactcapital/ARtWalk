import { NextResponse } from "next/server";
import { IMAGE_TYPES, MAX_IMAGES } from "@/lib/apply/validate";
import { IMAGE_BUCKET, networkHash, serviceClient } from "@/lib/apply/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
};

// Best effort per server instance; the bucket's size and type limits are the hard stop.
const recent = new Map<string, number[]>();
function tooMany(key: string): boolean {
  const cutoff = Date.now() - 3_600_000;
  const hits = (recent.get(key) ?? []).filter((t) => t > cutoff);
  hits.push(Date.now());
  recent.set(key, hits);
  return hits.length > 30;
}

export async function POST(req: Request) {
  const client = serviceClient();
  if (!client) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  if (tooMany(networkHash(req))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  let types: unknown;
  try {
    types = ((await req.json()) as { types?: unknown }).types;
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  if (
    !Array.isArray(types) || types.length < 1 || types.length > MAX_IMAGES ||
    !types.every((t): t is string => typeof t === "string" && (IMAGE_TYPES as readonly string[]).includes(t))
  ) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const batch = crypto.randomUUID();
  const items: { path: string; token: string }[] = [];
  for (const [i, type] of types.entries()) {
    const path = `pending/${batch}/${i}.${EXT[type]}`;
    const { data, error } = await client.storage.from(IMAGE_BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      console.error("upload url failed:", error?.message);
      return NextResponse.json({ error: "server" }, { status: 500 });
    }
    items.push({ path, token: data.token });
  }
  return NextResponse.json({ items });
}
