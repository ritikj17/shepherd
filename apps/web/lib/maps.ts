import type { Map, TileLayer } from "leaflet";

export function addStreetTiles(leaflet: typeof import("leaflet"), map: Map, onAvailability: (available: boolean) => void): TileLayer {
  const key = process.env.NEXT_PUBLIC_CARTO_API_KEY;
  const osmCredit = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  return leaflet.tileLayer(key
    ? `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`
    : "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: key ? osmCredit + ' &copy; <a href="https://carto.com/attributions">CARTO</a>' : osmCredit,
    maxZoom: 19,
    referrerPolicy: "strict-origin-when-cross-origin",
  }).on("tileerror", () => onAvailability(false)).on("tileload", () => onAvailability(true)).addTo(map);
}
