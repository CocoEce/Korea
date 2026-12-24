import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { GAME } from "./game-config";
import type { MapsConfiguration } from "./maps-client";
import {
  clusterPoints,
  createClusterElement,
  createPinElement,
  type MapPoint,
} from "./maps-clusters";

let loaderPromise: Promise<any> | null = null;
let loadedKey = "";

export function resetGoogleMapsLoaderForTests() {
  loaderPromise = null;
  loadedKey = "";
}

function loadGoogleMapsJs(browserKey: string): Promise<any> {
  const w = window as any;
  if (w.google?.maps?.Map && (!loadedKey || loadedKey === browserKey)) {
    return Promise.resolve(w.google.maps);
  }
  if (loaderPromise && loadedKey === browserKey) {
    return loaderPromise;
  }
  loadedKey = browserKey;
  loaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      loaderPromise = null;
      reject(Error("GOOGLE_MAPS_JS_TIMEOUT"));
    }, 12000);

    const prevAuthFailure = w.gm_authFailure;
    w.gm_authFailure = () => {
      clearTimeout(timer);
      loaderPromise = null;
      prevAuthFailure?.();
      window.dispatchEvent(new CustomEvent("gnouf-gmaps-auth-error"));
      reject(Error("GOOGLE_MAPS_AUTH_FAILURE"));
    };

    w.__gnoufMapsReady = () => {
      clearTimeout(timer);
      delete w.__gnoufMapsReady;
      if (w.google?.maps?.Map) resolve(w.google.maps);
      else {
        loaderPromise = null;
        reject(Error("GOOGLE_MAPS_UNAVAILABLE"));
      }
    };

    script.src =
      "https://maps.googleapis.com/maps/api/js?" +
      new URLSearchParams({
        key: browserKey,
        libraries: "marker",
        v: "quarterly",
        loading: "async",
        callback: "__gnoufMapsReady",
        language: "fr",
        region: "KR",
      }).toString();
    script.async = true;
    script.referrerPolicy = "strict-origin-when-cross-origin";
    script.onerror = () => {
      clearTimeout(timer);
      loaderPromise = null;
      reject(Error("GOOGLE_MAPS_SCRIPT_BLOCKED"));
    };
    document.head.append(script);
  });
  return loaderPromise;
}

/**
 * Fond de secours hors ligne / avant configuration de la clé navigateur Maps JS,
 * conservant exactement le même design de marqueurs, regroupements et interactions.
 */
function FallbackMapSurface({
  points,
  selectedId,
  onSelect,
  recenterSignal,
}: {
  points: MapPoint[];
  selectedId: string;
  onSelect: (id: string) => void;
  recenterSignal: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const latestPoints = useRef(points);
  const latestSelected = useRef(selectedId);
  const selectRef = useRef(onSelect);
  const renderRef = useRef<() => void>(() => {});
  latestPoints.current = points;
  latestSelected.current = selectedId;
  selectRef.current = onSelect;

  const fit = (m: L.Map, pts: MapPoint[]) => {
    if (pts.length === 1) {
      m.setView([pts[0].lat, pts[0].lng], 15);
    } else if (pts.length > 1) {
      m.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), {
        maxZoom: 15,
        padding: [42, 42],
      });
    } else {
      m.setView([37.5665, 126.978], 11);
    }
  };

  useEffect(() => {
    const m = L.map(host.current!, {
      zoomControl: false,
      attributionControl: true,
    }).setView([37.5665, 126.978], 11);
    mapRef.current = m;
    layerRef.current = L.layerGroup().addTo(m);
    L.tileLayer(GAME.map.tiles, {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(m);

    renderRef.current = () => {
      const groupLayer = layerRef.current;
      if (!groupLayer) return;
      groupLayer.clearLayers();
      const zoom = m.getZoom() ?? 11;
      for (const group of clusterPoints(latestPoints.current, zoom)) {
        const lat = group.reduce((s, p) => s + p.lat, 0) / group.length;
        const lng = group.reduce((s, p) => s + p.lng, 0) / group.length;
        const isSingle = group.length === 1;
        const hasSel = group.some((p) => p.id === latestSelected.current);
        const el = isSingle
          ? createPinElement(group[0], hasSel)
          : createClusterElement(group, hasSel);
        const icon = L.divIcon({
          className: "gnouf-leaflet-marker-host",
          html: el.outerHTML,
          iconSize: [44, 48],
          iconAnchor: isSingle ? [22, 44] : [22, 22],
        });
        const marker = L.marker([lat, lng], {
          icon,
          zIndexOffset: hasSel ? 1000 : isSingle ? 100 : 300,
        });
        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (isSingle) {
            selectRef.current(group[0].id);
          } else if (zoom < 17) {
            m.fitBounds(L.latLngBounds(group.map((p) => [p.lat, p.lng])), {
              maxZoom: Math.min(17, zoom + 3),
              padding: [48, 48],
            });
          } else {
            const idx = group.findIndex((p) => p.id === latestSelected.current);
            const next = group[(idx + 1) % group.length];
            selectRef.current(next.id);
          }
        });
        marker.addTo(groupLayer);
      }
    };

    m.on("zoomend", () => renderRef.current());
    m.on("click", () => selectRef.current(""));
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(host.current!);
    renderRef.current();
    fit(m, latestPoints.current);

    return () => {
      obs.disconnect();
      m.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const pointsKey = JSON.stringify(
    points.map((p) => [p.id, p.lat, p.lng, p.variant]),
  );

  useEffect(() => {
    renderRef.current();
  }, [pointsKey, selectedId]);

  useEffect(() => {
    if (mapRef.current) fit(mapRef.current, points);
  }, [pointsKey, recenterSignal]);

  return (
    <div
      ref={host}
      className="maps-canvas"
      aria-label="Carte interactive des lieux"
    />
  );
}

export function GoogleCanvas({
  points,
  selectedId,
  onSelect,
  config,
  recenterSignal,
}: {
  points: MapPoint[];
  selectedId: string;
  onSelect: (id: string) => void;
  config: MapsConfiguration | null;
  recenterSignal: number;
}) {
  const browserKey = config?.browserKey?.trim() ?? "";
  const mapId = config?.mapId?.trim() || "DEMO_MAP_ID";

  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<any>(null);
  const latestPoints = useRef(points);
  const latestSelected = useRef(selectedId);
  const selectRef = useRef(onSelect);
  const drawRef = useRef<() => void>(() => {});
  latestPoints.current = points;
  latestSelected.current = selectedId;
  selectRef.current = onSelect;

  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [googleFailed, setGoogleFailed] = useState<"none" | "auth" | "network">(
    "none",
  );

  useEffect(() => {
    const onNet = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) setGoogleFailed("none");
    };
    const onAuthErr = () => setGoogleFailed("auth");
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    window.addEventListener("gnouf-gmaps-auth-error", onAuthErr);
    return () => {
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
      window.removeEventListener("gnouf-gmaps-auth-error", onAuthErr);
    };
  }, []);

  const useGoogle = Boolean(browserKey) && online && googleFailed === "none";

  const fitGoogleBounds = (m: any, g: any, pts: MapPoint[]) => {
    if (!m || !g) return;
    if (!pts.length) {
      m.setCenter({ lat: 37.5665, lng: 126.978 });
      m.setZoom(11);
      return;
    }
    if (pts.length === 1) {
      m.setCenter({ lat: pts[0].lat, lng: pts[0].lng });
      m.setZoom(15);
      return;
    }
    const bounds = new g.LatLngBounds();
    pts.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    m.fitBounds(bounds, 44);
  };

  useEffect(() => {
    if (!useGoogle || !host.current) return;
    let active = true;
    let markers: any[] = [];
    let listeners: any[] = [];

    loadGoogleMapsJs(browserKey)
      .then((g) => {
        if (!active || !host.current) return;
        const m = new g.Map(host.current, {
          center: { lat: 37.5665, lng: 126.978 },
          zoom: 11,
          mapId,
          disableDefaultUI: true,
          zoomControl: false,
          clickableIcons: false,
          gestureHandling: "greedy",
        });
        instance.current = m;

        const clearMarkers = () => {
          for (const mk of markers) {
            if ("map" in mk) mk.map = null;
            else if (typeof mk.setMap === "function") mk.setMap(null);
          }
          markers = [];
        };

        drawRef.current = () => {
          clearMarkers();
          const zoom = m.getZoom?.() ?? 11;
          for (const group of clusterPoints(latestPoints.current, zoom)) {
            const isSingle = group.length === 1;
            const hasSel = group.some((p) => p.id === latestSelected.current);
            const pos = {
              lat: group.reduce((n, p) => n + p.lat, 0) / group.length,
              lng: group.reduce((n, p) => n + p.lng, 0) / group.length,
            };
            const el = isSingle
              ? createPinElement(group[0], hasSel)
              : createClusterElement(group, hasSel);

            const handleTap = (ev?: Event) => {
              ev?.stopPropagation?.();
              if (isSingle) {
                selectRef.current(group[0].id);
              } else if (zoom < 17) {
                const b = new g.LatLngBounds();
                group.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
                m.fitBounds(b, 52);
              } else {
                const idx = group.findIndex(
                  (p) => p.id === latestSelected.current,
                );
                const next = group[(idx + 1) % group.length];
                selectRef.current(next.id);
              }
            };

            el.addEventListener("click", handleTap);

            if (g.marker?.AdvancedMarkerElement) {
              const marker = new g.marker.AdvancedMarkerElement({
                map: m,
                position: pos,
                content: el,
                title: el.getAttribute("aria-label") ?? "",
                zIndex: hasSel ? 1000 : isSingle ? 100 : 300,
              });
              markers.push(marker);
            } else if (g.Marker) {
              const marker = new g.Marker({
                map: m,
                position: pos,
                title: el.getAttribute("aria-label") ?? "",
              });
              marker.addListener?.("click", () => handleTap());
              markers.push(marker);
            }
          }
        };

        if (typeof m.addListener === "function") {
          const l1 = m.addListener("idle", () => drawRef.current());
          const l2 = m.addListener("zoom_changed", () => drawRef.current());
          const l3 = m.addListener("click", () => selectRef.current(""));
          listeners = [l1, l2, l3].filter(Boolean);
        }

        drawRef.current();
        fitGoogleBounds(m, g, latestPoints.current);
      })
      .catch((err) => {
        if (!active) return;
        setGoogleFailed(
          String(err?.message).includes("AUTH") ? "auth" : "network",
        );
      });

    return () => {
      active = false;
      listeners.forEach((l) => l?.remove?.());
      for (const mk of markers) {
        if ("map" in mk) mk.map = null;
        else if (typeof mk.setMap === "function") mk.setMap(null);
      }
      instance.current = null;
      drawRef.current = () => {};
      host.current?.replaceChildren();
    };
  }, [useGoogle, browserKey, mapId]);

  const pointsKey = JSON.stringify(
    points.map((p) => [p.id, p.lat, p.lng, p.variant]),
  );

  useEffect(() => {
    if (useGoogle) drawRef.current();
  }, [useGoogle, pointsKey, selectedId]);

  useEffect(() => {
    if (!useGoogle) return;
    const g = (window as any).google?.maps;
    if (instance.current && g) {
      fitGoogleBounds(instance.current, g, points);
    }
  }, [useGoogle, pointsKey, recenterSignal]);

  if (!useGoogle) {
    return (
      <>
        <FallbackMapSurface
          points={points}
          selectedId={selectedId}
          onSelect={onSelect}
          recenterSignal={recenterSignal}
        />
        <div className="maps-engine-pill" role="status">
          {!online
            ? "Hors ligne · aperçu local"
            : googleFailed === "auth"
              ? "Clé navigateur Maps JS refusée (vérifie Maps JavaScript API)"
              : !browserKey
                ? "Clé navigateur Maps JS à configurer pour le fond Google Maps"
                : "Fond Google Maps indisponible · aperçu de secours"}
        </div>
      </>
    );
  }

  return (
    <div
      ref={host}
      className="maps-canvas"
      data-engine="google-maps"
      aria-label="Carte Google Maps des lieux"
    />
  );
}
