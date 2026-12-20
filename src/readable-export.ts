import { ids, image } from "./store";
import type { Data } from "./model";
import { readableFiles } from "./export-data";
export { readableFiles, csv } from "./export-data";
export async function exportReadable(d: Data) {
  const { ZipWriter, BlobWriter, TextReader, BlobReader } =
    await import("@zip.js/zip.js");
  const z = new ZipWriter(new BlobWriter("application/zip"), {
    level: 0,
    useWebWorkers: false,
  });
  let size = 0;
  for (const [name, text] of Object.entries(readableFiles(d))) {
    size += new Blob([text]).size;
    await z.add(name, new TextReader(text));
  }
  for (const id of ids(d)) {
    const b = await image(id);
    if (!b) throw Error("Photo manquante");
    size += b.size;
    if (size > 512 * 1024 ** 2)
      throw Error(
        "Export de consultation supérieur à 512 Mio. Utilise une sauvegarde fractionnée.",
      );
    await z.add("photos/" + id + ".jpg", new BlobReader(b));
  }
  const blob = await z.close(),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = "Gnouf-carnet-lisible.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
  return { size: blob.size, parts: 1 };
}
export function exportRecord(
  d: Data,
  type: Data["exports"][number]["type"],
  result: { size: number; parts: number },
) {
  return {
    ...d,
    backup: Date.now(),
    since: 0,
    exports: [
      {
        id: crypto.randomUUID(),
        at: Date.now(),
        type,
        size: result.size,
        parts: result.parts,
        visits: d.visits.length,
        photos: ids(d).length,
      },
      ...d.exports,
    ].slice(0, 30),
  };
}
