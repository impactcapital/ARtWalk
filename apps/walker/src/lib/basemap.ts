import type { StyleSpecification } from "maplibre-gl";

export const MIAMI_CENTER: [number, number] = [-80.1918, 25.7617];

// OpenStreetMap's public tile server: fine for light internal use, not for launch traffic.
// Swap for a proper tile provider before public launch.
export const BASEMAP_STYLE: StyleSpecification = {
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
};

export function emptyFC(): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}
