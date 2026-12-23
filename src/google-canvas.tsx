import { useEffect, useRef, useState } from "react";
import { clusterPoints, type MapPoint } from "./maps-clusters";
import type { MapsConfiguration } from "./maps-client";
let loading: Promise<any> | undefined;
function load(c: MapsConfiguration) {
  if (!c.enabled || !c.browserKey)
    throw Error("Fond Google en attente d’activation");
  const w = window as any;
  if (w.google?.maps) return Promise.resolve(w.google.maps);
  return (loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script"),
      timer = setTimeout(
        () => reject(Error("Fond Google indisponible")),
        15000,
      );
    w.__gnoufMapsReady = () => {
      clearTimeout(timer);
      delete w.__gnoufMapsReady;
      resolve(w.google.maps);
    };
    script.src =
      "https://maps.googleapis.com/maps/api/js?" +
      new URLSearchParams({
        key: c.browserKey,
        libraries: "marker",
        v: "quarterly",
        loading: "async",
        callback: "__gnoufMapsReady",
        language: "fr",
        auth_referrer_policy: "origin",
      });
    script.async = true;
    script.referrerPolicy = "strict-origin";
    script.onerror = () => {
      clearTimeout(timer);
      reject(Error("Fond Google indisponible"));
    };
    document.head.append(script);
  }));
}
export function GoogleCanvas({
  points,
  onSelect,
  config,
}: {
  points: MapPoint[];
  onSelect: (id: string) => void;
  config: MapsConfiguration;
}) {
  const host = useRef<HTMLDivElement>(null),
    instance = useRef<any>(null),
    latest = useRef(points),
    select = useRef(onSelect),
    draw = useRef<() => void>(() => {});
  const [failed, F] = useState(!navigator.onLine);
  latest.current = points;
  select.current = onSelect;
  useEffect(() => {
    let active = true,
      markers: any[] = [],
      m: any,
      info: any,
      listener: any;
    if (!navigator.onLine) {
      F(true);
      return;
    }
    load(config)
      .then((g) => {
        if (!active) return;
        m = new g.Map(host.current, {
          center: { lat: 36.5, lng: 127.8 },
          zoom: 7,
          mapId: config.mapId || "DEMO_MAP_ID",
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: "cooperative",
        });
        instance.current = m;
        info = new g.InfoWindow();
        draw.current = () => {
          markers.forEach((marker) => (marker.map = null));
          markers = [];
          info.close();
          for (const group of clusterPoints(latest.current, m.getZoom() ?? 7)) {
            const button = document.createElement("button");
            button.className = "gnouf-map-pin";
            button.textContent = group.length > 1 ? String(group.length) : "●";
            button.setAttribute(
              "aria-label",
              group.length > 1 ? group.length + " lieux" : group[0].name,
            );
            const marker = new g.marker.AdvancedMarkerElement({
              map: m,
              position: {
                lat: group.reduce((n, p) => n + p.lat, 0) / group.length,
                lng: group.reduce((n, p) => n + p.lng, 0) / group.length,
              },
              content: button,
              title: button.getAttribute("aria-label"),
            });
            marker.addListener("click", () => {
              if (group.length === 1) {
                select.current(group[0].id);
                return;
              }
              const list = document.createElement("div");
              list.className = "gnouf-cluster-list";
              for (const p of group) {
                const entry = document.createElement("button");
                entry.textContent = p.name;
                entry.onclick = () => {
                  info.close();
                  select.current(p.id);
                };
                list.append(entry);
              }
              info.setContent(list);
              info.open({ map: m, anchor: marker });
            });
            markers.push(marker);
          }
        };
        listener = m.addListener("idle", () => draw.current());
        draw.current();
        if (latest.current.length) {
          const bounds = new g.LatLngBounds();
          latest.current.forEach((p) =>
            bounds.extend({ lat: p.lat, lng: p.lng }),
          );
          m.fitBounds(bounds, 30);
        }
      })
      .catch(() => {
        if (active) F(true);
      });
    return () => {
      active = false;
      listener?.remove();
      markers.forEach((marker) => (marker.map = null));
      info?.close();
      instance.current = null;
      draw.current = () => {};
      host.current?.replaceChildren();
    };
  }, [config.browserKey, config.mapId]);
  useEffect(() => draw.current(), [JSON.stringify(points)]);
  return (
    <>
      <div
        className="geo-map"
        ref={host}
        aria-label="Carte Google Maps des lieux"
      />
      {failed && (
        <p role="status">
          Fond Google indisponible. Retrouve tes lieux dans le mode Liste.
        </p>
      )}
      <button
        className="soft-button"
        onClick={() => {
          const m = instance.current,
            g = (window as any).google?.maps;
          if (!m || !g) return;
          if (!points.length) {
            m.setCenter({ lat: 36.5, lng: 127.8 });
            m.setZoom(7);
            return;
          }
          const b = new g.LatLngBounds();
          points.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
          m.fitBounds(b, 30);
        }}
      >
        Recentrer
      </button>
    </>
  );
}
