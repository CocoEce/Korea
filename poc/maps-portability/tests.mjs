import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  csvRows,
  parseCollection,
  placeFromURL,
  simulateSync,
} from "./analyze.mjs";
import { Runtime, SCOPE, CALLBACK } from "./runtime.mjs";

const csv =
  'Description fictive\r\n\r\nTitle,Note,URL,Tags,Comment\r\n"Café, fictif","Une note\nmultiligne",https://www.google.com/maps?cid=42,,\r\nAutre nom,,https://www.google.com/maps?cid=42&utm_source=test,,\r\nLien web,,https://example.com/,,\r\n';
test("CSV officiel : description, lignes citées, accents et exclusion des liens hors Maps", () => {
  const c = parseCollection("Takeout/Saved/Liste fictive.csv", csv);
  assert.equal(c.name, "Liste fictive");
  assert.equal(c.records.length, 2);
  assert.equal(c.nonMap, 1);
  assert.equal(c.records[0].name, "Café, fictif");
  assert.equal(c.records[0].note, "Une note\nmultiligne");
  assert.equal(csvRows(csv).length, 6);
  assert.throws(() => csvRows('"incorrect'), /CSV_QUOTES/);
});
test("Identifiants extraits sans requête Maps ; centre de carte distinct des coordonnées du lieu", () => {
  assert.equal(
    placeFromURL(
      "https://www.google.com/maps/place/X/data=!4m2!3m1!1s0xabc:0x2a",
    ).cid,
    "42",
  );
  assert.equal(
    placeFromURL(
      "https://www.google.com/maps/search/?api=1&query_place_id=ChIJfictif",
    ).placeId,
    "ChIJfictif",
  );
  const p = placeFromURL(
    "https://www.google.com/maps/place/X/@37,127,15z/data=!3d38.5!4d128.5",
  );
  assert.deepEqual([p.lat, p.lng], [38.5, 128.5]);
  assert.deepEqual(p.viewport, { lat: 37, lng: 127 });
  assert.equal(
    placeFromURL("https://www.google.com/maps/@37,127,15z").lat,
    null,
  );
  assert.equal(placeFromURL("https://maps.app.goo.gl/fictif").strong, false);
  assert.equal(
    placeFromURL("https://www.google.evil.example/maps?cid=42"),
    null,
  );
});
test("Comptage unique, répétition, suppression/réapparition et sélection d’une autre liste sans doubler les XP simulés", () => {
  const c = parseCollection("Saved/A.csv", csv);
  const one = simulateSync(null, c, 1);
  assert.equal(one.result.unique, 1);
  assert.equal(one.result.duplicates, 1);
  assert.equal(one.result.simulatedXP, 5);
  const two = simulateSync(one.state, c, 2);
  assert.equal(two.result.newPlaces, 0);
  assert.equal(two.result.newSimulatedXP, 0);
  const other = simulateSync(two.state, { ...c, id: "another-list" }, 3);
  assert.equal(other.result.newSimulatedXP, 0);
  const empty = simulateSync(other.state, { ...c, records: [] }, 4);
  assert.equal(empty.result.simulatedXP, 5);
  assert.equal(empty.result.removed, 1);
  const back = simulateSync(empty.state, c, 5);
  assert.equal(back.result.newSimulatedXP, 0);
});
test("Nouveau lieu réel dans un second snapshot et liens courts non crédités", () => {
  const c = parseCollection("Saved/A.csv", csv);
  const a = simulateSync(null, c, 1);
  c.records.push({
    ...placeFromURL("https://www.google.com/maps?cid=99"),
    name: "Lieu fictif",
  });
  c.records.push({
    ...placeFromURL("https://maps.app.goo.gl/fictif"),
    name: "Lien court fictif",
  });
  const b = simulateSync(a.state, c, 2);
  assert.equal(b.result.unique, 3);
  assert.equal(b.result.newPlaces, 2);
  assert.equal(b.result.ambiguous, 1);
  assert.equal(b.result.newSimulatedXP, 5);
});
test("OAuth : portée isolée et état à usage unique ; aucune création d’archive pendant la validation simulée", async () => {
  const r = new Runtime();
  r.state = { runs: [] };
  r.credentials = { client_id: "fixture-non-reel" };
  const url = new URL(r.authorizationURL());
  assert.equal(url.searchParams.get("scope"), SCOPE);
  assert.equal(url.searchParams.get("redirect_uri"), CALLBACK);
  assert.equal(url.searchParams.get("include_granted_scopes"), "false");
  r.tokenRequest = async () => ({
    scope: SCOPE,
    access_token: "fixture-non-reelle",
    expires_in: 3600,
  });
  r.saveTokens = async () => {};
  r.phase = async () => {};
  await assert.rejects(
    r.callback(new URLSearchParams({ state: "incorrect", code: "fictif" })),
    /OAUTH_STATE_INVALID/,
  );
  const p = new URLSearchParams({
    state: url.searchParams.get("state"),
    code: "fictif",
  });
  await r.callback(p);
  await assert.rejects(r.callback(p), /OAUTH_STATE_INVALID/);
});
test("Aucun nouvel export avant 24 h et pas de répétition automatique d’un accès ponctuel", async () => {
  const r = new Runtime();
  r.state = { runs: [], nextEligibleAt: Date.now() + 1000 };
  await assert.rejects(r.startExport(), /COOLDOWN_24_HOURS/);
  r.state = { runs: [{}], accessType: "ACCESS_TYPE_ONE_TIME" };
  await assert.rejects(r.startExport(), /NEW_CONSENT_REQUIRED_ONE_TIME_ACCESS/);
});
test("Diagnostic Google exploitable sans secrets, identifiants ni URL privée (réponse simulée)", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "gnouf-api-test-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const r = new Runtime(root);
  r.credentials = {
    client_id: "123456789-fixture",
    client_secret: "secret-fictif",
    project_id: "projet-fictif",
  };
  r.tokens = {
    access_token: "jeton-fictif",
    refresh_token: "refresh-fictif",
    expiresAt: Date.now() + 3600000,
  };
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(
        JSON.stringify({
          error: {
            status: "PERMISSION_DENIED",
            message:
              "projet-fictif 123456789 secret-fictif jeton-fictif refresh-fictif https://example.com/private contact@example.com",
            details: [
              {
                reason: "SERVICE_DISABLED",
                domain: "googleapis.com",
                metadata: { consumer: "confidentiel" },
              },
            ],
          },
        }),
        { status: 403 },
      ),
  );
  await assert.rejects(
    r.api("portabilityArchive:initiate", { resources: ["saved.collections"] }),
    /API_403_PERMISSION_DENIED_SERVICE_DISABLED/,
  );
  const saved = await fs.readFile(path.join(root, "api-error.json"), "utf8");
  for (const secret of [
    "projet-fictif",
    "123456789",
    "secret-fictif",
    "jeton-fictif",
    "refresh-fictif",
    "example.com",
    "confidentiel",
  ])
    assert.equal(saved.includes(secret), false);
  assert.equal(JSON.parse(saved).reasons[0].reason, "SERVICE_DISABLED");
});
