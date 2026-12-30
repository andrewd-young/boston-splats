import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import landmarks from "../data/mission-hill/landmarks.json" with { type: "json" };
import { streetTracks } from "../src/neighborhoods/huntington.ts";
import { profile as hill } from "../src/neighborhoods/mission-hill/profile.ts";
import { hillShops } from "../src/neighborhoods/mission-hill/shops.ts";
import { profile as city } from "../src/neighborhoods/profile.ts";

test("Mission Hill registers each authored landmark exactly once from the catalog", () => {
  // The shared rail generator owns tracks and reservation segments.
  const authored = hill.landmarks!.filter((l) => !l.transit && !streetTracks.includes(l));
  authored.push(hillShops(0).station);
  const entries = Object.values(landmarks);
  const ids = entries.map(({ identity }) => identity.id);
  assert.equal(new Set(ids).size, entries.length);
  assert.deepEqual(authored.map((l) => l.id).sort(), ids.sort());
  for (const { identity, origin } of entries) {
    const matches = city.landmarks!.filter((l) => l.id === identity.id);
    assert.equal(matches.length, 1, identity.id);
    const [live] = matches;
    assert.equal(live.name, identity.name);
    assert.deepEqual(live.replace, "replace" in identity ? identity.replace : undefined);
    assert.ok(origin.length === 2 && origin.every(Number.isFinite), identity.id);
    assert.ok(live.anchor.every(Number.isFinite), identity.id);
  }
});

test("Mission Hill landmark building references resolve to distinct City lots", () => {
  const lots = readFileSync(new URL("../data/mission-hill/lots.txt", import.meta.url), "utf8");
  const available = new Set(
    lots
      .trim()
      .split("\n")
      .map((row) => row.split(" ", 1)[0]),
  );
  const { office, signRoof, wings } = landmarks.brigham;
  const ids = Object.values(landmarks).flatMap(({ identity }) =>
    "replace" in identity ? identity.replace : [],
  );
  for (const id of [office, signRoof, ...wings, ...ids])
    assert.ok(available.delete(id), `Missing or repeated lot ${id}`);
});
