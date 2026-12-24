import { continuesWall } from "./architecture.ts";
import clip, { type MultiPolygon } from "polygon-clipping";
import { grade, surfaceTest, contains, type Lot, type Wall } from "./geography.ts";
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
    if ("ids" in area) {
      const buildings = new Set(area.ids);
      const shape: MultiPolygon = roofs
        .filter((lot) => buildings.has(lot.id))
        .map((lot) => [lot.ring]);
      if (!shape.length) throw new Error("Unresolved section " + section.id);
      return { ...section, shape, buildings };
    }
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
  // Keep every fragment and the roof on one horizontal plane. Use the
  // street entrance as the floor reference, including on steep returns.
  const levelWalls = walls.filter((w) => w.style?.levelFloors);
  if (levelWalls.length) {
    const levels = new Map<string, number>();
    for (const w of levelWalls)
      if (w.entry || !levels.has(w.id))
        levels.set(w.id, grade((w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2));
    for (const lot of roofs) if (levels.has(lot.id)) lot.datum = levels.get(lot.id);
    for (const w of walls) if (levels.has(w.id)) w.datum = levels.get(w.id);
  }
  for (const { podium } of landmarks) {
    if (!podium) continue;
    for (const w of walls)
      if (w.top < podium.buildings[w.id])
        w.style = { ...profile.frontage, draw: podium.draw, courts: undefined };
  }
  for (const w of walls) {
    const style = w.style;
    if (!style?.draw && w.kind !== "brick" && w.kind !== "shop") continue;
    if (style?.draw) w.kind = "custom";
    if (style?.facade === "stone") w.kind = "stone";
    else if (style?.facade === "commercial" && w.street && !w.rear && !w.base) {
      // A short return exposed by curb clipping cannot fit a shopfront.
      if (w.top > 3 && Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 3) w.kind = "commercial";
      else if (!style.draw) w.kind = "brick";
    }
  }
  const lawns = sections.flatMap((s) =>
    s.lawnCare === undefined
      ? []
      : [{ shape: s.shape, care: s.lawnCare, inside: surfaceTest(s.shape) }],
  );
  const infill = sections.flatMap((s) => (s.lawnInfill ? s.shape : []));
  const treeRules = sections.reverse().filter((section) => section.parkTrees !== undefined);
  const lawnCareAt = (x: number, z: number) => {
    for (let i = lawns.length - 1; i >= 0; i--) if (lawns[i].inside(x, z)) return lawns[i].care;
    return profile.lawnCare ?? 0.5;
  };
  const planting = sections.filter((s) => s.treeMix);
  const borders = sections.filter((s) => s.defaults?.planting || s.frontage?.planting);
  const borderAt = (x: number, z: number) => {
    const section = borders.find((s) => contains(s.shape, x, z));
    return section?.frontage?.planting ?? section?.defaults?.planting ?? profile.frontage.planting;
  };
  const mixAt = (x: number, z: number) => planting.find((s) => contains(s.shape, x, z))?.treeMix;
  const allowParkTree = (x: number, z: number) =>
    treeRules.find((s) => contains(s.shape, x, z))?.parkTrees ?? true;
  const facades = walls.filter((w) => !replaced(w));
  // Roof imports split long straight edges. Keep a single tenant across
  // contiguous pieces of a storefront when the district requests it.
  for (let i = 1; i < facades.length; i++) {
    const a = facades[i - 1],
      b = facades[i];
    if (
      !a.style?.joinFronts ||
      !b.style?.joinFronts ||
      a.kind !== "commercial" ||
      !continuesWall(a, b)
    )
      continue;
    facades.splice(i - 1, 2, { ...a, b: b.b, entry: a.entry || b.entry });
    i--;
  }
  return {
    lawns,
    lawnCareAt,
    borderAt,
    mixAt,
    infill,
    allowParkTree,
    landmarks,
    replaced,
    paving,
    facades,
  };
}
