import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROGRAM, cleanSource } from "./validate";
import type { Application } from "./validate";

export const IMAGE_BUCKET = "submission-images";
const MAX_PER_HOUR_PER_NETWORK = 15;

/** Service-role client. Server only: it bypasses row-level security, so never import this from client code. */
export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function networkHash(req: Request): string {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";
  return createHash("sha256").update(`${process.env.IP_HASH_SALT ?? "artwalk"}:${ip}`).digest("hex");
}

export async function overLimit(client: SupabaseClient, ipHash: string): Promise<boolean> {
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error } = await client
    .from("program_submissions")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", since);
  if (error) throw new Error(`rate check: ${error.message}`);
  return (count ?? 0) >= MAX_PER_HOUR_PER_NETWORK;
}

/** Saves (or updates, when the same email applies again) and returns a short reference. */
export async function saveApplication(client: SupabaseClient, app: Application, ipHash: string): Promise<string> {
  const reg = await client
    .from("registrants")
    .upsert(
      {
        kind: app.kind,
        name: app.name,
        contact_name: app.contactName,
        email: app.email,
        phone: app.phone,
        neighborhood: app.neighborhood,
        links: app.links,
        languages: app.languages,
        bio: app.bio,
        mediums: app.mediums,
        affiliations: app.affiliations,
        causes: app.causes,
        causes_other: app.causesOther,
        nonprofits_interest: app.nonprofitsInterest,
        registry_opt_in: app.registryOptIn,
        source: app.source,
      },
      { onConflict: "email_key" }
    )
    .select("id")
    .single();
  if (reg.error) throw new Error(`registrant: ${reg.error.message}`);

  // status is left out on purpose: re-submitting must not reset a review decision.
  const sub = await client
    .from("program_submissions")
    .upsert(
      {
        registrant_id: (reg.data as { id: string }).id,
        program: PROGRAM,
        work_title: app.workTitle,
        work_description: app.workDescription,
        image_paths: app.imagePaths,
        rights_confirmed: true,
        contact_ok: true,
        ip_hash: ipHash,
      },
      { onConflict: "registrant_id,program" }
    )
    .select("id")
    .single();
  if (sub.error) throw new Error(`submission: ${sub.error.message}`);
  return (sub.data as { id: string }).id.slice(0, 8).toUpperCase();
}

export function validBearer(req: Request, expected: string | undefined): boolean {
  if (!expected || expected.length < 24) return false;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** The public link the QR code opens. Always the canonical site, never a preview URL. */
export function applyUrl(source: unknown): string {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://artwalk.miami").replace(/\/+$/, "");
  const src = cleanSource(source);
  return src ? `${site}/apply?src=${src}` : `${site}/apply`;
}
