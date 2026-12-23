import { readFileSync } from "node:fs";
import { profile } from "../src/neighborhoods/profile.ts";
import { district } from "../src/generation/district.ts";
const read = (...names: string[]) =>
  names.map((name) => readFileSync("data/" + name + ".txt", "utf8")).join("\n");
export const map = district(
  {
    details: read("details"),
    sidewalks: read("sidewalks"),
    identities: read("identity"),
    blocks: read("blocks", "fenway/blocks", "fenway/fens-blocks"),
    lots: read("lots", "back-bay/air-rights", "fenway/lots", "fenway/fens-lots"),
    lanes: read("lanes"),
    streets: read("district", "fenway/streets", "fenway/fens"),
    fixtures: read("back-bay/fixtures", "back-bay/crosswalks", "fenway/plaza", "fenway/crosswalks"),
    trees: read("trees"),
    core: read("square-ids"),
    skyline: read("cambridge"),
    river: read("waterfront"),
  },
  profile,
);
