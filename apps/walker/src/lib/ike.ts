import { haversineMeters } from "@artwalk/geo-anchor";

export interface IkeSite {
  id: string;
  group: string;
  lon: number;
  lat: number;
  panels: string[];
}

export interface ArtCandidate {
  id: string;
  name: string;
  lon: number;
  lat: number;
  notes?: string | undefined;
}

export interface Nearest {
  site: IkeSite;
  distanceM: number;
}

interface RawFeature {
  geometry: { coordinates: [number, number] };
  properties: { id: string; group: string; panels: string[] };
}

export async function loadIkeSites(): Promise<IkeSite[]> {
  const res = await fetch("/data/ike-sites.geojson");
  if (!res.ok) throw new Error(`Could not load Ike sites (${res.status})`);
  const json = (await res.json()) as { features: RawFeature[] };
  return json.features.map((f) => ({
    id: f.properties.id,
    group: f.properties.group,
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
    panels: f.properties.panels,
  }));
}

export function distanceM(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  return haversineMeters(
    { latitude: a.lat, longitude: a.lon },
    { latitude: b.lat, longitude: b.lon }
  );
}

export function nearestSite(point: { lon: number; lat: number }, sites: IkeSite[]): Nearest | null {
  let best: Nearest | null = null;
  for (const site of sites) {
    const d = distanceM(point, site);
    if (best === null || d < best.distanceM) best = { site, distanceM: d };
  }
  return best;
}

const EARTH_RADIUS_M = 6_371_008.8;

/** Closed ring approximating a circle of `radiusM` meters around a point. */
export function circleRing(lon: number, lat: number, radiusM: number, steps = 48): [number, number][] {
  const d = radiusM / EARTH_RADIUS_M;
  const phi = (lat * Math.PI) / 180;
  const lambda = (lon * Math.PI) / 180;
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (2 * Math.PI * i) / steps;
    const phi2 = Math.asin(Math.sin(phi) * Math.cos(d) + Math.cos(phi) * Math.sin(d) * Math.cos(theta));
    const lambda2 =
      lambda +
      Math.atan2(Math.sin(theta) * Math.sin(d) * Math.cos(phi), Math.cos(d) - Math.sin(phi) * Math.sin(phi2));
    ring.push([(lambda2 * 180) / Math.PI, (phi2 * 180) / Math.PI]);
  }
  return ring;
}

export function groupsOf(sites: IkeSite[]): { group: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of sites) counts.set(s.group, (counts.get(s.group) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([group, count]) => ({ group, count }));
}
