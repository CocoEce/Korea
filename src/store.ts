import Dexie from "dexie";
import { type FileEntry } from "@zip.js/zip.js";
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
const db = new Dexie("gnouf-" + location.pathname.replace(/index\.html$/, ""));
db.version(1).stores({ app: "", images: "" });
db.version(2)
  .stores({ app: "", images: "" })
  .upgrade(async (tx) => {
    const previous = await tx.table("app").get("main");
    if (previous) await tx.table("app").put(migrate(previous), "main");
  });
const app = db.table<Data, string>("app"),
  images = db.table<Blob | ArrayBuffer, string>("images");
export async function image(id: string) {
  const b = await images.get(id);
  return b instanceof ArrayBuffer ? new Blob([b], { type: "image/jpeg" }) : b;
}
export async function load() {
  let d = migrate((await app.get("main")) || blank());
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
const ids = (d: Data) => [
  ...new Set([
    ...d.visits.flatMap((v) => v.photos),
    ...d.drafts.flatMap((x) => x.visit?.photos ?? []),
  ]),
];
export async function persist(
  prev: Data,
  d: Data,
  added = new Map<string, Blob>(),
  replace = false,
) {
  d.revision = prev.revision + 1;
  State.parse(d);
  const keep = new Set(ids(d));
  await db.transaction("rw", app, images, async () => {
    const actual = await app.get("main");
    if (
      (actual?.revision ?? 0) !== prev.revision ||
      (actual && actual.changed !== prev.changed)
    )
      throw Error("Une autre fenêtre a modifié la liste. Recharge cette page.");
    if (replace && [...keep].some((k) => !added.has(k)))
      throw Error("Photo absente");
    if (replace) await images.clear();
    else await images.bulkDelete(ids(prev).filter((i) => !keep.has(i)));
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
    throw Error(
      "Archive trop grande. Sauvegarde fractionnée non prise en charge.",
    );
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
}
export async function read(file: File, current: Data) {
  if (file.size > MAX) throw Error("ZIP supérieur à 512 Mio");
  const { BlobReader, BlobWriter, ZipReader } = await import("@zip.js/zip.js");
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    const entries = new Map<string, FileEntry>();
    let size = 0,
      count = 0;
    for await (const e of reader.getEntriesGenerator()) {
      if (++count > COUNT + 2) throw Error("Trop de fichiers");
      if (e.directory && e.filename === "photos/") continue;
      const meta = e.filename === "gnouf.json";
      if (
        e.directory ||
        entries.has(e.filename) ||
        e.encrypted ||
        e.compressionMethod !== 0 ||
        e.compressedSize !== e.uncompressedSize ||
        e.uncompressedSize > (meta ? META : PHOTO) ||
        (!meta && !/^photos\/[\w-]{1,128}\.jpg$/.test(e.filename)) ||
        (size += e.uncompressedSize) > MAX
      )
        throw Error("Entrée ZIP invalide");
      entries.set(e.filename, e);
    }
    async function extract(name: string) {
      const e = entries.get(name);
      if (!e) throw Error("Archive incomplète");
      return await e.getData(new BlobWriter("image/jpeg"), {
        checkSignature: true,
      });
    }
    const data = ledger(
      migrate(JSON.parse(await (await extract("gnouf.json")).text())),
    );
    if (entries.size !== ids(data).length + 1) throw Error("Fichiers en trop");
    const blobs = new Map<string, Blob>();
    for (const id of ids(data)) {
      const b = await extract("photos/" + id + ".jpg");
      const im = new Image(),
        url = URL.createObjectURL(b);
      try {
        im.src = url;
        await im.decode();
        if (im.width > 1440 || im.height > 1440)
          throw Error("Image trop grande");
      } finally {
        im.removeAttribute("src");
        URL.revokeObjectURL(url);
      }
      blobs.set(id, b);
    }
    // Seul le catalogue déjà installé fait autorité. Garder les anciennes fiches pour les souvenirs.
    const currentItems = current.quests.filter((q) => !q.mine && !q.archived);
    const d = merge(
      { ...data, version: 0 },
      { version: current.version, items: currentItems },
    );
    return { d, blobs };
  } finally {
    await reader.close();
  }
}
