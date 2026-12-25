import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { city } from "./city.ts";
import { planPaving } from "../src/terrain/paving.ts";

// The district still needs cutbacks and landing points for placement.
// Surface classifications have already been resolved into the plan.
const sidewalks = readFileSync("data/sidewalks.txt", "utf8")
  .split("\n")
  .filter((row) => row.startsWith("landing ") || row.startsWith("cutroad "))
  .join("\n");
mkdirSync("target", { recursive: true });
writeFileSync("target/paving.json", JSON.stringify(planPaving(city())));
writeFileSync("target/curbs.txt", sidewalks);
