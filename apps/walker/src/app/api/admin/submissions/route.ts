import { NextResponse } from "next/server";
import { PROGRAM } from "@/lib/apply/validate";
import type { Affiliation } from "@/lib/apply/validate";
import { IMAGE_BUCKET, serviceClient, validBearer } from "@/lib/apply/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_LINK_SECONDS = 7 * 24 * 3600;

interface Row {
  id: string;
  status: string;
  created_at: string;
  updated_at: string;
  work_title: string | null;
  work_description: string;
  image_paths: string[];
  registrant: {
    kind: string; name: string; contact_name: string | null; email: string; phone: string | null;
    neighborhood: string | null; links: string[]; languages: string[]; bio: string | null; mediums: string[];
    affiliations: Affiliation[]; causes: string[]; causes_other: string | null; nonprofits_interest: string | null;
    registry_opt_in: boolean; source: string | null;
  };
}

/** Feed for the live spreadsheet. Contains contact details: bearer token required. */
export async function GET(req: Request) {
  if (!validBearer(req, process.env.ADMIN_EXPORT_TOKEN)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const client = serviceClient();
  if (!client) return NextResponse.json({ error: "unavailable" }, { status: 503 });

  const { data, error } = await client
    .from("program_submissions")
    .select(
      "id,status,created_at,updated_at,work_title,work_description,image_paths," +
        "registrant:registrants(kind,name,contact_name,email,phone,neighborhood,links,languages,bio,mediums,affiliations,causes,causes_other,nonprofits_interest,registry_opt_in,source)"
    )
    .eq("program", PROGRAM)
    .order("created_at")
    .limit(2000);
  if (error) {
    console.error("export failed:", error.message);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
  const rows = (data ?? []) as unknown as Row[];

  const paths = rows.flatMap((r) => r.image_paths);
  const links = new Map<string, string>();
  if (paths.length > 0) {
    const signed = await client.storage.from(IMAGE_BUCKET).createSignedUrls(paths, IMAGE_LINK_SECONDS);
    for (const s of signed.data ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
  }

  return NextResponse.json(
    {
      program: PROGRAM,
      rows: rows.map((r) => ({
        id: r.id,
        submitted: r.created_at,
        updated: r.updated_at,
        status: r.status,
        type: r.registrant.kind,
        name: r.registrant.name,
        contact: r.registrant.contact_name ?? "",
        email: r.registrant.email,
        phone: r.registrant.phone ?? "",
        neighborhood: r.registrant.neighborhood ?? "",
        mediums: r.registrant.mediums.join(", "),
        work_title: r.work_title ?? "",
        work_description: r.work_description,
        links: r.registrant.links.join("\n"),
        images: r.image_paths.map((p) => links.get(p) ?? "").filter(Boolean).join("\n"),
        bio: r.registrant.bio ?? "",
        affiliations: r.registrant.affiliations.map((a) => `${a.name} (${a.type})`).join("; "),
        causes: [...r.registrant.causes, r.registrant.causes_other ?? ""].filter(Boolean).join(", "),
        nonprofits: r.registrant.nonprofits_interest ?? "",
        languages: r.registrant.languages.join(", "),
        registry_opt_in: r.registrant.registry_opt_in ? "yes" : "no",
        source: r.registrant.source ?? "",
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
