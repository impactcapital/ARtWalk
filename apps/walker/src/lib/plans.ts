import type { SupabaseClient } from "@supabase/supabase-js";
import type { ArtCandidate } from "@/lib/ike";

export interface PlanSummary {
  id: string;
  name: string;
}

export interface PlanData {
  id: string;
  name: string;
  defaultRangeM: number;
  overrides: Record<string, number>;
  art: ArtCandidate[];
}

interface PlanRow {
  id: string;
  name: string;
  default_range_m: number;
}
interface RangeRow {
  site_id: string;
  range_m: number;
}
interface ArtRow {
  id: string;
  name: string;
  lon: number;
  lat: number;
  notes: string | null;
}

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

export async function isStaff(client: SupabaseClient): Promise<boolean> {
  const { data, error } = await client.rpc("is_staff");
  check(error, "Could not check staff access");
  return data === true;
}

export async function listPlans(client: SupabaseClient): Promise<PlanSummary[]> {
  const { data, error } = await client
    .from("plans")
    .select("id,name")
    .order("updated_at", { ascending: false });
  check(error, "Could not load plans");
  return (data ?? []) as PlanSummary[];
}

export async function createPlan(client: SupabaseClient, name: string, defaultRangeM: number): Promise<PlanSummary> {
  const { data, error } = await client
    .from("plans")
    .insert({ name: name.trim(), default_range_m: defaultRangeM })
    .select("id,name")
    .single();
  check(error, "Could not create plan");
  return data as PlanSummary;
}

export async function deletePlan(client: SupabaseClient, planId: string): Promise<void> {
  const { error } = await client.from("plans").delete().eq("id", planId);
  check(error, "Could not delete plan");
}

export async function loadPlan(client: SupabaseClient, planId: string): Promise<PlanData> {
  const [plan, ranges, art] = await Promise.all([
    client.from("plans").select("id,name,default_range_m").eq("id", planId).maybeSingle(),
    client.from("plan_site_ranges").select("site_id,range_m").eq("plan_id", planId),
    client.from("plan_art").select("id,name,lon,lat,notes").eq("plan_id", planId).order("created_at"),
  ]);
  check(plan.error, "Could not load plan");
  check(ranges.error, "Could not load site ranges");
  check(art.error, "Could not load art");
  if (!plan.data) throw new Error("That plan no longer exists");
  const p = plan.data as PlanRow;
  return {
    id: p.id,
    name: p.name,
    defaultRangeM: p.default_range_m,
    overrides: Object.fromEntries(((ranges.data ?? []) as RangeRow[]).map((r) => [r.site_id, r.range_m])),
    art: ((art.data ?? []) as ArtRow[]).map((a) => ({
      id: a.id,
      name: a.name,
      lon: a.lon,
      lat: a.lat,
      notes: a.notes ?? "",
    })),
  };
}

export async function setDefaultRange(client: SupabaseClient, planId: string, rangeM: number): Promise<void> {
  const { error } = await client.from("plans").update({ default_range_m: rangeM }).eq("id", planId);
  check(error, "Could not save range");
}

export async function setSiteRange(
  client: SupabaseClient,
  planId: string,
  siteId: string,
  rangeM: number
): Promise<void> {
  const { error } = await client
    .from("plan_site_ranges")
    .upsert({ plan_id: planId, site_id: siteId, range_m: rangeM }, { onConflict: "plan_id,site_id" });
  check(error, "Could not save site range");
}

export async function clearSiteRange(client: SupabaseClient, planId: string, siteId: string): Promise<void> {
  const { error } = await client.from("plan_site_ranges").delete().eq("plan_id", planId).eq("site_id", siteId);
  check(error, "Could not reset site range");
}

export async function addArt(client: SupabaseClient, planId: string, art: ArtCandidate): Promise<void> {
  const { error } = await client.from("plan_art").insert({
    id: art.id,
    plan_id: planId,
    name: art.name,
    lon: art.lon,
    lat: art.lat,
    notes: art.notes ? art.notes : null,
  });
  check(error, "Could not save art");
}

export async function updateArt(
  client: SupabaseClient,
  artId: string,
  patch: { name?: string; notes?: string }
): Promise<void> {
  const row: Record<string, string | null> = {};
  if (patch.name !== undefined) row["name"] = patch.name.trim();
  if (patch.notes !== undefined) row["notes"] = patch.notes === "" ? null : patch.notes;
  const { error } = await client.from("plan_art").update(row).eq("id", artId);
  check(error, "Could not update art");
}

export async function deleteArt(client: SupabaseClient, artId: string): Promise<void> {
  const { error } = await client.from("plan_art").delete().eq("id", artId);
  check(error, "Could not delete art");
}

export async function clearArt(client: SupabaseClient, planId: string): Promise<void> {
  const { error } = await client.from("plan_art").delete().eq("plan_id", planId);
  check(error, "Could not clear art");
}
