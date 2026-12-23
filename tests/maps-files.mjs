import test from "node:test";
import assert from "node:assert/strict";
import { csvMapsItems } from "../src/maps-files.ts";
import { clusterPoints } from "../src/maps-clusters.ts";
test("CSV issu du parseur POC : notes exactes, CID, champs absents et centre de carte exclu", () => {
  const rows = csvMapsItems(
    'Title,URL,Note,Comment\n"Lieu, fictif","https://www.google.com/maps?cid=1&x=@36,127","Note\nprivée",Commentaire',
  );
  assert.equal(rows[0].name, "Lieu, fictif");
  assert.equal(rows[0].sourceNote, "Note\nprivée\nCommentaire");
  assert.equal(rows[0].coordinates, undefined);
  assert.throws(
    () => csvMapsItems("Title,URL\nFictif,https://www.google.com/maps?q=Seoul"),
    /identité/,
  );
});
test("Les coordonnées explicites et zéro sont conservés sans géocodage", () => {
  const rows = csvMapsItems(
    "Title,URL,Latitude,Longitude\nFictif,https://www.google.com/maps?cid=1,0,0",
  );
  assert.deepEqual(rows[0].coordinates, { lat: 0, lng: 0, source: "csv" });
});
test("Regroupement par zoom : chaque point est conservé et les groupes se séparent", () => {
  const points = [
    { id: "a", name: "A", lat: 37.5, lng: 127 },
    { id: "b", name: "B", lat: 37.5001, lng: 127.0001 },
    { id: "c", name: "C", lat: 35, lng: 129 },
  ];
  const groups = clusterPoints(points, 7);
  assert.equal(groups.flat().length, 3);
  assert.ok(groups.some((g) => g.length === 2));
  assert.equal(clusterPoints(points, 22).length, 3);
});
