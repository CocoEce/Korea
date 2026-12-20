import { GAME } from "./game-config.ts";
import type { Data, P } from "./model.ts";
import { fold } from "./search.ts";
export const placeKinds = {
  address: "Adresse",
  district: "Quartier",
  city: "Ville",
};
export function discoverPlace(d: Data, id: string, at = Date.now()): Data {
  const p = d.places.find((p) => p.id === id);
  if (!p) throw Error("Lieu introuvable");
  if (p.discoveredAt !== undefined) return d;
  const districtKey = (p: P) =>
    fold(
      [
        p.country,
        d.places.find((x) => x.id === p.cityId)?.name ?? p.city,
        p.name,
      ].join("|"),
    );
  const duplicate =
    p.kind === "district" &&
    d.places.some(
      (x) =>
        x.id !== p.id &&
        x.kind === "district" &&
        x.discoveredAt !== undefined &&
        districtKey(x) === districtKey(p),
    );
  return {
    ...d,
    places: d.places.map((p) =>
      p.id === id
        ? {
            ...p,
            discoveredAt: at,
            geoXP: duplicate ? 0 : GAME.geography[p.kind],
          }
        : p,
    ),
  };
}
export function relatedPlaceIds(d: Data, id: string) {
  const ids = new Set([id]);
  let p = d.places.find((p) => p.id === id);
  if (p?.districtId) {
    ids.add(p.districtId);
    const district = d.places.find((q) => q.id === p!.districtId);
    if (district?.cityId) ids.add(district.cityId);
  }
  if (p?.cityId) ids.add(p.cityId);
  return ids;
}
export function placeVisits(d: Data, id: string) {
  return d.visits.filter((v) => v.place && relatedPlaceIds(d, v.place).has(id));
}
export function mapsLink(
  p: Pick<P, "name" | "lat" | "lng" | "google" | "city" | "country">,
  route = false,
) {
  const query =
    p.lat !== null && p.lng !== null
      ? `${p.lat},${p.lng}`
      : [p.name, p.city, p.country].filter(Boolean).join(" ");
  if (!route && /^https:\/\//.test(p.google)) return p.google;
  return (
    "https://www.google.com/maps/" +
    (route ? "dir/?api=1&destination=" : "search/?api=1&query=") +
    encodeURIComponent(query)
  );
}
