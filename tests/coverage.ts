import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { map } from "./city.ts";
import { floorCount } from "../src/generation/forecourt.ts";
import type { Wall } from "../src/generation/geography.ts";

const rows = readFileSync("data/details.txt", "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split(" "));
const buildings = rows.filter(([kind]) => kind === "building");
const count = (predicate: (w: Wall) => boolean) =>
  new Set(map.facades.filter(predicate).map((w) => w.id)).size;
const trees = map.sites.filter((s) => s.kind === "tree" && s.mapped);
const fixtures = rows.filter(([kind]) => kind === "fixture");
const report = {
  trees: {
    matched: rows.filter(([k]) => k === "tree").length,
    excludedByStatus: rows.filter(([k, , , group]) => k === "tree" && group === "empty").length,
    placed: trees.length,
    withGenus: trees.filter((t) => t.species).length,
    withDiameter: trees.filter((t) => t.trunkRadius).length,
  },
  fixtures: Object.fromEntries(
    [...new Set(fixtures.map((r) => r[3]))].sort().map((kind) => [
      kind,
      {
        candidates: fixtures.filter((r) => r[3] === kind).length,
        placed: map.sites.filter(
          (s) => s.mapped && (s.kind === kind || (kind === "globe" && s.kind === "lamp")),
        ).length,
      },
    ]),
  ),
  buildings: {
    assessments: readFileSync("data/identity.txt", "utf8").trim().split("\n").length,
    rowPosition: count((w) => !!w.identity?.row),
    trade: count((w) => !!w.identity?.trade),
    additionalStorefronts: count((w) => !!w.identity?.trade && w.kind === "brick" && !!w.shop),
    entrances: {
      candidates: buildings.filter((r) => r[4] !== "-").length,
      aligned: count((w) => w.entryAt !== undefined),
    },
    floors: {
      candidates: buildings.filter((r) => +r[2] > 0).length,
      consistentWithHeight: count(
        (w) =>
          !w.base &&
          !!w.identity?.levels &&
          floorCount(w, w.style ?? map.profile.frontage) === w.identity.levels,
      ),
    },
    numbers: {
      candidates: buildings.filter((r) => +r[3] > 0).length,
      assignedToEntry: count((w) => !!w.entry && !!w.identity?.number),
    },
    labels: {
      candidates: rows.filter(([k]) => k === "label").length,
      available: map.buildingLabels.length,
    },
  },
};
mkdirSync("target", { recursive: true });
const json = JSON.stringify(report, null, 2) + "\n";
writeFileSync("target/coverage.json", json);
console.log(json);
