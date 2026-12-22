"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import {
  AFFILIATION_TYPES, CAUSE_IDS, IMAGE_TYPES, KINDS, LOCALES, MAX_IMAGES, MAX_IMAGE_BYTES, MEDIUM_IDS, parseApplication,
} from "@/lib/apply/validate";
import type { AffiliationType, ErrorCode, Kind, Locale } from "@/lib/apply/validate";
import {
  AFFILIATION_LABELS, CAUSE_LABELS, ERROR_TEXT, LOCALE_NAMES, MEDIUM_LABELS, STIPEND, T, pickLocale,
} from "@/lib/apply/content";
import { supabase } from "@/lib/supabase";

type Phase = "editing" | "uploading" | "sending" | "done";
type Errors = Record<string, ErrorCode>;

const EMPTY = {
  name: "", contactName: "", email: "", phone: "", neighborhood: "", links: "", bio: "",
  workTitle: "", workDescription: "", causesOther: "", nonprofitsInterest: "", companyWebsite: "",
};
type TextKey = keyof typeof EMPTY;

export default function ApplyForm() {
  const [locale, setLocale] = useState<Locale>("en");
  const [kind, setKind] = useState<Kind>("artist");
  const [text, setText] = useState(EMPTY);
  const [languages, setLanguages] = useState<string[]>([]);
  const [mediums, setMediums] = useState<string[]>([]);
  const [causes, setCauses] = useState<string[]>([]);
  const [affiliations, setAffiliations] = useState<{ name: string; type: AffiliationType }[]>([{ name: "", type: "gallery" }]);
  const [files, setFiles] = useState<File[]>([]);
  const [rights, setRights] = useState(false);
  const [contactOk, setContactOk] = useState(false);
  const [registry, setRegistry] = useState(false);
  const [flagged, setFlagged] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("editing");
  const [reference, setReference] = useState("");
  const startedAt = useRef(0);
  const uploaded = useRef(new Map<File, string>());

  useEffect(() => {
    startedAt.current = Date.now();
    setLocale(pickLocale(navigator.languages ?? [navigator.language]));
  }, []);

  const t = (key: keyof typeof T) => T[key][locale];
  const set = (key: TextKey) => (value: string) => setText((s) => ({ ...s, [key]: value }));

  // Stand-ins so chosen images can be validated before they are uploaded.
  const placeholders = () => files.map((_, i) => `pending/00000000-0000-0000-0000-000000000000/${i}.jpg`);

  const payload = (imagePaths: string[]) => ({
    ...text,
    kind,
    links: text.links.split(/[\n,]+/),
    languages, mediums, causes, affiliations, imagePaths,
    rightsConfirmed: rights, contactOk, registryOptIn: registry,
    source: new URLSearchParams(window.location.search).get("src"),
    elapsedMs: Date.now() - startedAt.current,
  });

  const stillWrong = (): Errors => {
    if (Object.keys(flagged).length === 0) return {};
    const now = parseApplication(payload(placeholders()));
    return now.ok ? {} : now.errors;
  };

  const showErrors = (found: Errors) => {
    setFlagged(found);
    setMessage(t("fixErrors"));
    setPhase("editing");
    const first = Object.keys(found)[0];
    if (first) document.getElementById(`f-${first}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  async function uploadImages(): Promise<string[]> {
    const todo = files.filter((f) => !uploaded.current.has(f));
    if (todo.length > 0) {
      const res = await fetch("/api/apply/upload-urls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ types: todo.map((f) => f.type) }),
      });
      if (!res.ok) throw new Error("upload-urls");
      const { items } = (await res.json()) as { items: { path: string; token: string }[] };
      for (const [i, file] of todo.entries()) {
        const slot = items[i];
        if (!slot) throw new Error("upload-slot");
        const { error } = await supabase.storage
          .from("submission-images")
          .uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type });
        if (error) throw error;
        uploaded.current.set(file, slot.path);
      }
    }
    return files.map((f) => uploaded.current.get(f)).filter((p): p is string => p !== undefined);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (phase !== "editing") return;
    setMessage(null);

    const check = parseApplication(payload(placeholders()));
    if (!check.ok) return showErrors(check.errors);
    setFlagged({});

    let paths: string[] = [];
    if (files.length > 0) {
      setPhase("uploading");
      try {
        paths = await uploadImages();
      } catch {
        setMessage(t("uploadFailed"));
        setPhase("editing");
        return;
      }
    }

    setPhase("sending");
    try {
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload(paths)),
      });
      const json = (await res.json()) as { reference?: string; errors?: Errors };
      if (res.status === 400 && json.errors) return showErrors(json.errors);
      if (!res.ok) {
        setMessage(res.status === 429 ? t("tooMany") : t("failed"));
        setPhase("editing");
        return;
      }
      setReference(json.reference ?? "");
      setPhase("done");
      window.scrollTo({ top: 0 });
    } catch {
      setMessage(t("failed"));
      setPhase("editing");
    }
  }

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const picked = [...list];
    const good = picked.filter((f) => f.size <= MAX_IMAGE_BYTES && (IMAGE_TYPES as readonly string[]).includes(f.type));
    setMessage(good.length < picked.length ? t("imageTooBig") : null);
    setFiles((cur) => [...cur, ...good].slice(0, MAX_IMAGES));
  };

  const errors = stillWrong();

  const field = (key: TextKey, label: string, opts: { area?: number; type?: string; hint?: string; auto?: string; max?: number } = {}) => (
    <Field id={key} label={label} hint={opts.hint} error={errors[key] ? ERROR_TEXT[errors[key]][locale] : undefined}>
      {opts.area ? (
        <textarea id={`i-${key}`} rows={opts.area} maxLength={opts.max} value={text[key]} onChange={(e) => set(key)(e.target.value)} style={inputStyle(!!errors[key])} />
      ) : (
        <input id={`i-${key}`} type={opts.type ?? "text"} autoComplete={opts.auto} maxLength={opts.max} value={text[key]} onChange={(e) => set(key)(e.target.value)} style={inputStyle(!!errors[key])} />
      )}
    </Field>
  );

  if (phase === "done") {
    return (
      <main lang={locale} style={shell}>
        <h1 style={h1}>{t("thanks")}</h1>
        <p style={lead}>{t("thanksBody")}</p>
        {reference && (
          <p style={{ ...lead, marginTop: 16 }}>
            {t("reference")}: <strong style={{ color: "var(--ar)" }}>{reference}</strong>
          </p>
        )}
        <p style={{ ...muted, marginTop: 16 }}>{t("resubmitNote")}</p>
      </main>
    );
  }

  const busy = phase !== "editing";
  return (
    <main lang={locale} style={shell}>
      <div role="group" aria-label="Language" style={{ display: "flex", gap: 8, marginBottom: 28 }}>
        {LOCALES.map((l) => (
          <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => setLocale(l)} style={chip(l === locale)}>
            {LOCALE_NAMES[l]}
          </button>
        ))}
      </div>

      <h1 style={h1}>{t("title")}</h1>
      <p style={lead}>{t("intro")} {STIPEND[locale]}.</p>
      <p style={{ ...muted, margin: "8px 0 32px" }}>{t("introNote")}</p>

      <form onSubmit={submit} noValidate>
        <Section title={t("sAbout")}>
          <Field id="kind" label={t("iAm")} group>
            <Chips ids={KINDS} selected={[kind]} label={(k) => t(k === "artist" ? "kindArtist" : k === "gallery" ? "kindGallery" : "kindCollective")} onToggle={(k) => setKind(k as Kind)} />
          </Field>
          {field("name", t("name"), { auto: "name", max: 120 })}
          {kind !== "artist" && field("contactName", t("contactName"), { max: 120 })}
          {field("email", t("email"), { type: "email", auto: "email", max: 254 })}
          {field("phone", t("phone"), { type: "tel", auto: "tel", max: 40 })}
          {field("neighborhood", t("neighborhood"), { max: 120 })}
          <Field id="languages" label={t("languages")} group>
            <Chips ids={LOCALES} selected={languages} label={(l) => LOCALE_NAMES[l as Locale]} onToggle={(l) => setLanguages(toggle(l))} />
          </Field>
        </Section>

        <Section title={t("sWork")}>
          <Field id="mediums" label={t("mediums")} group>
            <Chips ids={MEDIUM_IDS} selected={mediums} label={(m) => MEDIUM_LABELS[m]?.[locale] ?? m} onToggle={(m) => setMediums(toggle(m))} />
          </Field>
          {field("workTitle", t("workTitle"), { max: 160 })}
          {field("workDescription", t("workDescription"), { area: 4, max: 1500 })}
          {field("links", t("links"), { area: 3, hint: t("linksHint") })}
          <Field id="imagePaths" label={t("images")} hint={t("imagesHint")}>
            {files.length < MAX_IMAGES && (
              <input id="i-imagePaths" type="file" multiple accept={IMAGE_TYPES.join(",")} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} style={{ color: "var(--fg)", fontSize: 15 }} />
            )}
            {files.map((f, i) => (
              <div key={`${f.name}-${i}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", fontSize: 14 }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
                <button type="button" aria-label={`✕ ${f.name}`} onClick={() => setFiles((cur) => cur.filter((x) => x !== f))} style={{ ...bare, color: "var(--accent)" }}>✕</button>
              </div>
            ))}
          </Field>
          {field("bio", t("bio"), { area: 3, max: 1000 })}
        </Section>

        <Section title={t("sCauses")}>
          <Field id="affiliations" label={t("affiliations")} group error={errors["affiliations"] ? ERROR_TEXT[errors["affiliations"]][locale] : undefined}>
            {affiliations.map((a, i) => (
              <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input aria-label={t("affName")} placeholder={t("affName")} maxLength={120} value={a.name}
                  onChange={(e) => setAffiliations((cur) => cur.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  style={{ ...inputStyle(false), flex: 1, minWidth: 0 }} />
                <select aria-label={t("affiliations")} value={a.type}
                  onChange={(e) => setAffiliations((cur) => cur.map((x, j) => (j === i ? { ...x, type: e.target.value as AffiliationType } : x)))}
                  style={{ ...inputStyle(false), width: 132 }}>
                  {AFFILIATION_TYPES.map((type) => <option key={type} value={type}>{AFFILIATION_LABELS[type][locale]}</option>)}
                </select>
              </div>
            ))}
            {affiliations.length < 8 && (
              <button type="button" onClick={() => setAffiliations((cur) => [...cur, { name: "", type: "nonprofit" }])} style={{ ...bare, color: "var(--teal)" }}>
                {t("addAffiliation")}
              </button>
            )}
          </Field>
          <Field id="causes" label={t("causes")} group>
            <Chips ids={CAUSE_IDS} selected={causes} label={(c) => CAUSE_LABELS[c]?.[locale] ?? c} onToggle={(c) => setCauses(toggle(c))} />
          </Field>
          {field("causesOther", t("causesOther"), { max: 300 })}
          {field("nonprofitsInterest", t("nonprofits"), { area: 2, max: 600 })}
        </Section>

        <Section title={t("sPermissions")}>
          <Consent id="rightsConfirmed" checked={rights} onChange={setRights} error={errors["rightsConfirmed"] ? ERROR_TEXT.consent[locale] : undefined}>{t("rights")}</Consent>
          <Consent id="contactOk" checked={contactOk} onChange={setContactOk} error={errors["contactOk"] ? ERROR_TEXT.consent[locale] : undefined}>{t("contactOk")}</Consent>
          <Consent id="registryOptIn" checked={registry} onChange={setRegistry}>{t("registry")}</Consent>
        </Section>

        {/* Hidden from people, filled in by bots */}
        <div aria-hidden="true" style={{ position: "absolute", left: -9999, width: 1, height: 1, overflow: "hidden" }}>
          <input tabIndex={-1} autoComplete="off" name="companyWebsite" value={text.companyWebsite} onChange={(e) => set("companyWebsite")(e.target.value)} />
        </div>

        {message && <p role="alert" style={{ color: "var(--accent)", fontWeight: 600, marginBottom: 16 }}>{message}</p>}
        <button type="submit" disabled={busy} style={{ width: "100%", padding: 18, border: 0, borderRadius: 10, background: "var(--ar)", color: "#080c18", fontSize: 17, fontWeight: 800, opacity: busy ? 0.6 : 1, cursor: busy ? "wait" : "pointer" }}>
          {phase === "uploading" ? t("uploading") : phase === "sending" ? t("submitting") : t("submit")}
        </button>
      </form>
    </main>
  );
}

function toggle(id: string) {
  return (cur: string[]) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 40 }}>
      <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 20, paddingBottom: 10, borderBottom: "1px solid rgba(255,255,255,0.14)" }}>{title}</h2>
      {children}
    </section>
  );
}

function Field({ id, label, hint, error, group, children }: { id: string; label: string; hint?: string | undefined; error?: string | undefined; group?: boolean; children: ReactNode }) {
  return (
    <div id={`f-${id}`} role={group ? "group" : undefined} aria-label={group ? label : undefined} style={{ marginBottom: 22 }}>
      {group ? <p style={labelStyle}>{label}</p> : <label htmlFor={`i-${id}`} style={{ ...labelStyle, display: "block" }}>{label}</label>}
      {hint && <p style={{ ...muted, marginBottom: 8 }}>{hint}</p>}
      {children}
      {error && <p style={{ color: "var(--accent)", fontSize: 14, marginTop: 6 }}>{error}</p>}
    </div>
  );
}

function Chips({ ids, selected, label, onToggle }: { ids: readonly string[]; selected: string[]; label: (id: string) => string; onToggle: (id: string) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {ids.map((id) => (
        <button key={id} type="button" aria-pressed={selected.includes(id)} onClick={() => onToggle(id)} style={chip(selected.includes(id))}>
          {label(id)}
        </button>
      ))}
    </div>
  );
}

function Consent({ id, checked, onChange, error, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; error?: string | undefined; children: ReactNode }) {
  return (
    <div id={`f-${id}`} style={{ marginBottom: 16 }}>
      <label style={{ display: "flex", gap: 12, alignItems: "flex-start", fontSize: 15, lineHeight: 1.5, cursor: "pointer" }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 22, height: 22, flexShrink: 0, accentColor: "#a8f040" }} />
        <span>{children}</span>
      </label>
      {error && <p style={{ color: "var(--accent)", fontSize: 14, margin: "6px 0 0 34px" }}>{error}</p>}
    </div>
  );
}

const shell: CSSProperties = { maxWidth: 620, margin: "0 auto", padding: "32px 20px 80px" };
const h1: CSSProperties = { fontFamily: "'Arial Black', Impact, sans-serif", fontSize: "clamp(34px, 9vw, 54px)", lineHeight: 1.02, letterSpacing: "-0.02em", marginBottom: 18 };
const lead: CSSProperties = { fontSize: 18, lineHeight: 1.6, color: "rgba(237,232,223,0.88)" };
const muted: CSSProperties = { fontSize: 14, lineHeight: 1.5, color: "rgba(237,232,223,0.62)" };
const labelStyle: CSSProperties = { fontSize: 15, fontWeight: 600, marginBottom: 8 };
const bare: CSSProperties = { background: "none", border: 0, padding: "8px 4px", fontSize: 15, fontWeight: 600, cursor: "pointer" };
const chip = (on: boolean): CSSProperties => ({
  padding: "10px 14px", minHeight: 44, borderRadius: 22, fontSize: 15, fontWeight: 600, cursor: "pointer",
  border: `1px solid ${on ? "var(--ar)" : "rgba(255,255,255,0.26)"}`,
  background: on ? "var(--ar)" : "transparent", color: on ? "#080c18" : "var(--fg)",
});
// 16px text stops iPhones from zooming in when a field is focused.
const inputStyle = (bad: boolean): CSSProperties => ({
  width: "100%", padding: "12px 14px", fontSize: 16, borderRadius: 8, fontFamily: "inherit",
  border: `1px solid ${bad ? "var(--accent)" : "rgba(255,255,255,0.24)"}`, background: "rgba(255,255,255,0.06)", color: "var(--fg)",
});
