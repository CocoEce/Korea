import Dexie from "dexie";
import {
  migrate,
  ledger,
  State,
  blank,
  merge,
  Catalog,
  type Data,
} from "./model";
import initial from "./base.json?raw";
export const db = new Dexie(
  "gnouf-" + location.pathname.replace(/index\.html$/, ""),
);
db.version(1).stores({ app: "", images: "" });
db.version(2).stores({ app: "", images: "" });
db.version(3).stores({ app: "", images: "", staging: "" });
db.version(4).stores({ app: "", images: "", staging: "" });
db.version(5).stores({ app: "", images: "", staging: "", snapshots: "id,at" });
db.version(6)
  .stores({ app: "", images: "", staging: "", snapshots: "id,at" })
  .upgrade(async (tx) => {
    const raw = await tx.table("app").get("main");
    if (raw) {
      if (raw.rulesVersion !== 2) await progressionPoint(raw);
      await tx.table("app").put(upgradedState(raw), "main");
    }
  });
db.version(7).stores({
  app: "",
  images: "",
  staging: "",
  snapshots: "id,at",
  integrations: "",
  coordinates: "placeId,expiresAt",
});
export const app = db.table<Data, string>("app"),
  images = db.table<Blob | ArrayBuffer, string>("images");
export async function image(id: string) {
  const b = await images.get(id);
  return b instanceof ArrayBuffer ? new Blob([b], { type: "image/jpeg" }) : b;
}
export async function load() {
  // Also handles an old state restored into a v6 database; serialize two opens.
  let d = await db.transaction(
    "rw",
    app,
    images,
    db.table("snapshots"),
    async () => {
      const raw = await app.get("main");
      if (!raw) return blank();
      if (raw.rulesVersion !== 2) {
        await progressionPoint(raw);
        const next = upgradedState(raw);
        await app.put(next, "main");
        return next;
      }
      return migrate(raw);
    },
  );
  d = merge(d, Catalog.parse(JSON.parse(initial)));
  return ledger(d);
}
export async function update(d: Data) {
  const response = await fetch("./catalogue.json", {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  return merge(d, Catalog.parse(await response.json()));
}
export const ids = (d: Data) => [
  ...new Set([
    ...(d.visits ?? []).flatMap((v) => v.photos ?? []),
    ...(d.places ?? []).flatMap((p) => [
      ...(p.photos ?? []),
      ...(p.cover ? [p.cover] : []),
    ]),
    ...(d.quests ?? []).flatMap((q) => [
      ...(q.photos ?? []),
      ...(q.cover ? [q.cover] : []),
    ]),
    ...(d.trash ?? []).flatMap((x) => x.visit.photos ?? []),
    ...(d.drafts ?? []).flatMap((x) => [
      ...(x.visit?.photos ?? []),
      ...(x.quest.photos ?? []),
      ...(x.quest.cover ? [x.quest.cover] : []),
    ]),
  ]),
];
export async function persist(
  prev: Data,
  d: Data,
  added = new Map<string, Blob>(),
  replace = false,
  recoveryLabel?: string,
) {
  d.revision = prev.revision + 1;
  State.parse(d);
  const keep = new Set(ids(d));
  await db.transaction("rw", app, images, db.table("snapshots"), async () => {
    if (recoveryLabel) await snapshotBefore(prev, recoveryLabel);
    for (const point of await db.table<RecoveryPoint>("snapshots").toArray())
      for (const id of point.ids) keep.add(id);
    const actual = await app.get("main");
    if (
      (actual?.revision ?? 0) !== prev.revision ||
      (actual && actual.changed !== prev.changed)
    )
      throw Error("Une autre fenêtre a modifié la liste. Recharge cette page.");
    if (replace && ids(d).some((k) => !added.has(k)))
      throw Error("Photo absente");
    if (replace)
      await images.bulkDelete(
        (await images.toCollection().primaryKeys()).filter((i) => !keep.has(i)),
      );
    else
      await images.bulkDelete(
        (await images.toCollection().primaryKeys()).filter((i) => !keep.has(i)),
      );
    for (const [id, b] of added)
      if (keep.has(id))
        await images.put(await Dexie.waitFor(b.arrayBuffer()), id);
    await app.put(d, "main");
  });
}
export async function resize(file: Blob, side = 1440) {
  const im = new Image(),
    url = URL.createObjectURL(file);
  try {
    im.src = url;
    await im.decode();
    const can = document.createElement("canvas"),
      s = Math.min(1, side / Math.max(im.width, im.height));
    can.width = Math.max(1, Math.round(im.width * s));
    can.height = Math.max(1, Math.round(im.height * s));
    can.getContext("2d")!.drawImage(im, 0, 0, can.width, can.height);
    return await new Promise<Blob>((ok, no) =>
      can.toBlob(
        (b) => (b ? ok(b) : no(Error("Photo illisible"))),
        "image/jpeg",
        0.78,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
// Les ZIP historiques de Gnouf utilisent STORE. Pas de décompression arbitraire.
const MB = 1024 ** 2,
  MAX = 512 * MB,
  META = 12 * MB,
  PHOTO = 6 * MB,
  COUNT = 12000;
export async function download(d: Data) {
  const metadata = new Blob([JSON.stringify(d)]);
  let size = metadata.size;
  if (size > META || ids(d).length > COUNT)
    throw Error("Archive trop grande. Utilise l’export en plusieurs ZIP.");
  const { BlobReader, BlobWriter, ZipWriter } = await import("@zip.js/zip.js");
  const z = new ZipWriter(new BlobWriter("application/zip"), {
    level: 0,
    useWebWorkers: false,
  });
  await z.add("gnouf.json", new BlobReader(metadata));
  for (const id of ids(d)) {
    const b = await image(id);
    if (!b) throw Error("Photo manquante");
    size += b.size;
    if (size > MAX || b.size > PHOTO)
      throw Error("Volume trop important pour cet export");
    await z.add("photos/" + id + ".jpg", new BlobReader(b));
  }
  const blob = await z.close();
  if (blob.size > MAX) throw Error("Archive trop volumineuse");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Gnouf-" + new Date().toISOString().slice(0, 10) + ".zip";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return { size: blob.size, parts: 1 };
}

export type RecoveryPoint = {
  id: string;
  at: number;
  label: string;
  data: Data;
  ids: string[];
  size: number;
};
export const PROGRESSION_POINT = "before-progression-v2";
function upgradedState(raw: Data) {
  const now = Date.now();
  return {
    ...migrate(raw),
    revision: (raw.revision ?? 0) + 1,
    changed: now,
    since: raw.since || now,
  };
}
export async function progressionPoint(raw: Data) {
  const table = db.table<RecoveryPoint>("snapshots");
  if (await table.get(PROGRESSION_POINT)) return;
  const value = raw as any;
  const refs = new Set<string>();
  const collect = (x: any) => {
    if (!x) return;
    for (const id of x.photos ?? []) refs.add(id);
    if (x.cover) refs.add(x.cover);
  };
  for (const x of [
    ...(value.visits ?? []),
    ...(value.quests ?? []),
    ...(value.places ?? []),
  ])
    collect(x);
  for (const x of value.trash ?? []) collect(x.visit);
  for (const x of value.drafts ?? []) {
    collect(x.visit);
    collect(x.quest);
  }
  for (const id of refs)
    if (!(await images.get(id)))
      throw Error(
        "Migration interrompue : une photo historique est absente. Données conservées.",
      );
  const metadata = JSON.stringify(raw);
  await table.put({
    id: PROGRESSION_POINT,
    at: Date.now(),
    label: "Avant les règles de progression 2",
    data: JSON.parse(metadata),
    ids: [...refs],
    size: new Blob([metadata]).size,
  });
}
// Doit être appelé dans la même transaction que le remplacement de l’état.
export async function snapshotBefore(d: Data, label: string) {
  const table = db.table<RecoveryPoint>("snapshots");
  if ((await table.filter((p) => p.id !== PROGRESSION_POINT).count()) >= 3)
    throw Error(
      "Trois points de récupération sont déjà conservés. Exporte-les ou libère-en un dans les réglages avant de restaurer.",
    );
  const metadata = JSON.stringify(d);
  if (new Blob([metadata]).size > 12 * 1024 ** 2)
    throw Error(
      "Point de récupération trop volumineux. Exporte une sauvegarde avant de restaurer.",
    );
  const photos = ids(d);
  for (const id of photos)
    if (!(await images.get(id)))
      throw Error("Photo actuelle absente : restauration annulée");
  await table.put({
    id: crypto.randomUUID(),
    at: Date.now(),
    label,
    data: JSON.parse(metadata),
    ids: photos,
    size: new Blob([metadata]).size,
  });
}
