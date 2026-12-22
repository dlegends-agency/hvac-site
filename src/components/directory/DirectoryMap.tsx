import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet.markercluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { isFeaturedPoint, type MapPoint, type PinnedPoint } from "@/lib/directory-map";

/** Texas, so the map opens on the whole state. */
const TEXAS: L.LatLngBoundsLiteral = [[25.6, -106.8], [36.6, -93.4]];

const pin = (color: string) =>
  L.divIcon({
    className: "",
    html: `<svg viewBox="0 0 28 38" width="28" height="38" aria-hidden="true"><path d="M14 1C7 1 1.5 6.4 1.5 13.2 1.5 22.6 14 37 14 37s12.5-14.4 12.5-23.8C26.5 6.4 21 1 14 1z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="4.6" fill="#fff"/></svg>`,
    iconSize: [28, 38],
    iconAnchor: [14, 37],
    popupAnchor: [0, -32],
  });
const BLUE = pin("#2563eb");
const GOLD = pin("#f59e0b");

function popupFor(p: MapPoint, open: (slug: string) => void): HTMLElement {
  const box = document.createElement("div");
  const name = document.createElement("a");
  name.href = `/directory/${p.slug}`;
  name.textContent = p.business_name;
  name.style.cssText = "display:block;font-weight:700;font-size:15px;color:#0f2a4a";
  name.addEventListener("click", (e) => {
    e.preventDefault();
    open(p.slug);
  });
  box.append(name);
  const line = (text: string) => {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText = "margin-top:2px;font-size:13px;color:#475569";
    box.append(el);
  };
  line([p.address, p.city, p.state].filter(Boolean).join(", "));
  if (isFeaturedPoint(p)) line("Featured listing (paid placement)");
  if (p.phone) {
    const tel = document.createElement("a");
    tel.href = `tel:${p.phone.replace(/[^\d+]/g, "")}`;
    tel.textContent = p.phone;
    tel.style.cssText = "display:inline-block;margin-top:4px;font-size:13px;font-weight:600;color:#2563eb";
    box.append(tel);
  }
  return box;
}

/**
 * A map with a pin for each business, grouped into numbered circles when they are close together. Positions are the centre of each
 * business's ZIP code, so a pin shows the area, not the street address. Tiles are from OpenStreetMap.
 * `focus` zooms to the pins shown (after a search); without it the map shows the whole state.
 */
export default function DirectoryMap({ points, focus, onOpen, className = "" }: { points: PinnedPoint[]; focus: boolean; onOpen: (slug: string) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const group = useRef<L.MarkerClusterGroup | null>(null);
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const m = L.map(el, { scrollWheelZoom: false, zoomControl: false, attributionControl: true });
    L.control.zoom({ position: "topright" }).addTo(m);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(m);
    m.fitBounds(TEXAS);
    const g = L.markerClusterGroup({ chunkedLoading: true, showCoverageOnHover: false, maxClusterRadius: 64 });
    // 64px (was 48): a pin is 28x38px and a cluster bubble 40px, so anything closer than this is grouped. Pins that partly cover each
    // other fail WCAG 2.2 target size (24px, axe "target-size"); at 48px a pin could still sit half under its neighbour.
    m.addLayer(g);
    // Mouse-wheel zoom only after the visitor clicks the map, so scrolling the page doesn't get trapped by it.
    m.once("focus", () => m.scrollWheelZoom.enable());
    map.current = m;
    group.current = g;
    return () => {
      m.remove();
      map.current = null;
      group.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = group.current;
    if (!m || !g) return;
    g.clearLayers();
    g.addLayers(points.map((p) => L.marker([p.lat, p.lng], { icon: isFeaturedPoint(p) ? GOLD : BLUE, title: p.business_name, alt: p.business_name, riseOnHover: true }).bindPopup(() => popupFor(p, (slug) => open.current(slug)))));
    if (focus && points.length > 0) m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 12 });
    else if (!focus) m.fitBounds(TEXAS);
  }, [points, focus]);

  return <div ref={box} role="region" aria-label="Map of HVAC contractors" className={`isolate z-0 ${className}`} />;
}
