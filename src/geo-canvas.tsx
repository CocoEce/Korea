import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { GAME } from "./game-config";

export type GeoPoint = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  color?: string;
};

export function GeoCanvas({
  points,
  selectedId,
  onSelect,
  onPick,
  recenterSignal,
}: {
  points: GeoPoint[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
  recenterSignal?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPick);
  const select = useRef(onSelect);
  pick.current = onPick;
  select.current = onSelect;
  const [failed, F] = useState(!navigator.onLine);

  const fit = (m: L.Map, pts: GeoPoint[]) => {
    if (pts.length === 1) {
      m.setView([pts[0].lat, pts[0].lng], 14);
    } else if (pts.length > 1) {
      m.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), {
        maxZoom: 15,
        padding: [28, 28],
      });
    } else {
      m.setView([36.5, 127.8], 7);
    }
  };

  useEffect(() => {
    const m = L.map(host.current!, { zoomControl: true }).setView(
      [36.5, 127.8],
      7,
    );
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    L.tileLayer(GAME.map.tiles, {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    })
      .on("tileerror", () => F(true))
      .addTo(m);
    m.on("click", (e) => pick.current?.(e.latlng.lat, e.latlng.lng));
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(host.current!);
    return () => {
      obs.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  const pointsKey = JSON.stringify(
    points.map((p) => [p.id, p.lat, p.lng, p.color ?? ""]),
  );

  useEffect(() => {
    const group = layer.current;
    const m = map.current;
    if (!group || !m) return;
    group.clearLayers();
    for (const p of points) {
      const label = document.createElement("span");
      label.textContent = p.name;
      const active = p.id === selectedId;
      const stroke = p.color ?? "#134a48";
      L.circleMarker([p.lat, p.lng], {
        radius: active ? 11 : 9,
        weight: active ? 3 : 2,
        color: active ? "#ffffff" : stroke,
        fillColor: active ? stroke : p.color ? p.color : "#f2be69",
        fillOpacity: 1,
      })
        .bindTooltip(label)
        .on("click", () => select.current(p.id))
        .addTo(group);
    }
  }, [pointsKey, selectedId]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    fit(m, points);
  }, [pointsKey, recenterSignal]);

  return (
    <>
      <div
        ref={host}
        className="geo-map"
        aria-label="Carte interactive des lieux"
      />
      {onPick && (
        <p>
          Touche la carte pour placer le repère manuellement, puis enregistre.
        </p>
      )}
      {failed && (
        <p role="status">
          Fond cartographique indisponible. Les lieux et leurs liens Google Maps
          restent accessibles ci-dessous.
        </p>
      )}
    </>
  );
}
