import { csvRows, placeFromURL } from "../shared/maps-csv.mjs";
import { MapsSnapshot, type MapsImport } from "./maps-model.ts";
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function csvMapsItems(
  text: string,
): MapsImport["lists"][number]["items"] {
  const rows = csvRows(text),
    index = rows.findIndex(
      (r) =>
        r.some((c) => key(c) === "url") &&
        r.some((c) => ["title", "name", "nom", "titre"].includes(key(c))),
    );
  if (index < 0) throw Error("Colonnes Title et URL introuvables");
  const headers = rows[index].map(key),
    items: MapsImport["lists"][number]["items"] = [];
  for (const row of rows.slice(index + 1)) {
    if (!row.some((x) => x.trim())) continue;
    const get = (names: string[]) => {
      const i = headers.findIndex((x) => names.includes(x));
      return i < 0 ? "" : (row[i] ?? "");
    };
    const name = get(["title", "name", "nom", "titre"]).trim(),
      url = get(["url"]).trim(),
      p = placeFromURL(url);
    if (!p?.strong || !name)
      throw Error(
        "Un lieu n’a pas d’identité Google fiable : fichier à vérifier",
      );
    const latitude = get(["latitude", "lat"]),
      longitude = get(["longitude", "lng", "lon"]);
    const csv = latitude.trim() !== "" && longitude.trim() !== "";
    const coordinates = csv
      ? {
          lat: Number(latitude),
          lng: Number(longitude),
          source: "csv" as const,
        }
      : p.lat !== null && p.lng !== null
        ? { lat: p.lat, lng: p.lng, source: "maps-url" as const }
        : undefined;
    items.push({
      name,
      url,
      ...(p.cid && /^\d+$/.test(p.cid) ? { cid: p.cid } : {}),
      ...(p.placeId ? { placeId: p.placeId } : {}),
      sourceNote: [get(["note", "notes"]), get(["comment", "commentaire"])]
        .filter(Boolean)
        .join("\n"),
      coordinates,
    });
  }
  return items;
}
export async function readMapsFiles(
  files: File[],
  generation: number,
): Promise<MapsImport> {
  if (
    !files.length ||
    files.length > 20 ||
    files.some((f) => f.size > 100 * 1024 ** 2)
  )
    throw Error("Sélection limitée à 20 fichiers et 100 Mio par fichier");
  const matches: string[] = [];
  let decoded = 0;
  for (const file of files) {
    if (/\.csv$/i.test(file.name)) {
      if (file.name.normalize("NFC").replace(/\.csv$/i, "") !== "Gnouf")
        throw Error("Choisis le fichier Gnouf.csv");
      if ((decoded += file.size) > 12 * 1024 ** 2)
        throw Error("CSV trop volumineux");
      matches.push(await file.text());
    } else if (/\.zip$/i.test(file.name)) {
      const { ZipReader, BlobReader, TextWriter } =
        await import("@zip.js/zip.js");
      const reader = new ZipReader(new BlobReader(file), {
        useWebWorkers: false,
      });
      try {
        const entries = await reader.getEntries();
        if (entries.length > 100000) throw Error("Archive trop volumineuse");
        for (const entry of entries) {
          if (
            entry.directory ||
            entry.filename
              .replaceAll("\\", "/")
              .split("/")
              .at(-1)
              ?.normalize("NFC") !== "Gnouf.csv"
          )
            continue;
          if (
            entry.encrypted ||
            (decoded += entry.uncompressedSize) > 12 * 1024 ** 2
          )
            throw Error("Archive non prise en charge");
          matches.push(
            await entry.getData(new TextWriter(), { checkSignature: true }),
          );
        }
      } finally {
        await reader.close();
      }
    } else throw Error("Choisis un export ZIP ou CSV officiel");
  }
  if (matches.length !== 1)
    throw Error(
      "Liste Gnouf absente ou présente plusieurs fois : vérifie l’export",
    );
  return MapsSnapshot.parse({
    id: crypto.randomUUID(),
    generation,
    at: Date.now(),
    complete: false,
    origin: "manual",
    lists: [
      {
        id: "maps-gnouf",
        sourceName: "Gnouf",
        items: csvMapsItems(matches[0]),
      },
    ],
  });
}
