import { NextResponse } from "next/server";
import { parseApplication } from "@/lib/apply/validate";
import { networkHash, overLimit, saveApplication, serviceClient } from "@/lib/apply/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIN_FILL_MS = 3000;

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 60_000) return NextResponse.json({ error: "too_large" }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const client = serviceClient();
  if (!client) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  // Bots fill the hidden field or submit instantly. Answer as if it worked, store nothing.
  const elapsed = typeof body["elapsedMs"] === "number" ? body["elapsedMs"] : 0;
  if (body["companyWebsite"] || elapsed < MIN_FILL_MS) {
    return NextResponse.json({ ok: true, reference: "RECEIVED" });
  }

  const result = parseApplication(body);
  if (!result.ok) return NextResponse.json({ error: "invalid", errors: result.errors }, { status: 400 });

  try {
    const ip = networkHash(req);
    if (await overLimit(client, ip)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const reference = await saveApplication(client, result.value, ip);
    return NextResponse.json({ ok: true, reference });
  } catch (e) {
    console.error("apply failed:", e instanceof Error ? e.message : "unknown error");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
