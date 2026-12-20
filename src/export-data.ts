import type { Data } from "./model.ts";
export const csv = (rows: unknown[][]) =>
  rows
    .map((row) =>
      row
        .map((value) => {
          let text = String(value ?? "");
          if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
          return '"' + text.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
export function readableFiles(d: Data) {
  const journal = d.visits.map((v) => ({
    ...v,
    questName: d.quests.find((q) => q.id === v.q)?.name,
  }));
  const geo = {
    type: "FeatureCollection",
    features: d.places
      .filter((p) => p.lat !== null && p.lng !== null)
      .map((p) => ({
        type: "Feature",
        id: p.id,
        geometry: { type: "Point", coordinates: [p.lng, p.lat] },
        properties: {
          ...p,
          photos: p.photos.map((id) => "photos/" + id + ".jpg"),
        },
      })),
  };
  return {
    "journal.json": JSON.stringify(journal, null, 2),
    "journal.md":
      "# Mon carnet Gnouf\n\n" +
      journal
        .map(
          (v) =>
            `## ${v.day} — ${v.questName}\n\n${v.loc}\n\n${v.rating === null ? "Sans note" : v.rating + "/20"}\n\n${v.note}\n\n${v.photos.map((id) => `![Photo](photos/${id}.jpg)`).join("\n")}\n\nQuête : ${v.q} · Expérience : ${v.id}${v.place ? " · Lieu : " + v.place : ""}\n`,
        )
        .join("\n"),
    "adresses.csv": csv([
      [
        "id",
        "type",
        "nom",
        "villeId",
        "quartierId",
        "ville",
        "quartier",
        "pays",
        "latitude",
        "longitude",
        "note_sur_20",
        "description",
        "tags",
        "recommandation",
        "googleMaps",
        "decouverte",
      ],
      ...d.places.map((p) => [
        p.id,
        p.kind,
        p.name,
        p.cityId,
        p.districtId,
        p.city,
        p.district,
        p.country,
        p.lat,
        p.lng,
        p.rating,
        p.note,
        p.tags.join(";"),
        p.friend,
        p.google,
        p.day ?? p.discoveredAt,
      ]),
    ]),
    "lieux.geojson": JSON.stringify(geo, null, 2),
    "quetes.json": JSON.stringify(d.quests, null, 2),
    "organisation.json": JSON.stringify(
      {
        envies: d.stars,
        coupsDeCoeur: d.hearts,
        tierLists: d.tiers,
        avatars: d.avatarChoices,
      },
      null,
      2,
    ),
    "corbeille.json": JSON.stringify(d.trash, null, 2),
    "brouillons.json": JSON.stringify(d.drafts, null, 2),
    "LISEZ-MOI.txt":
      "Export local indépendant de Gnouf. Les identifiants q, place, cityId et districtId relient les fichiers. Les photos sont dans photos/. La corbeille et les brouillons sont séparés du journal. Cet export de consultation ne remplace pas un ZIP de sauvegarde restaurable.",
  };
}
