import { readFileSync } from "node:fs";
import { profile } from "../src/neighborhoods/profile.ts";
import { district } from "../src/generation/district.ts";
const read = (...names: string[]) =>
  names.map((name) => readFileSync("data/" + name + ".txt", "utf8")).join("\n");
export const city = (crowns = read("crowns"), paving = read("lots-paving")) =>
  district(
    {
      details: read("details"),
      sidewalks: read("sidewalks"),
      identities: read("identity", "mission-hill/identity"),
      blocks: read(
        "blocks",
        "fenway/blocks",
        "fenway/fens-blocks",
        "lansdowne/blocks",
        "mission-hill/blocks",
      ),
      lots: read(
        "lots",
        "back-bay/air-rights",
        "fenway/lots",
        "fenway/fens-lots",
        "lansdowne/lots",
        "mission-hill/lots",
      ),
      lanes: read("lanes", "mission-hill/lanes"),
      streets:
        read(
          "district",
          "fenway/streets",
          "fenway/fens",
          "lansdowne/streets",
          "mission-hill/streets",
        ) +
        "\n" +
        paving,
      fixtures: read(
        "back-bay/fixtures",
        "back-bay/crosswalks",
        "fenway/plaza",
        "fenway/crosswalks",
        "lansdowne/crosswalks",
        "mission-hill/crosswalks",
      ),
      trees: read("trees"),
      crowns,
      core: read("square-ids"),
      skyline: read("cambridge"),
      river: read("waterfront"),
    },
    profile,
  );
