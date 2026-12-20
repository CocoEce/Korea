import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { GAME } from "./game-config";
type Point = { id: string; name: string; lat: number; lng: number };
export function GeoCanvas({
  points,
  onSelect,
  onPick,
}: {
  points: Point[];
  onSelect: (id: string) => void;
  onPick?: (lat: number, lng: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    layer = useRef<L.LayerGroup | null>(null),
    pick = useRef(onPick),
    select = useRef(onSelect);
  pick.current = onPick;
  select.current = onSelect;
  const [failed, F] = useState(!navigator.onLine);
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
  useEffect(() => {
    const group = layer.current,
      m = map.current;
    if (!group || !m) return;
    group.clearLayers();
    for (const p of points) {
      const label = document.createElement("span");
      label.textContent = p.name;
      L.circleMarker([p.lat, p.lng], {
        radius: 9,
        color: "#134a48",
        fillColor: "#f2be69",
        fillOpacity: 1,
      })
        .bindTooltip(label)
        .on("click", () => select.current(p.id))
        .addTo(group);
    }
    if (points.length)
      m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
        maxZoom: 14,
        padding: [25, 25],
      });
  }, [JSON.stringify(points)]);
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
        <p>
          Fond cartographique indisponible. Les repères, coordonnées et fiches
          restent utilisables.
        </p>
      )}
    </>
  );
}
