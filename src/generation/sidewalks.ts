import clip, { type MultiPolygon, type Polygon } from "polygon-clipping";
import type { Point } from "./geography.ts";

// Counterclockwise road boundaries remain the only source of curb geometry.
// Subtract confirmed sidewalk encroachments before planning any street sites.
export function sidewalkInventory(rows: string[][]) {
  const layers: Record<string, MultiPolygon> = {};
  const landings: [number, number, number][] = [];
  let polygon: Polygon = [];
  for (const [kind, ...values] of rows) {
    if (kind === "landing") {
      landings.push([+values[0], +values[1], +values[2]]);
      continue;
    }
    const ring: Point[] = [];
    for (let i = 0; i < values.length; i += 2) ring.push([+values[i], +values[i + 1]]);
    if (kind === "swHole") polygon.push(ring);
    else {
      polygon = [ring];
      (layers[kind] ??= []).push(polygon);
    }
  }
  // Resolve shared edges once, including any overlaps from survey simplification.
  const brick = clip.union(layers.swBrick ?? []);
  const blocks = clip.difference(layers.swBlock ?? [], brick);
  const asphalt = clip.difference(layers.swAsphalt ?? [], brick, blocks);
  const known = clip.union(brick, blocks, asphalt, layers.swSlab ?? []);
  return { brick, blocks, asphalt, known, landings, cuts: layers.cutroad ?? [] };
}
