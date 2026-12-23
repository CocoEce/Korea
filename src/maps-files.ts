import { csvRows, placeFromURL } from "../shared/maps-csv.mjs";
import {
  MAPS_LISTS,
  MapsSnapshot,
  type MapsImport,
  type MapsImportItem,
  type MapsListIdType,
} from "./maps-model.ts";

const normalizeKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function matchMapsListName(
  fileName: string,
): { id: MapsListIdType; sourceName: string } | null {
  const base = fileName
    .replaceAll("\\", "/")
    .split("/")
    .at(-1)
    ?.replace(/\.csv$/i, "");
  if (!base) return null;
  const k = normalizeKey(base);
  for (const list of MAPS_LISTS) {
    if (normalizeKey(list.sourceName) === k) {
      return { id: list.id, sourceName: list.sourceName };
    }
  }
  return null;
}

export function csvMapsItems(text: string): MapsImportItem[] {
  const rows = csvRows(text);
  const index = rows.findIndex(
    (r) =>
      r.some((c) => normalizeKey(c) === "url") &&
      r.some((c) =>
        ["title", "name", "nom", "titre"].includes(normalizeKey(c)),
      ),
  );
  if (index < 0) throw Error("Colonnes Title et URL introuvables dans le CSV");
  const headers = rows[index].map(normalizeKey);
  const items: MapsImportItem[] = [];

  for (const row of rows.slice(index + 1)) {
    if (!row.some((x) => x.trim())) continue;
    const get = (names: string[]) => {
      const i = headers.findIndex((x) => names.includes(x));
      return i < 0 ? "" : (row[i] ?? "");
    };
    const name = get(["title", "name", "nom", "titre"]).trim();
    const rawUrl = get(["url"]).trim();
    if (!name || !rawUrl) continue;
    const parsed = placeFromURL(rawUrl);
    if (!parsed) {
      throw Error(
        `Lien Google Maps non reconnu pour « ${name.slice(0, 60)} »`,
      );
    }
    const safeUrl = parsed.url.startsWith("http://")
      ? "https://" + parsed.url.slice(7)
      : parsed.url;
    const safeCanonical = parsed.canonicalURL.startsWith("http://")
      ? "https://" + parsed.canonicalURL.slice(7)
      : parsed.canonicalURL;

    const latitude = get(["latitude", "lat"]).trim();
    const longitude = get(["longitude", "lng", "lon"]).trim();
    let coordinates: MapsImportItem["coordinates"];
    if (latitude !== "" && longitude !== "") {
      const lat = Number(latitude.replace(",", "."));
      const lng = Number(longitude.replace(",", "."));
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180
      ) {
        coordinates = { lat, lng, source: "csv" };
      }
    } else if (parsed.lat !== null && parsed.lng !== null) {
      coordinates = { lat: parsed.lat, lng: parsed.lng, source: "maps-url" };
    }

    items.push({
      name,
      url: safeUrl,
      canonicalUrl: safeCanonical,
      ...(parsed.cid && /^\d+$/.test(parsed.cid) ? { cid: parsed.cid } : {}),
      ...(parsed.placeId ? { placeId: parsed.placeId } : {}),
      ...(coordinates ? { coordinates } : {}),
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
  ) {
    throw Error("Sélection limitée à 20 fichiers et 100 Mio par fichier");
  }

  const found = new Map<MapsListIdType, { sourceName: string; text: string }>();
  let decoded = 0;

  const register = (
    matched: { id: MapsListIdType; sourceName: string },
    text: string,
  ) => {
    if (found.has(matched.id)) {
      throw Error(
        `La liste « ${matched.sourceName} » apparaît plusieurs fois dans la sélection`,
      );
    }
    found.set(matched.id, { sourceName: matched.sourceName, text });
  };

  for (const file of files) {
    if (/\.csv$/i.test(file.name)) {
      const matched = matchMapsListName(file.name);
      if (!matched) {
        throw Error(
          "Choisis Gnouf.csv, Gnouf à faire.csv ou un export ZIP Google Maps",
        );
      }
      if ((decoded += file.size) > 12 * 1024 ** 2) {
        throw Error("Fichier CSV trop volumineux");
      }
      register(matched, await file.text());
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
          if (entry.directory || !/\.csv$/i.test(entry.filename)) continue;
          const matched = matchMapsListName(entry.filename);
          if (!matched) continue;
          if (
            entry.encrypted ||
            (decoded += entry.uncompressedSize) > 12 * 1024 ** 2
          ) {
            throw Error("Archive non prise en charge ou trop volumineuse");
          }
          const text = await entry.getData(new TextWriter(), {
            checkSignature: true,
          });
          register(matched, text);
        }
      } finally {
        await reader.close();
      }
    } else {
      throw Error("Choisis un export ZIP ou un fichier CSV Google Maps");
    }
  }

  if (!found.size) {
    throw Error(
      "Aucune liste « Gnouf » ou « Gnouf à faire » trouvée dans cet export",
    );
  }

  const lists = MAPS_LISTS.flatMap((meta) => {
    const match = found.get(meta.id);
    if (!match) return [];
    return [
      {
        id: meta.id,
        sourceName: match.sourceName,
        items: csvMapsItems(match.text),
      },
    ];
  });

  return MapsSnapshot.parse({
    id: crypto.randomUUID(),
    generation,
    at: Date.now(),
    complete: false,
    origin: "manual",
    lists,
  });
}
