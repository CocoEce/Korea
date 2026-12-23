import test from "node:test";
import assert from "node:assert/strict";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
import {
  readGnoufArchives,
  downloadArchive,
  parseMapsCSV,
} from "../export-reader.mjs";
test("Archive Google simulée : seulement Gnouf, notes et CID, aucun centre de carte inventé", async () => {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await zip.add(
    "Saved/Gnouf.csv",
    new TextReader(
      'Title,URL,Note\nFictif,"https://www.google.com/maps?cid=1&x=@36,127",Personnel',
    ),
  );
  await zip.add("Saved/Autre.csv", new TextReader("private-other-list"));
  const data = await zip.close();
  const result = await readGnoufArchives(
    ["https://storage.googleapis.com/fake"],
    async () => new Response(data),
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].cid, "1");
  assert.equal(result[0].sourceNote, "Personnel");
  assert.equal(result[0].coordinates, undefined);
});
test("Pas de Gnouf ou identité faible : refus sans produire une liste vide", async () => {
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await zip.add("Saved/Autre.csv", new TextReader("Title,URL"));
  const data = await zip.close();
  await assert.rejects(
    readGnoufArchives(
      ["https://storage.googleapis.com/fake"],
      async () => new Response(data),
    ),
    /GNOUF_LIST_MISSING/,
  );
  assert.throws(
    () => parseMapsCSV("Title,URL\nFictif,https://www.google.com/maps?q=Seoul"),
    /IDENTITY/,
  );
});
test("Téléchargement : domaines hors Google, redirection locale et échec réseau bloqués", async () => {
  let calls = 0;
  await assert.rejects(
    downloadArchive("http://localhost:8765/private", async () => {
      calls++;
    }),
    /HOST_REJECTED/,
  );
  assert.equal(calls, 0);
  await assert.rejects(
    downloadArchive(
      "https://storage.googleapis.com/fake",
      async () =>
        new Response(null, {
          status: 302,
          headers: { Location: "http://169.254.169.254/" },
        }),
    ),
    /HOST_REJECTED/,
  );
  await assert.rejects(
    downloadArchive(
      "https://storage.googleapis.com/fake",
      async () => new Response("no", { status: 500 }),
    ),
    /DOWNLOAD_FAILED/,
  );
});
