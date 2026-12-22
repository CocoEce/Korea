import Dexie from "dexie";
import {
  db,
  app,
  ids,
  image,
  snapshotBefore,
  progressionPoint,
  type RecoveryPoint,
} from "./store";
import { migrate, ledger, merge, restoreCatalog, type Data } from "./model";
const limit = 512 * 1024 ** 2,
  photoLimit = 6 * 1024 ** 2,
  metaLimit = 12 * 1024 ** 2;
function offer(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  return new Promise<void>((resolve) =>
    setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve();
    }, 1500),
  );
}
export async function exportParts(d: Data, partSize = 64 * 1024 ** 2) {
  if (
    !Number.isFinite(partSize) ||
    partSize <= 0 ||
    partSize > limit - metaLimit
  )
    throw Error("Taille de partie invalide");
  const groups: string[][] = [[]];
  let size = 0;
  for (const id of ids(d)) {
    const b = await image(id);
    if (!b) throw Error("Photo manquante");
    if (b.size > photoLimit) throw Error("Photo trop grande");
    if (
      (size + b.size > partSize || groups.at(-1)!.length >= 12000) &&
      groups.at(-1)!.length
    ) {
      groups.push([]);
      size = 0;
    }
    groups.at(-1)!.push(id);
    size += b.size;
  }
  if (groups.length > 10000) throw Error("Trop de parties");
  const batch = crypto.randomUUID(),
    metadata = JSON.stringify(d);
  if (new Blob([metadata]).size > metaLimit)
    throw Error("Métadonnées trop volumineuses");
  if (new Blob([JSON.stringify({ groups })]).size + 256 > metaLimit)
    throw Error("Manifeste trop volumineux");
  const { ZipWriter, BlobWriter, BlobReader, TextReader } =
    await import("@zip.js/zip.js");
  let totalSize = 0;
  for (let i = 0; i < groups.length; i++) {
    const z = new ZipWriter(new BlobWriter("application/zip"), {
      level: 0,
      useWebWorkers: false,
    });
    await z.add("gnouf.json", new TextReader(metadata));
    await z.add(
      "batch.json",
      new TextReader(
        JSON.stringify({
          format: 1,
          id: batch,
          part: i,
          total: groups.length,
          groups,
        }),
      ),
    );
    for (const id of groups[i]) {
      const b = await image(id);
      if (!b) throw Error("Photo manquante");
      await z.add("photos/" + id + ".jpg", new BlobReader(b));
    }
    const blob = await z.close();
    totalSize += blob.size;
    await offer(blob, `Gnouf-${batch}-${i + 1}-sur-${groups.length}.zip`);
  }
  return { size: totalSize, parts: groups.length };
}
export type Prepared = {
  d: Data;
  token: string;
  ids: string[];
  migrationSource?: Data;
};
export async function prepareRestore(
  files: File[],
  current: Data,
): Promise<Prepared> {
  if (!files.length || files.length > 10000)
    throw Error("Sélection de fichiers invalide");
  const token = crypto.randomUUID(),
    stage = db.table<ArrayBuffer, string>("staging");
  let snapshot = "",
    data: Data | undefined,
    migrationSource: Data | undefined,
    batchId = "",
    groups: string[][] | undefined;
  const seen = new Set<number>(),
    photos = new Set<string>();
  const { ZipReader, BlobReader, BlobWriter } = await import("@zip.js/zip.js");
  try {
    for (const file of files) {
      if (file.size > limit) throw Error("Partie supérieure à 512 Mio");
      const reader = new ZipReader(new BlobReader(file), {
        useWebWorkers: false,
      });
      try {
        const entries = await reader.getEntries();
        if (entries.length > 12003) throw Error("Trop de fichiers");
        const names = new Set<string>();
        let bytes = 0;
        for (const e of entries) {
          if (e.directory && e.filename === "photos/") continue;
          if (
            e.directory ||
            names.has(e.filename) ||
            e.encrypted ||
            e.compressionMethod !== 0 ||
            e.compressedSize !== e.uncompressedSize ||
            e.uncompressedSize >
              (e.filename.endsWith(".json") ? metaLimit : photoLimit) ||
            (bytes += e.uncompressedSize) > limit ||
            (!["gnouf.json", "batch.json"].includes(e.filename) &&
              !/^photos\/[\w-]{1,128}\.jpg$/.test(e.filename))
          )
            throw Error("Entrée ZIP invalide");
          names.add(e.filename);
        }
        const extract = async (name: string) => {
          const entry = entries.find((e) => e.filename === name);
          if (!entry || !("getData" in entry))
            throw Error("Archive incomplète");
          return entry.getData(new BlobWriter(), { checkSignature: true });
        };
        const text = await (await extract("gnouf.json")).text();
        if (snapshot && text !== snapshot)
          throw Error("Parties de sauvegardes incompatibles");
        snapshot = text;
        const raw = JSON.parse(text);
        data = ledger(migrate(raw));
        if (raw.rulesVersion !== 2) migrationSource = raw;
        let part = 0;
        const manifest = entries.find((e) => e.filename === "batch.json");
        if (manifest) {
          const m = JSON.parse(await (await extract("batch.json")).text());
          if (
            m.format !== 1 ||
            typeof m.id !== "string" ||
            !Number.isInteger(m.total) ||
            m.total !== files.length ||
            !Number.isInteger(m.part) ||
            m.part < 0 ||
            m.part >= m.total ||
            !Array.isArray(m.groups) ||
            m.groups.length !== m.total ||
            m.groups.some(
              (g: unknown) =>
                !Array.isArray(g) ||
                g.some(
                  (id) =>
                    typeof id !== "string" ||
                    !/^[a-zA-Z0-9_-]{1,128}$/.test(id),
                ),
            )
          )
            throw Error("Parties manquantes ou manifeste invalide");
          if (batchId && batchId !== m.id)
            throw Error("Sauvegardes différentes");
          if (groups && JSON.stringify(groups) !== JSON.stringify(m.groups))
            throw Error("Manifestes incompatibles");
          batchId = m.id;
          groups = m.groups;
          part = m.part;
        } else if (files.length !== 1)
          throw Error("Ce ZIP historique doit être restauré seul");
        if (seen.has(part)) throw Error("Partie en double");
        seen.add(part);
        const expected = groups ? groups[part] : ids(data);
        const actual = [...names].filter((n) => n.startsWith("photos/"));
        if (
          new Set(expected).size !== expected.length ||
          actual.length !== expected.length ||
          expected.some((id) => !names.has("photos/" + id + ".jpg"))
        )
          throw Error("Photos absentes ou en trop");
        for (const id of expected) {
          if (photos.has(id)) throw Error("Photo en double");
          const b = await extract("photos/" + id + ".jpg"),
            im = new Image(),
            url = URL.createObjectURL(b);
          try {
            im.src = url;
            await im.decode();
            if (im.width > 1440 || im.height > 1440)
              throw Error("Photo trop grande");
          } finally {
            URL.revokeObjectURL(url);
          }
          await stage.put(await b.arrayBuffer(), token + ":" + id);
          photos.add(id);
        }
      } finally {
        await reader.close();
      }
    }
    if (
      !data ||
      ids(data).length !== photos.size ||
      ids(data).some((id) => !photos.has(id))
    )
      throw Error("Sauvegarde incomplète");
    data = restoreCatalog(data, current);
    return { d: data, token, ids: [...photos], migrationSource };
  } catch (e) {
    await stage
      .where(":id")
      .startsWith(token + ":")
      .delete();
    throw e;
  }
}
export async function discardPrepared(p: Prepared) {
  await db
    .table("staging")
    .where(":id")
    .startsWith(p.token + ":")
    .delete();
}
export async function applyPrepared(prev: Data, p: Prepared) {
  const d = {
    ...p.d,
    events: [...p.d.events],
    geoEvents: [...p.d.geoEvents],
    revision: prev.revision + 1,
    changed: Date.now(),
  };
  for (const v of d.visits)
    d.events.push({
      id: `xp-${d.revision}-${d.events.length}`,
      sequence: d.events.length + d.geoEvents.length,
      q: v.q,
      visit: v.id,
      c: d.quests.find((q) => q.id === v.q)!.c,
      at: d.changed,
      delta: 0,
      reason: "gain",
      action: "restoration",
    });
  for (const p of d.places)
    if (p.discoveredAt !== undefined)
      d.geoEvents.push({
        id: crypto.randomUUID(),
        sequence: d.events.length + d.geoEvents.length,
        place: p.id,
        at: d.changed,
        delta: 0,
        action: "restoration",
      });
  ledger(d);
  await db.transaction(
    "rw",
    db.table("app"),
    db.table("images"),
    db.table("staging"),
    db.table("snapshots"),
    async () => {
      const current = await app.get("main");
      if ((current?.revision ?? 0) !== prev.revision)
        throw Error("Une autre fenêtre a modifié les données");
      if (current) await snapshotBefore(prev, "Avant restauration ZIP");
      const keep = new Set(p.ids);
      for (const point of await db.table<RecoveryPoint>("snapshots").toArray())
        for (const id of point.ids) keep.add(id);
      await db
        .table("images")
        .bulkDelete(
          (await db.table("images").toCollection().primaryKeys()).filter(
            (id) => !keep.has(String(id)),
          ),
        );
      for (const id of p.ids) {
        const b = await db.table("staging").get(p.token + ":" + id);
        if (!b) throw Error("Photo préparée absente");
        const existing = await db.table("images").get(id);
        if (existing) {
          const bytes =
            existing instanceof ArrayBuffer
              ? existing
              : await Dexie.waitFor(existing.arrayBuffer());
          const a = new Uint8Array(bytes),
            incoming = new Uint8Array(b);
          if (
            a.length !== incoming.length ||
            a.some((value, i) => value !== incoming[i])
          )
            throw Error(
              "Une photo porte un identifiant déjà utilisé pour une autre image. Restauration annulée pour préserver les originaux.",
            );
        }
        await db.table("images").put(b, id);
      }
      if (p.migrationSource) await progressionPoint(p.migrationSource);
      await app.put(d, "main");
      await db
        .table("staging")
        .where(":id")
        .startsWith(p.token + ":")
        .delete();
    },
  );
  return d;
}
