# MiamiVerse and ARtWalk: Architecture and Onboarding

Status: DRAFT 0.1, December 2026. Owner: CTO. Convener: Silvio Pupo-Casco (Logos Capital / ClimaGo).
Audience: the technical artist, the CTO, and anyone building content or code for MiamiVerse.

Read this first. Where something is **built**, it exists in the repo today. Where it is **planned** or **proposed**, it does not exist yet and the CTO decides.

---

## 1. What we are building

**MiamiVerse** is an open, location-based layer of digital content over Miami: art, history, ecology, civic information, wayfinding. **FloridaVerse** is the same model extended state-wide. Any organization can publish content at real places, and any compliant app can discover it. We adopt open standards rather than inventing our own, so that our content works in other people's apps and theirs works in ours.

**ARtWalk Miami** is the first product on MiamiVerse: a web-based augmented reality art walk (Wynwood, the Design District, Little Havana). Visitors open a link on their phone, walk to an artwork, and see AR content anchored to the place. No app download.

**EcoGo** is the citizen-science program inside ARtWalk. Walkers complete short missions (street trees, wildlife, flooding, heat, sidewalks, public art condition, air quality). Observations are validated by three independent walkers and published as open data. Participation is credited on SciStarter.

The convening role matters: we publish the interoperability standard (section 6) and our own app is the reference implementation, so other Miami organizations can align with us.

## 2. System at a glance

```
 Visitor phone (browser)                 Staff                    Partners / other apps
 ┌──────────────────────┐          ┌─────────────┐            ┌────────────────────────┐
 │ Walker PWA (Next.js) │          │ Admin /     │            │ Cesium, ArcGIS, QGIS,  │
 │  /walk  /ar/[id]     │          │ SQL editor  │            │ Unreal, other AR apps  │
 │  /missions /science  │          └──────┬──────┘            └───────────┬────────────┘
 └──────┬───────────────┘                 │                               │
        │ GPS + camera                    │ staff login                   │ reads open feeds
        ▼                                 ▼                               ▼
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ Supabase: Postgres + PostGIS, Row-Level Security, Storage, Edge Functions    │
 │  content model · visits/observations · validation · exports                  │
 └──────┬───────────────────────────────┬───────────────────────────┬───────────┘
        │                               │                           │
        ▼                               ▼                           ▼
  Public feeds                    SciStarter / iNaturalist     OpenVPS (planned)
  /api/scr (OSCP records)         participation + sightings    visual positioning
  GeoJSON, 3D Tiles (planned)
```

Hosting: the web app runs on Vercel (team **LOGOS**, project `artwalkmiami`, domain `artwalk.miami`). Data and server logic run on Supabase.

## 3. Repository layout

Repo: `impactcapital/ARtWalk` (private). pnpm 9 workspaces with Turborepo.

| Path | What it is | State |
|---|---|---|
| `apps/walker` | The visitor-facing PWA. Next.js 14 App Router. | Built; first production deploy pending |
| `packages/ar-renderer` | `ARRenderer` interface that hides the AR engine. `EightWallRenderer` is the first backend; the type also names `arjs` and `webxr`. | 8th Wall backend built; others not |
| `packages/geo-anchor` | `GeoAnchorEngine`: GPS smoothing (moving average, weighted by accuracy), haversine distance, bearing, activation radius. | Built |
| `packages/gamification` | `processVisit()`: points, achievements, collectibles. Server-authoritative. | Built |
| `packages/missions` | Mission templates, XP and levels. | Built |
| `packages/citizen-science` | SciStarter and iNaturalist clients, observation types. | Built, untested against live APIs |
| `packages/data-refinery` | Confidence scoring and dataset export. | Built |
| `packages/spatial-content` | Converts artworks and missions to OSCP Spatial Content Records. | Built |
| `supabase/migrations` | v1 schema (artworks, mission pins, observations). | Built; see section 5 |
| `supabase/functions` | Edge Functions: `nearby-anchors`, `record-visit`, `nearby-missions`, `submit-observation`, `validate-observation`, `export-dataset`, `leaderboard`. | Built; not yet deployed |
| `supabase/schema_v2_interop_addon.sql` | Interoperability add-on for the v2 model. | Written; not yet run |
| `data/ike/` | Source KML of Ike site locations, and `scripts/build-ike-sites.mjs`, which converts it to `apps/walker/public/data/ike-sites.geojson`. | Built |
| `docs/` | This document and the interoperability standard. | Draft |

Packages are consumed from TypeScript source. The walker's `next.config.js` lists them in `transpilePackages` and aliases `.js` imports to `.ts`. There is no separate package build step for the app.

### Walker routes

| Route | Purpose |
|---|---|
| `/` | Splash and entry |
| `/walk` | List of nearby artworks, using live GPS. **There is no map on this page yet.** |
| `/plan` | Staff planner: map of Ike sites with assumed WiFi coverage and art-placement candidates (section 13) |
| `/ar/[anchorId]` | AR viewer for one artwork; records the visit on success |
| `/missions` | Nearby citizen-science missions |
| `/leaderboard` | City, district and team leaderboards |
| `/science` | EcoGo explainer page |
| `/api/scr` | Public feed of OSCP Spatial Content Records |

## 4. How a visit works (the core loop)

1. The browser watches GPS. `GeoAnchorEngine` smooths it and matches it against nearby anchors fetched from Supabase (`artworks_near`).
2. When a visitor is inside an anchor's activation radius, the app offers the AR experience.
3. `/ar/[anchorId]` starts the 8th Wall renderer, loads the artwork's glTF asset, and places it in front of the camera.
4. The app calls the `record-visit` Edge Function. The **server** decides points and achievements; the client only displays the result.
5. Missions follow the same pattern: `nearby-missions` returns pins near the walker; completion goes through `submit-observation`; `validate-observation` counts independent confirmations.

Important limits to design around:

- GPS alone is typically accurate to several meters outdoors and worse between tall buildings. Today, placement is "in front of the camera when you are within the radius", not true world-locked placement. True anchoring needs visual positioning (OpenVPS, section 6) or image targets.
- AR needs camera permission and HTTPS. The app sets `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers for this. Anything embedded cross-origin must be compatible with those headers.
- Test on real phones, outdoors. Desktop browsers cannot exercise the real flow.

## 5. Data model

There are two schemas. **This is the most important open decision for the CTO.**

- **v1** (`supabase/migrations/001`, `002`): flat tables: `artworks`, `mission_pins`, `observations`, and so on. **The walker app and Edge Functions are written against v1.**
- **v2** (shared MiamiVerse/FloridaVerse model): `verses` → `layers` (art, history, ecology, civic, ...) → `locations` and `pieces`, plus `events`, translations (en/es/ht), `assets`, `external_refs`, and anonymous `launch_counts`. v2 is intended to replace v1. The v2 base SQL has not been committed to this repo yet; the interoperability add-on is (`supabase/schema_v2_interop_addon.sql`).

The v2 add-on adds:

- `scenes`: captured reality (Gaussian splats, meshes, point clouds, photogrammetry) with a GeoPose origin, 3D Tiles or single-file delivery, and splat metadata.
- `vps_maps`: OpenVPS maps with their geo-alignment.
- Full GeoPose (height and orientation) on pieces.
- `oscp_scr()`: exports published pieces and scenes as Open AR Cloud records.

**Decision needed from the CTO:** migrate the app and Edge Functions from v1 to v2 (recommended, since v2 is the shared model), or run v1 for the launch and migrate later. Until decided, content should be authored in a way that maps cleanly to v2: one piece per artwork, each with a layer, a location, translations, a cover image, alt text, and a glTF model.

Security rules that apply to every table: row-level security is on; visitors read only published content; staff accounts manage content; public sign-up should be switched off in Supabase; visitor data must never be stored in launch counts or content tables.

## 6. Standards we follow

Full detail: `docs/miamiverse-interop-standard.md`.

| Need | Standard |
|---|---|
| Where something is | OGC GeoPose (WGS84 position with ellipsoidal height, plus orientation quaternion) |
| Describing and discovering content | Open AR Cloud (OSCP) Spatial Content Records; discovery by H3 hexagon so exact visitor location is not disclosed |
| Precise positioning from a camera image | OpenVPS and the Open AR Cloud GeoPose protocol |
| 3D assets | glTF 2.0 / GLB |
| Gaussian splats | glTF `KHR_gaussian_splatting` and `KHR_gaussian_splatting_compression_spz`, delivered as glTF files or 3D Tiles for CesiumJS and Cesium for Unreal |
| Maps and GIS | GeoJSON (`geojson_pieces()` in v2) for ArcGIS, QGIS and similar |

Status of the splat standard: Khronos released it as a release candidate in February 2026, and Cesium shipped support in CesiumJS 1.139 and Cesium for Unreal 2.23. Sources disagree on whether it is formally ratified, so we store the extension settings as pass-through JSON and avoid hard-coding details. Whether CesiumJS decodes SPZ-compressed splats has not been confirmed: verify before relying on it.

## 7. Roles and ownership

| Role | Owns |
|---|---|
| **CTO** | Architecture decisions, schema (v1/v2), security, deployment, standards alignment, code review and merges |
| **Technical artist** | Content pipeline: capture, cleanup, optimization, glTF/splat production, piece authoring, asset quality on real devices |
| **Founder (Silvio)** | Priorities, partnerships, funders, standards convening |

The technical artist works through the CTO: proposals that change the data model, asset formats, or public interfaces go to the CTO first. Content in the database is authored by staff; it does not go straight to production without review.

## 8. Asset pipeline: what the technical artist produces

Per **piece** (one AR artwork or content item):

- A GLB model (glTF 2.0 binary), Y-up, meters, origin at the base of the object
- A cover image and alt text
- Title and a description of 100 words or fewer, in English, Spanish and Haitian Creole (Spanish and Creole may follow English, but the structure supports all three)
- Location (coordinates, jurisdiction, lighting, phone signal, permit and accessibility notes)
- Artist credit, rights statement and license
- Optional: audio and transcript

Per **scene** (reality capture, optional at launch): capture method, capture date, credit, license, a GeoPose origin with surveyed height, and the delivery file (SPZ, GLB or 3D Tiles).

Proposed defaults, **to be confirmed by the CTO** after device testing: keep models small enough to load over a typical mobile connection in a few seconds, use compressed textures where supported, and test every model on at least one recent iPhone and one mid-range Android before publishing. We have not yet set numeric budgets; the first test pieces should establish them.

Rights: no piece is published without the artist's written consent and a recorded license.

## 9. Environments and deployment

| Item | Value |
|---|---|
| Source | GitHub `impactcapital/ARtWalk`, branch `main` |
| Hosting | Vercel team LOGOS, project `artwalkmiami`, root directory `apps/walker`, framework Next.js |
| Domain | `artwalk.miami` is attached to the Vercel project; its DNS (at GoDaddy) does not yet point to Vercel and currently serves something else |
| Backend | Supabase project for ARtWalk: **not yet created**. The two existing Supabase projects (`OpenMiami`, `OpenMiami-prod`) belong to OpenMiami and are paused; do not reuse them for this schema |
| Environment variables (Vercel) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_8THWALL_API_KEY` |
| Server secrets (Supabase Edge Function secrets, never in the repo) | SciStarter API key, iNaturalist credentials, service role key |

Never commit secrets. `.env` is git-ignored. The SciStarter key was pasted into chat earlier and **should be rotated** before launch.

## 10. Current status and next steps

Done:

- Monorepo, walker app, six domain packages, Supabase v1 schema and Edge Functions
- OAC export (`/api/scr`), interoperability standard draft, v2 interoperability add-on (SQL)
- Vercel project and domain attached; production build passes locally

Open, in rough priority order:

1. **CTO:** decide v1 vs v2 and own the migration plan.
2. Create the Supabase project; apply the schema; set Vercel environment variables; deploy.
3. Point `artwalk.miami` DNS to Vercel (this replaces whatever the domain serves now: confirm first).
4. Get an 8th Wall account and API key; run the AR flow on real devices at one pilot location.
5. Technical artist: produce 2 to 3 pilot pieces end to end to set asset budgets and validate the pipeline.
6. Register the project on SciStarter (field answers are drafted) and rotate the API key.
7. Decide whether to pilot OpenVPS scanning in Wynwood (needs a GPU server; see the standard).
8. Add automated tests and CI (none exist yet), and generate real Supabase types to replace the untyped client.

## 11. Working agreements

- All work goes through pull requests to `main`; the CTO reviews and merges.
- Run `pnpm install` then `pnpm turbo run build` before opening a pull request. The build is strict TypeScript.
- Changes to the database schema are SQL files committed to the repo, never applied by hand only.
- Public interfaces (`/api/scr`, GeoJSON, the standard) change only with a version note in the standard's change log.
- Keep this document current: when something marked planned is built, update its status.

## 12. Glossary

- **Anchor:** a real-world location where content appears.
- **GeoPose:** an OGC standard for a position plus orientation on Earth.
- **SCR:** Spatial Content Record, the Open AR Cloud JSON description of one piece of located content.
- **VPS:** visual positioning service; works out where a phone is from a camera image. **OpenVPS** is the open-source one.
- **Gaussian splat:** a captured 3D scene rendered as many soft, colored points; very photorealistic.
- **3D Tiles:** an OGC format for streaming large 3D datasets, used by Cesium.
- **PostGIS:** the geographic extension for Postgres.
- **RLS:** row-level security; the database enforces who can read or write each row.
- **PWA:** progressive web app; a website that behaves like an installed app.

## 13. Ike site planner (downtown edition)

Route `/plan` is a staff tool for planning art placement around the Ike sites.

- **Data:** 197 unique Ike locations from `data/ike/MIA-IKE-600_map_pins.kml`, in 21 groups (600 to 620). The KML lists every location twice (suffixes 1 and 2) at identical coordinates; the converter merges them into one site and keeps both panel names. We assume the two entries are two sides of one unit: confirm with the Ike data owner. The sites cover far more than downtown, so use the group filter; downtown groups have not been identified by name.
- **What it does:** click a site (map or list) to see its details; set an assumed WiFi range globally or per site; drop art candidates on the map and see which fall inside the nearest site's assumed range; export the candidates as GeoJSON. State is kept in the browser only (localStorage). It is not yet saved to Supabase and not shared between staff.
- **Limits:** the WiFi range is an assumed circle, not measured signal or a propagation model. Treat it as a planning aid and field-test. The default of 50 m is a placeholder, not a manufacturer figure.
- **Basemap:** currently OpenStreetMap's public tile server, which is fine for light internal use but not for public launch traffic. Production needs a proper tile provider.
- **Regenerating the data:** after replacing the KML, run `node scripts/build-ike-sites.mjs`.

Not built yet: a visitor-facing map on `/walk`, saved shared plans, real signal measurements, and linking candidates to `pieces` and `locations` in the database.
