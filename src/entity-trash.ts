import type { Data } from "./model.ts";
export function purgeQuest(d: Data, id: string): Data {
  if (
    [...d.visits, ...d.trash.map((x) => x.visit)].some((v) => v.q === id) ||
    d.drafts.some((x) => x.quest.id === id)
  )
    throw Error(
      "Récupère ou supprime d’abord les souvenirs et brouillons associés à cette quête.",
    );
  return {
    ...d,
    quests: d.quests.map((q) =>
      q.id === id
        ? {
            id: q.id,
            c: q.c,
            d: q.d,
            name: "Quête supprimée",
            mine: true,
            archived: true,
            deletedAt: q.deletedAt,
            purged: true,
            hint: "",
            city: "",
            country: "",
            friend: "",
            link: "",
          }
        : q,
    ),
  };
}
export function purgePlace(d: Data, id: string): Data {
  if (
    [
      ...d.visits,
      ...d.trash.map((x) => x.visit),
      ...d.drafts.flatMap((x) => (x.visit ? [x.visit] : [])),
    ].some((v) => v.place === id) ||
    d.quests.some((q) => q.place === id) ||
    d.places.some((p) => p.cityId === id || p.districtId === id)
  )
    throw Error(
      "Ce lieu est encore associé à des souvenirs, quêtes ou lieux. Retire ces associations avant sa suppression définitive.",
    );
  return {
    ...d,
    places: d.places.map((p) =>
      p.id === id
        ? {
            id: p.id,
            kind: p.kind,
            name: "Lieu supprimé",
            country: "",
            city: "",
            district: "",
            lat: null,
            lng: null,
            google: "",
            rating: null,
            note: "",
            photos: [],
            tags: [],
            friend: "",
            favorite: false,
            deletedAt: p.deletedAt,
            purged: true,
            discoveredAt: p.discoveredAt,
            geoXP: p.geoXP,
          }
        : p,
    ),
  };
}
