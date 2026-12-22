// Shared by the browser form and the API route. No imports on purpose, so it can run anywhere (and in plain Node tests).

export const PROGRAM = "artwalk-2027";

export const KINDS = ["artist", "gallery", "collective"] as const;
export const AFFILIATION_TYPES = ["gallery", "nonprofit", "collective", "school", "other"] as const;
export const LOCALES = ["en", "es", "ht"] as const;
export const MEDIUM_IDS = [
  "painting", "mural", "sculpture-3d", "light", "digital-ar", "photography", "sound", "performance", "mixed",
] as const;
export const CAUSE_IDS = [
  "arts-education", "climate-environment", "housing", "youth", "immigrant-support",
  "health-wellbeing", "accessibility", "heritage-history", "food-access", "seniors",
] as const;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export type Kind = (typeof KINDS)[number];
export type AffiliationType = (typeof AFFILIATION_TYPES)[number];
export type Locale = (typeof LOCALES)[number];
export type ErrorCode = "required" | "invalid_email" | "too_long" | "invalid" | "need_work_link" | "too_many" | "consent";

export interface Affiliation {
  name: string;
  type: AffiliationType;
}

export interface Application {
  kind: Kind;
  name: string;
  contactName: string | null;
  email: string;
  phone: string | null;
  neighborhood: string | null;
  links: string[];
  languages: Locale[];
  bio: string | null;
  mediums: string[];
  workTitle: string | null;
  workDescription: string;
  affiliations: Affiliation[];
  causes: string[];
  causesOther: string | null;
  nonprofitsInterest: string | null;
  imagePaths: string[];
  registryOptIn: boolean;
  source: string | null;
}

export type ParseResult =
  | { ok: true; value: Application }
  | { ok: false; errors: Record<string, ErrorCode> };

export const IMAGE_PATH_RE = /^pending\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-2]\.(jpg|png|webp|heic|heif)$/;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function pick<T extends string>(v: unknown, allowed: readonly T[]): { values: T[]; bad: boolean } {
  if (!Array.isArray(v)) return { values: [], bad: v !== undefined && v !== null };
  const values: T[] = [];
  let bad = false;
  for (const item of v) {
    if (typeof item === "string" && (allowed as readonly string[]).includes(item)) {
      if (!values.includes(item as T)) values.push(item as T);
    } else bad = true;
  }
  return { values, bad };
}

/** Turns "@handle", "instagram.com/x" or "https://..." into a clean https URL, or null if unusable. */
export function normalizeLink(raw: string): string | null {
  const s = raw.trim();
  if (!s || s.length > 300) return null;
  let candidate = s;
  if (/^@[A-Za-z0-9._]{1,30}$/.test(s)) candidate = `https://instagram.com/${s.slice(1)}`;
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) candidate = `https://${s}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.href.length <= 300 ? url.href : null;
  } catch {
    return null;
  }
}

export function cleanSource(raw: unknown): string | null {
  const s = text(raw).toLowerCase();
  return /^[a-z0-9-]{1,30}$/.test(s) ? s : null;
}

export function parseApplication(input: unknown): ParseResult {
  const errors: Record<string, ErrorCode> = {};
  const o: Record<string, unknown> =
    typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};

  const kindRaw = text(o["kind"]);
  const kind = (KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as Kind) : null;
  if (!kind) errors["kind"] = "required";

  const name = text(o["name"]);
  if (!name) errors["name"] = "required";
  else if (name.length > 120) errors["name"] = "too_long";

  const contactName = text(o["contactName"]);
  if (contactName.length > 120) errors["contactName"] = "too_long";

  const email = text(o["email"]);
  if (!email) errors["email"] = "required";
  else if (email.length > 254 || !EMAIL_RE.test(email)) errors["email"] = "invalid_email";

  const phone = text(o["phone"]);
  if (phone && (phone.length > 40 || !/^[0-9+()\-.\s]{5,40}$/.test(phone))) errors["phone"] = "invalid";

  const neighborhood = text(o["neighborhood"]);
  if (neighborhood.length > 120) errors["neighborhood"] = "too_long";

  const links: string[] = [];
  const rawLinks = Array.isArray(o["links"]) ? o["links"] : [];
  for (const l of rawLinks) {
    const t = text(l);
    if (!t) continue;
    const n = normalizeLink(t);
    if (!n) {
      errors["links"] = "invalid";
      break;
    }
    if (!links.includes(n)) links.push(n);
  }
  if (links.length > 5) errors["links"] = "too_many";

  const imagePaths = Array.isArray(o["imagePaths"]) ? o["imagePaths"].filter((p): p is string => typeof p === "string") : [];
  if (imagePaths.length > MAX_IMAGES) errors["imagePaths"] = "too_many";
  else if (!imagePaths.every((p) => IMAGE_PATH_RE.test(p))) errors["imagePaths"] = "invalid";
  if (!errors["links"] && !errors["imagePaths"] && links.length === 0 && imagePaths.length === 0) {
    errors["links"] = "need_work_link";
  }

  const langs = pick(o["languages"], LOCALES);
  if (langs.bad) errors["languages"] = "invalid";

  const bio = text(o["bio"]);
  if (bio.length > 1000) errors["bio"] = "too_long";

  const mediums = pick(o["mediums"], MEDIUM_IDS);
  if (mediums.bad) errors["mediums"] = "invalid";

  const workTitle = text(o["workTitle"]);
  if (workTitle.length > 160) errors["workTitle"] = "too_long";

  const workDescription = text(o["workDescription"]);
  if (!workDescription) errors["workDescription"] = "required";
  else if (workDescription.length > 1500) errors["workDescription"] = "too_long";

  const affiliations: Affiliation[] = [];
  const rawAff = Array.isArray(o["affiliations"]) ? o["affiliations"] : [];
  for (const a of rawAff) {
    if (typeof a !== "object" || a === null) continue;
    const rec = a as Record<string, unknown>;
    const affName = text(rec["name"]);
    if (!affName) continue;
    if (affName.length > 120) {
      errors["affiliations"] = "too_long";
      break;
    }
    const t = text(rec["type"]);
    affiliations.push({
      name: affName,
      type: (AFFILIATION_TYPES as readonly string[]).includes(t) ? (t as AffiliationType) : "other",
    });
  }
  if (affiliations.length > 8) errors["affiliations"] = "too_many";

  const causes = pick(o["causes"], CAUSE_IDS);
  if (causes.bad) errors["causes"] = "invalid";

  const causesOther = text(o["causesOther"]);
  if (causesOther.length > 300) errors["causesOther"] = "too_long";

  const nonprofitsInterest = text(o["nonprofitsInterest"]);
  if (nonprofitsInterest.length > 600) errors["nonprofitsInterest"] = "too_long";

  if (o["rightsConfirmed"] !== true) errors["rightsConfirmed"] = "consent";
  if (o["contactOk"] !== true) errors["contactOk"] = "consent";

  if (Object.keys(errors).length > 0 || !kind) return { ok: false, errors };

  return {
    ok: true,
    value: {
      kind,
      name,
      contactName: contactName || null,
      email,
      phone: phone || null,
      neighborhood: neighborhood || null,
      links,
      languages: langs.values,
      bio: bio || null,
      mediums: mediums.values,
      workTitle: workTitle || null,
      workDescription,
      affiliations,
      causes: causes.values,
      causesOther: causesOther || null,
      nonprofitsInterest: nonprofitsInterest || null,
      imagePaths,
      registryOptIn: o["registryOptIn"] === true,
      source: cleanSource(o["source"]),
    },
  };
}
