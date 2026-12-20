import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { AVATARS } from "../src/avatar-config.ts";
import { IPHONE_ICONS, unlockedIcons } from "../src/iphone-icons.ts";

const unlock = (avatarId, level) => ({
  avatarId,
  level,
  at: 100,
  rules: "realizations-70-30-v1",
  source: "live",
  score: [1, 0, 0, 0],
  recent: [1, 0, 0, 0],
  historical: [1, 0, 0, 0],
});

test("Icônes finales : 21 PNG 512 × 512 et correspondance exacte avec les avatars", () => {
  assert.equal(IPHONE_ICONS.length, 21);
  assert.equal(new Set(IPHONE_ICONS.map((i) => i.avatarId)).size, 21);
  assert.deepEqual(
    IPHONE_ICONS.map((i) => i.avatarId).sort(),
    AVATARS.map((a) => a.id).sort(),
  );
  for (const icon of IPHONE_ICONS) {
    const avatar = AVATARS.find((a) => a.id === icon.avatarId);
    assert.equal(icon.name, avatar.name);
    assert.equal(icon.levelMin, avatar.levelMin);
    assert.equal(icon.category, avatar.category);
    assert.equal(icon.icon, "icons/" + icon.avatarId + ".png");
    const png = fs.readFileSync("public/" + icon.icon);
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.subarray(12, 16).toString(), "IHDR");
    assert.equal(png.readUInt32BE(16), 512);
    assert.equal(png.readUInt32BE(20), 512);
  }
  assert.ok(
    fs
      .readFileSync("src/icon-manifest.json")
      .equals(fs.readFileSync("public/icons.json")),
  );
});

test("Seuls Tourisgnouf et les choix persistés débloquent une icône, par avatarId", () => {
  assert.deepEqual(
    unlockedIcons([]).map((i) => i.avatarId),
    ["tourisgnouf"],
  );
  const choices = [
    unlock("level-11-vie-locale", 11),
    unlock("level-06-snack", 6),
  ];
  const before = JSON.stringify(choices);
  assert.deepEqual(
    unlockedIcons(choices).map((i) => i.name),
    ["Tourisgnouf", "Nutnut Z Flip", "Peperognouf"],
  );
  assert.equal(JSON.stringify(choices), before);
  assert.ok(
    !unlockedIcons(choices).some((i) => i.avatarId === "level-26-vie-locale"),
  );
});

test("Historique acquis conservé et entrées inconnues ou incohérentes ignorées", () => {
  const choices = [
    unlock("level-06-culture", 6),
    unlock("level-06-culture", 6),
    unlock("inconnu", 26),
    unlock("level-26-culture", 6),
  ];
  assert.deepEqual(
    unlockedIcons(choices).map((i) => i.avatarId),
    ["tourisgnouf", "level-06-culture"],
  );
});
