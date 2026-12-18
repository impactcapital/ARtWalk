"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { GeoJSONSource, Map as MLMap, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  circleRing,
  groupsOf,
  loadIkeSites,
  nearestSite,
  type ArtCandidate,
  type IkeSite,
} from "@/lib/ike";

type MapLibre = typeof import("maplibre-gl");

const STORAGE_KEY = "artwalk.ikePlanner.v1";
const DEFAULT_RADIUS_M = 50;
const MIAMI_CENTER: [number, number] = [-80.1918, 25.7617];

const TEAL = "#1aadad";
const GREEN = "#a8f040";
const RED = "#ff4557";

interface Saved {
  radius?: number;
  overrides?: Record<string, number>;
  candidates?: ArtCandidate[];
}

function readSaved(): Saved {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Saved) : {};
  } catch {
    return {};
  }
}

function writeSaved(saved: Saved) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // storage unavailable (private window): planner still works, just not persisted
  }
}

function emptyFC(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

export default function Planner() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const mlRef = useRef<MapLibre | null>(null);
  const placingRef = useRef(false);

  const [sites, setSites] = useState<IkeSite[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [group, setGroup] = useState("all");
  const [showCoverage, setShowCoverage] = useState(true);
  const [radius, setRadius] = useState(DEFAULT_RADIUS_M);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ArtCandidate[]>([]);
  const [placing, setPlacing] = useState(false);
  const [tab, setTab] = useState<"sites" | "art">("sites");
  const [search, setSearch] = useState("");

  useEffect(() => {
    placingRef.current = placing;
  }, [placing]);

  // Restore saved plan, load sites
  useEffect(() => {
    const saved = readSaved();
    if (typeof saved.radius === "number") setRadius(saved.radius);
    if (saved.overrides) setOverrides(saved.overrides);
    if (saved.candidates) setCandidates(saved.candidates);
    setHydrated(true);
    loadIkeSites().then(setSites).catch((e: unknown) => {
      setLoadError(e instanceof Error ? e.message : "Could not load Ike sites");
    });
  }, []);

  useEffect(() => {
    if (hydrated) writeSaved({ radius, overrides, candidates });
  }, [hydrated, radius, overrides, candidates]);

  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const groups = useMemo(() => groupsOf(sites), [sites]);
  const visibleSites = useMemo(
    () => (group === "all" ? sites : sites.filter((s) => s.group === group)),
    [sites, group]
  );
  const radiusOf = useCallback((id: string) => overrides[id] ?? radius, [overrides, radius]);

  const artInfo = useMemo(
    () =>
      candidates.map((c) => {
        const near = nearestSite(c, sites);
        const covered = near !== null && near.distanceM <= radiusOf(near.site.id);
        return { candidate: c, near, covered };
      }),
    [candidates, sites, radiusOf]
  );

  // Create the map once the sites are loaded
  useEffect(() => {
    if (sites.length === 0 || !containerRef.current || mapRef.current) return;
    let cancelled = false;

    (async () => {
      const ml = (await import("maplibre-gl")).default as unknown as MapLibre;
      if (cancelled || !containerRef.current) return;
      mlRef.current = ml;

      const map = new ml.Map({
        container: containerRef.current,
        center: MIAMI_CENTER,
        zoom: 10,
        style: {
          version: 8,
          sources: {
            osm: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 19,
              attribution: "© OpenStreetMap contributors",
            },
          },
          layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.4 } }],
        },
      });
      mapRef.current = map;
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");

      map.on("load", () => {
        map.addSource("coverage", { type: "geojson", data: emptyFC() });
        map.addSource("ike", { type: "geojson", data: emptyFC() });
        map.addSource("art-links", { type: "geojson", data: emptyFC() });
        map.addSource("art", { type: "geojson", data: emptyFC() });

        map.addLayer({
          id: "coverage-fill",
          type: "fill",
          source: "coverage",
          paint: { "fill-color": TEAL, "fill-opacity": ["case", ["get", "selected"], 0.3, 0.12] },
        });
        map.addLayer({
          id: "coverage-line",
          type: "line",
          source: "coverage",
          paint: { "line-color": TEAL, "line-opacity": 0.55, "line-width": ["case", ["get", "selected"], 2, 1] },
        });
        map.addLayer({
          id: "art-links",
          type: "line",
          source: "art-links",
          paint: {
            "line-color": ["case", ["get", "covered"], GREEN, RED],
            "line-width": 2,
            "line-dasharray": [2, 2],
          },
        });
        map.addLayer({
          id: "ike",
          type: "circle",
          source: "ike",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3, 14, 6, 18, 9],
            "circle-color": ["case", ["get", "selected"], "#ffffff", TEAL],
            "circle-stroke-color": ["case", ["get", "selected"], GREEN, "#ffffff"],
            "circle-stroke-width": ["case", ["get", "selected"], 4, 1.5],
          },
        });
        map.addLayer({
          id: "art",
          type: "circle",
          source: "art",
          paint: {
            "circle-radius": 8,
            "circle-color": ["case", ["get", "covered"], GREEN, RED],
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 2,
          },
        });

        map.on("click", "ike", (e) => {
          if (placingRef.current) return;
          const id = e.features?.[0]?.properties?.["id"];
          if (typeof id === "string") {
            setSelectedId(id);
            setTab("sites");
          }
        });
        map.on("mouseenter", "ike", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "ike", () => {
          map.getCanvas().style.cursor = placingRef.current ? "crosshair" : "";
        });
        map.on("click", (e: MapMouseEvent) => {
          if (!placingRef.current) return;
          const { lng, lat } = e.lngLat;
          setCandidates((prev) => [
            ...prev,
            { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: `Art ${prev.length + 1}`, lon: lng, lat },
          ]);
          setPlacing(false);
          setTab("art");
        });

        setMapReady(true);
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [sites]);

  useEffect(
    () => () => {
      mapRef.current?.remove();
      mapRef.current = null;
    },
    []
  );

  // Keep the map data in step with state
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const ike: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: visibleSites.map((s) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        properties: { id: s.id, selected: s.id === selectedId },
      })),
    };
    (map.getSource("ike") as GeoJSONSource | undefined)?.setData(ike);

    const coverage: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: showCoverage
        ? visibleSites.map((s) => ({
            type: "Feature",
            geometry: { type: "Polygon", coordinates: [circleRing(s.lon, s.lat, radiusOf(s.id))] },
            properties: { id: s.id, selected: s.id === selectedId },
          }))
        : [],
    };
    (map.getSource("coverage") as GeoJSONSource | undefined)?.setData(coverage);

    const art: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: artInfo.map(({ candidate, covered }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [candidate.lon, candidate.lat] },
        properties: { id: candidate.id, covered },
      })),
    };
    (map.getSource("art") as GeoJSONSource | undefined)?.setData(art);

    const links: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: artInfo.flatMap(({ candidate, near, covered }) =>
        near
          ? [
              {
                type: "Feature" as const,
                geometry: {
                  type: "LineString" as const,
                  coordinates: [
                    [candidate.lon, candidate.lat],
                    [near.site.lon, near.site.lat],
                  ],
                },
                properties: { covered },
              },
            ]
          : []
      ),
    };
    (map.getSource("art-links") as GeoJSONSource | undefined)?.setData(links);
  }, [mapReady, visibleSites, showCoverage, radiusOf, selectedId, artInfo]);

  // Fit the view when the group changes
  useEffect(() => {
    const map = mapRef.current;
    const ml = mlRef.current;
    if (!map || !ml || !mapReady || visibleSites.length === 0) return;
    const bounds = new ml.LngLatBounds();
    for (const s of visibleSites) bounds.extend([s.lon, s.lat]);
    map.fitBounds(bounds, { padding: { top: 190, bottom: 280, left: 40, right: 40 }, maxZoom: 16, duration: 600 });
  }, [mapReady, visibleSites]);

  useEffect(() => {
    const canvas = mapRef.current?.getCanvas();
    if (canvas) canvas.style.cursor = placing ? "crosshair" : "";
  }, [placing, mapReady]);

  const selectSite = useCallback(
    (id: string) => {
      setSelectedId(id);
      setTab("sites");
      const s = siteById.get(id);
      const map = mapRef.current;
      if (s && map) map.flyTo({ center: [s.lon, s.lat], zoom: Math.max(map.getZoom(), 16), duration: 600 });
    },
    [siteById]
  );

  const exportArt = () => {
    const fc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: artInfo.map(({ candidate, near, covered }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [candidate.lon, candidate.lat] },
        properties: {
          name: candidate.name,
          nearest_ike_site: near?.site.id ?? null,
          distance_to_ike_m: near ? Math.round(near.distanceM) : null,
          assumed_wifi_range_m: near ? radiusOf(near.site.id) : null,
          within_assumed_coverage: covered,
        },
      })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(fc, null, 2)], { type: "application/geo+json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "artwalk-art-candidates.geojson";
    a.click();
    URL.revokeObjectURL(url);
  };

  const selected = selectedId ? siteById.get(selectedId) ?? null : null;
  const selectedRadius = selected ? radiusOf(selected.id) : radius;
  const artNearSelected = selected
    ? artInfo.filter((a) => a.near?.site.id === selected.id).length
    : 0;
  const q = search.trim().toLowerCase();
  const listed = visibleSites.filter((s) => q === "" || s.id.toLowerCase().includes(q));
  const coveredCount = artInfo.filter((a) => a.covered).length;

  return (
    <main style={{ position: "relative", height: "100svh", overflow: "hidden" }}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }} />

      {/* Controls */}
      <div style={panelStyle({ top: 0 })}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
          <span style={{ fontFamily: "'Arial Black', sans-serif", fontWeight: 900, fontSize: 16 }}>
            <span style={{ color: "var(--accent)" }}>ARt</span>Walk · Ike Planner
          </span>
          <Link href="/" style={{ fontSize: 12, color: "rgba(237,232,223,0.5)", textDecoration: "none" }}>
            ← Home
          </Link>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <label style={labelStyle}>
            Group
            <select value={group} onChange={(e) => setGroup(e.target.value)} style={inputStyle}>
              <option value="all">All ({sites.length})</option>
              {groups.map((g) => (
                <option key={g.group} value={g.group}>
                  {g.group} ({g.count})
                </option>
              ))}
            </select>
          </label>
          <label style={{ ...labelStyle, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={showCoverage} onChange={(e) => setShowCoverage(e.target.checked)} />
            Show coverage
          </label>
          <button
            type="button"
            onClick={() => setPlacing((p) => !p)}
            style={{
              ...buttonStyle,
              background: placing ? "var(--ar)" : "transparent",
              color: placing ? "#080c18" : "var(--ar)",
              marginLeft: "auto",
            }}
          >
            {placing ? "Tap map to drop art…" : "+ Place art"}
          </button>
        </div>

        <label style={{ ...labelStyle, marginBottom: 6 }}>
          Assumed WiFi range for all sites: <strong style={{ color: TEAL }}>{radius} m</strong>
          <input
            type="range"
            min={10}
            max={150}
            step={5}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
          />
        </label>
        <p style={{ fontSize: 11, lineHeight: 1.4, color: "rgba(237,232,223,0.45)" }}>
          Circles show an assumed range, not measured signal. Buildings, trees and traffic reduce real range, so
          field-test before locking placements.
        </p>
        {loadError && <p style={{ color: RED, fontSize: 12, marginTop: 6 }}>{loadError}</p>}
      </div>

      {/* Bottom sheet */}
      <div style={{ ...panelStyle({ bottom: 0 }), maxHeight: "46svh", overflowY: "auto" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <TabButton active={tab === "sites"} onClick={() => setTab("sites")}>
            Sites ({visibleSites.length})
          </TabButton>
          <TabButton active={tab === "art"} onClick={() => setTab("art")}>
            Art ({candidates.length})
          </TabButton>
        </div>

        {tab === "sites" && (
          <>
            {selected && (
              <div style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <strong style={{ fontSize: 15 }}>{selected.id}</strong>
                  <button type="button" onClick={() => setSelectedId(null)} style={linkButtonStyle}>
                    Close
                  </button>
                </div>
                <p style={mutedStyle}>
                  Group {selected.group} · {selected.lat.toFixed(5)}, {selected.lon.toFixed(5)}
                </p>
                <p style={mutedStyle}>Panels: {selected.panels.join(", ")}</p>
                <label style={{ ...labelStyle, marginTop: 8 }}>
                  Range for this site:{" "}
                  <strong style={{ color: TEAL }}>
                    {selectedRadius} m{overrides[selected.id] === undefined ? " (global)" : ""}
                  </strong>
                  <input
                    type="range"
                    min={10}
                    max={150}
                    step={5}
                    value={selectedRadius}
                    onChange={(e) => setOverrides((o) => ({ ...o, [selected.id]: Number(e.target.value) }))}
                  />
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center" }}>
                  <button
                    type="button"
                    style={buttonStyle}
                    onClick={() => {
                      setPlacing(true);
                      const map = mapRef.current;
                      if (map) map.flyTo({ center: [selected.lon, selected.lat], zoom: 18, duration: 500 });
                    }}
                  >
                    + Place art near here
                  </button>
                  {overrides[selected.id] !== undefined && (
                    <button
                      type="button"
                      style={linkButtonStyle}
                      onClick={() =>
                        setOverrides((o) => {
                          const { [selected.id]: _removed, ...rest } = o;
                          return rest;
                        })
                      }
                    >
                      Reset range
                    </button>
                  )}
                  <span style={{ ...mutedStyle, marginLeft: "auto" }}>
                    {artNearSelected} art candidate{artNearSelected === 1 ? "" : "s"} nearest
                  </span>
                </div>
              </div>
            )}

            <input
              type="search"
              placeholder="Find a site, e.g. 602A"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ ...inputStyle, width: "100%", marginBottom: 8 }}
            />
            {listed.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => selectSite(s.id)}
                style={{
                  ...rowStyle,
                  background: s.id === selectedId ? "rgba(26,173,173,0.18)" : "transparent",
                }}
              >
                <span>{s.id}</span>
                <span style={mutedStyle}>
                  {radiusOf(s.id)} m{overrides[s.id] !== undefined ? " *" : ""}
                </span>
              </button>
            ))}
            {listed.length === 0 && <p style={mutedStyle}>No sites match.</p>}
          </>
        )}

        {tab === "art" && (
          <>
            {candidates.length === 0 && (
              <p style={mutedStyle}>
                No art candidates yet. Choose “+ Place art”, then tap the map. Green means the spot is inside the
                nearest Ike site’s assumed range; red means outside.
              </p>
            )}
            {artInfo.map(({ candidate, near, covered }) => (
              <div key={candidate.id} style={cardStyle}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span
                    aria-hidden
                    style={{ width: 10, height: 10, borderRadius: 5, background: covered ? GREEN : RED, flexShrink: 0 }}
                  />
                  <input
                    value={candidate.name}
                    onChange={(e) =>
                      setCandidates((list) =>
                        list.map((c) => (c.id === candidate.id ? { ...c, name: e.target.value } : c))
                      )
                    }
                    style={{ ...inputStyle, flex: 1 }}
                    aria-label="Art candidate name"
                  />
                  <button
                    type="button"
                    style={linkButtonStyle}
                    onClick={() => setCandidates((list) => list.filter((c) => c.id !== candidate.id))}
                  >
                    Delete
                  </button>
                </div>
                {near && (
                  <p style={{ ...mutedStyle, marginTop: 6 }}>
                    {covered ? "Inside" : "Outside"} assumed range of{" "}
                    <button type="button" style={linkButtonStyle} onClick={() => selectSite(near.site.id)}>
                      {near.site.id}
                    </button>
                    : {Math.round(near.distanceM)} m away (range {radiusOf(near.site.id)} m)
                  </p>
                )}
              </div>
            ))}
            {candidates.length > 0 && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
                <button type="button" style={buttonStyle} onClick={exportArt}>
                  Export GeoJSON
                </button>
                <button
                  type="button"
                  style={linkButtonStyle}
                  onClick={() => {
                    if (window.confirm("Remove all art candidates?")) setCandidates([]);
                  }}
                >
                  Clear all
                </button>
                <span style={{ ...mutedStyle, marginLeft: "auto" }}>
                  {coveredCount} of {candidates.length} in range
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...buttonStyle,
        background: active ? TEAL : "transparent",
        color: active ? "#080c18" : "var(--fg)",
        borderColor: active ? TEAL : "rgba(255,255,255,0.2)",
      }}
    >
      {children}
    </button>
  );
}

function panelStyle(pos: { top?: number; bottom?: number }): React.CSSProperties {
  return {
    position: "absolute",
    left: 0,
    right: 0,
    ...pos,
    padding: "12px 16px",
    background: "rgba(8,12,24,0.94)",
    borderTop: pos.bottom !== undefined ? "1px solid rgba(255,255,255,0.1)" : undefined,
    borderBottom: pos.top !== undefined ? "1px solid rgba(255,255,255,0.1)" : undefined,
    zIndex: 5,
  } as React.CSSProperties;
}

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: 12,
  color: "rgba(237,232,223,0.75)",
};

const inputStyle: React.CSSProperties = {
  background: "rgba(255,255,255,0.07)",
  color: "var(--fg)",
  border: "1px solid rgba(255,255,255,0.18)",
  borderRadius: 6,
  padding: "7px 9px",
  fontSize: 14,
};

const buttonStyle: React.CSSProperties = {
  background: "transparent",
  color: "var(--fg)",
  border: "1px solid var(--ar)",
  borderRadius: 6,
  padding: "8px 12px",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
};

const linkButtonStyle: React.CSSProperties = {
  background: "none",
  border: "none",
  color: TEAL,
  fontSize: 12,
  cursor: "pointer",
  padding: 0,
  textDecoration: "underline",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  width: "100%",
  border: "none",
  borderBottom: "1px solid rgba(255,255,255,0.07)",
  color: "var(--fg)",
  fontSize: 14,
  padding: "10px 6px",
  cursor: "pointer",
  textAlign: "left",
};

const cardStyle: React.CSSProperties = {
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 10,
  padding: 12,
  marginBottom: 10,
};

const mutedStyle: React.CSSProperties = {
  fontSize: 12,
  color: "rgba(237,232,223,0.5)",
};
