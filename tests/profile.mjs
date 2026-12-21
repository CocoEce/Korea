import test from "node:test";
import assert from "node:assert/strict";
import { seoulPeriod } from "../src/profile-config.ts";

test("Le décor suit les bornes 7 h / 19 h de Séoul, indépendamment du jour UTC", () => {
  for (const [instant, expected] of [
    ["2026-12-20T21:59:59Z", "night"], // 06:59:59 the next day in Seoul
    ["2026-12-20T22:00:00Z", "day"],
    ["2026-12-21T09:59:59Z", "day"],
    ["2026-12-21T10:00:00Z", "night"],
    ["2026-12-21T15:00:00Z", "night"], // Seoul midnight
  ])
    assert.equal(seoulPeriod(new Date(instant)), expected);
});
