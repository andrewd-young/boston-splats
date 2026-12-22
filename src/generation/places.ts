import { assignSigns } from "./architecture.ts";
import clip, { type MultiPolygon } from "polygon-clipping";
import { contains, type Lot, type Wall } from "./geography.ts";
import type { Neighborhood } from "./neighborhood.ts";

// Resolve once, before planting or meshing. Keep source footprints for the map
// and collisions, including every part of a multi-roof landmark.
export function places(profile: Neighborhood, roofs: Lot[], walls: Wall[], plazas: MultiPolygon) {
  const ids = new Set<string>();
  const claim = (id: string) => {
    if (!id.trim() || ids.has(id)) throw new Error("Invalid or duplicate place ID " + id);
    ids.add(id);
  };
  const thresholds = new Map<string, number>();
  const replaced = ({ id, top }: Lot | Wall) => top > (thresholds.get(id) ?? Infinity);
  const landmarks = (profile.landmarks ?? []).map((spec) => {
    claim(spec.id);
    const [x, z] = spec.anchor;
    const [l, b, r, t] = profile.extent;
    if (!(x >= l && x <= r && z >= b && z <= t))
      throw new Error("Invalid landmark anchor " + spec.id);
    const lots = (spec.replace ?? []).flatMap((id) => {
      const threshold = spec.replaceAbove ?? -Infinity;
      const parts = roofs.filter((lot) => lot.id === id && lot.top > threshold);
      if (!parts.length || thresholds.has(id) || id === "mass")
        throw new Error("Unknown or conflicting landmark footprint " + id);
      thresholds.set(id, threshold);
      return parts;
    });
    return { ...spec, lots };
  });
  const sections = (profile.sections ?? []).map((section) => {
    claim(section.id);
    const { area } = section;
    const shape = Array.isArray(area) ? area : plazas.filter((p) => contains([p], ...area.plazaAt));
    if (!shape.length || (!Array.isArray(area) && shape.length !== 1))
      throw new Error("Unresolved section " + section.id);
    const buildings = section.wholeBuildings
      ? new Set(
          roofs
            .filter(({ ring }) => {
              let x = 0,
                z = 0;
              for (const [u, v] of ring) {
                x += u;
                z += v;
              }
              return contains(shape, x / ring.length, z / ring.length);
            })
            .map((lot) => lot.id),
        )
      : undefined;
    return { ...section, shape, buildings };
  });
  // Later sections win independently for each property.
  const paving: { brick: MultiPolygon; pavers: MultiPolygon } = { brick: [], pavers: [] };
  for (const { shape, buildings, paving: kind, defaults, frontage } of sections) {
    if (kind) {
      for (const key of ["brick", "pavers"] as const)
        paving[key] =
          key === kind ? clip.union(paving[key], shape) : clip.difference(paving[key], shape);
    }
    if (defaults || frontage)
      for (const w of walls)
        if (
          buildings
            ? buildings.has(w.id)
            : contains(shape, (w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2)
        )
          w.style = { ...(defaults ?? w.style ?? profile.frontage), ...frontage };
  }
  for (const { podium } of landmarks) {
    if (!podium) continue;
    for (const w of walls)
      if (w.top < podium.buildings[w.id])
        w.style = { ...profile.frontage, draw: podium.draw, courts: undefined };
  }
  for (const w of walls) {
    if (w.style?.draw) {
      w.kind = w.style.facade === "stone" ? "stone" : "custom";
      continue;
    }
    if (w.kind !== "brick" && w.kind !== "shop") continue;
    if (w.style?.facade === "stone") w.kind = "stone";
    else if (
      w.style?.facade === "commercial" &&
      w.street &&
      !w.rear &&
      !w.base &&
      w.top > 3 &&
      Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 3
    )
      w.kind = "commercial";
  }
  const treeRules = sections.reverse().filter((section) => section.parkTrees !== undefined);
  const planting = sections.filter((s) => s.treeMix);
  const mixAt = (x: number, z: number) => planting.find((s) => contains(s.shape, x, z))?.treeMix;
  const allowParkTree = (x: number, z: number) =>
    treeRules.find((s) => contains(s.shape, x, z))?.parkTrees ?? true;
  const facades = walls.filter((w) => !replaced(w));
  assignSigns(facades, profile.shopSigns);
  return { mixAt, allowParkTree, landmarks, replaced, paving, facades };
}
