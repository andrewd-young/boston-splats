import {
  random,
  deck,
  indexSite,
  tileKey,
  tileSize,
  type Site,
  type Wall,
  type Span,
  type Point,
} from "./geography.ts";
import type { Check } from "./parks.ts";

export type Sidewalk = { x: number; z: number; angle: number; depth: number };
export type Cable = { a: Point; b: Point; drop: boolean };

export function populateStreets(
  rows: string[][],
  sites: Site[],
  rules: string[][],
  spans: Span[],
  bounds: number[],
  onGrass: Check,
  onSurface: (x: number, z: number) => boolean,
  blocked: (x: number, z: number) => boolean | undefined,
  crossing?: (x: number, z: number) => boolean,
  reserved?: Set<string>,
  walls: Wall[] = [],
  onRoad?: Check,
) {
  const records = (key: string) =>
    rules.filter(([k]) => k === key).map(([, ...args]) => args.map(Number));
  // Estimated occupancy on each side of a SAM segment, in survey direction.
  const curbFill = new Map<string, number>();
  for (const [segment, left, right] of records("curbFill")) {
    curbFill.set(segment + ":-1", left);
    curbFill.set(segment + ":1", right);
  }
  const [fill, inset, alleyFill] = records("parking")[0] ?? [0, 0, 0],
    // A car centred within half its length of a lot entrance would block it.
    gaps = [
      ...records("gap"),
      ...rows.flatMap(([k, x, z, half]) => (k === "mouth" ? [[+x, +z, +half + 2.4]] : [])),
    ];
  const infill = records("infill")[0] ?? [Infinity, 0, 0];
  const avenueInfill = records("avenueInfill")[0] ?? infill;
  const avenues = records("avenue");
  const [chance = 0] = records("curb")[0] ?? [];
  const sidewalks: Sidewalk[] = [],
    cables: Cable[] = [];
  const cells = new Map<string, Site[]>();
  function add(s: Site) {
    sites.push(s);
    indexSite(cells, s);
  }
  for (const s of sites) indexSite(cells, s);
  // Classify each curb by storefronts that actually face it. Sample long
  // facades too, without a full wall scan per parking slot.
  const shops = new Map<string, [number, number, number, number][]>();
  for (const { a, b, base, shop, rear, kind } of walls) {
    if (base || rear || (!shop && kind !== "commercial")) continue;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz);
    const count = Math.ceil(length / 6);
    for (let i = 0; i < count; i++) {
      const x = a[0] + (dx * (i + 0.5)) / count,
        z = a[1] + (dz * (i + 0.5)) / count;
      const key = tileKey(x + (dz * 7) / length, z - (dx * 7) / length);
      if (!shops.has(key)) shops.set(key, []);
      shops.get(key)!.push([x, z, dz / length, -dx / length]);
    }
  }
  function retail(x: number, z: number, nx: number, nz: number) {
    for (let u = -12; u <= 12 + tileSize; u += tileSize)
      for (let v = -12; v <= 12 + tileSize; v += tileSize) {
        if (
          shops.get(tileKey(x + u, z + v))?.some(([a, b, fx, fz]) => {
            const d = (a - x) * nx + (b - z) * nz;
            return (
              fx * nx + fz * nz < -0.7 &&
              d > 1.8 &&
              d < 14 &&
              Math.abs((a - x) * nz - (b - z) * nx) < 6
            );
          })
        )
          return true;
      }
    return false;
  }
  function clear(x: number, z: number, r: number, kind?: string) {
    if (blocked(x, z) || deck(spans, x, z) !== undefined) return false;
    for (const a of [-tileSize, 0, tileSize])
      for (const b of [-tileSize, 0, tileSize]) {
        if (
          cells
            .get(tileKey(x + a, z + b))
            ?.some((s) => (!kind || kind === s.kind) && (s.x - x) ** 2 + (s.z - z) ** 2 < r * r)
        )
          return false;
      }
    return true;
  }
  function park(id: string, x: number, z: number, angle: number, bay: boolean) {
    if (x < bounds[0] + 2.7 || x > bounds[2] - 2.7 || z < bounds[1] + 2.7 || z > bounds[3] - 2.7)
      return;
    const curb = id.slice(0, id.lastIndexOf(":"));
    const occupancy = bay
      ? alleyFill
      : (curbFill.get(curb) ?? fill * (0.82 + 0.36 * random("occupancy:" + curb)()));
    if (
      !occupancy ||
      !onSurface(x, z) ||
      crossing?.(x, z) ||
      random("parking:" + id)() > occupancy ||
      !clear(x, z, bay ? 2.66 : 5.3, "car") ||
      !clear(x, z, 5.4, "hydrant") ||
      gaps.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)
    )
      return;
    add({ kind: "car", x, z, angle, radius: 0 });
  }
  const poles = new Set<string>();
  const gapsites: string[][] = [];
  for (const [kind, id, ...fields] of rows) {
    if (kind === "gapsite") {
      gapsites.push([id, ...fields]);
      continue;
    }
    if (kind === "wire" || kind === "drop") {
      const [x, z, u, v] = [id, ...fields].map(Number);
      cables.push({ a: [x, z], b: [u, v], drop: kind === "drop" });
    } else if (kind === "pole") {
      const [x, z] = fields.map(Number);
      if (onSurface(x, z)) continue;
      poles.add([x, z].join());
      add({ kind, x, z, angle: +id, radius: 0 });
    } else if (kind === "bay") {
      const [angle, count, x, z] = fields.map(Number);
      const reverse = count === 2 && random("reverse:" + id)() < 0.61;
      park(id, x, z, angle + (reverse ? Math.PI : 0), true);
    } else if (kind === "curb") {
      const [yaw, side, flow, clearance, px, pz] = fields.map(Number);
      const nx = -side * Math.cos(yaw),
        nz = -side * Math.sin(yaw);
      // Shift the slot with the trimmed curb, preserving its building-side limit.
      let shift = 0;
      if (onRoad && !onRoad(px, pz) && onRoad(px - nx * 1.1, pz - nz * 1.1)) {
        let far = 1.1;
        for (let k = 0; k < 8; k++) {
          const d = (shift + far) * 0.5;
          if (onRoad(px - nx * d, pz - nz * d)) far = d;
          else shift = d;
        }
      }
      const x = px - nx * shift,
        z = pz - nz * shift,
        depth = clearance + shift;
      const segment = id.slice(0, id.indexOf(":")).replace(/^fw/, "");
      const payable = !reserved?.has(segment + ":" + side);
      if (payable)
        park(id, x - nx * inset, z - nz * inset, yaw + ((flow || side) < 0 ? Math.PI : 0), false);
      if (depth < 1.2) continue;
      const angle = Math.atan2(nx, -nz);
      // Match the slot's tangent as well as its distance to a configured
      // curb, so crossings keep the side street's planting interval.
      const along =
        Math.abs(nx) > 0.94 &&
        avenues.some(([axis, width]) => Math.abs(x - axis - width * nx) < 1.2);
      const [gap, setback, radius, treeChance = 0.44] = along ? avenueInfill : infill;
      const u = x + nx * setback,
        v = z + nz * setback;
      if (onGrass(u, v) || onSurface(u, v)) continue;
      sidewalks.push({ x, z, angle, depth });
      if (crossing?.(x, z)) continue;
      const rand = random("sidewalk:" + id);
      const commercial = depth >= 2.8 && retail(x, z, nx, nz);
      if (payable && depth >= 2.8) {
        // Reuse an adjacent lamp standard before adding another post.
        for (const lamp of cells.get(tileKey(u, v)) ?? []) {
          if (
            lamp.kind !== "lamp" ||
            lamp.parkingYaw !== undefined ||
            Math.hypot(lamp.x - u, lamp.z - v) > 3.6
          )
            continue;
          if (random("permit:" + lamp.x + "," + lamp.z)() < 0.62) lamp.parkingYaw = angle;
        }
      }
      if (
        radius > 0 &&
        depth >= 3.6 &&
        rand() < treeChance &&
        clear(u, v, 1.85) &&
        clear(u, v, gap, "tree")
      )
        add({ kind: "tree", x: u, z: v, radius });
      else if (depth >= 2.8 && rand() < chance * (commercial ? 1.95 : 1)) {
        const a = x + nx * 0.52,
          b = z + nz * 0.52;
        if (!onSurface(a, b) && !onGrass(a, b) && clear(a, b, 1.8)) {
          const kind = (
            commercial && payable
              ? ["meter", "hydrant", "meter", "rack"]
              : ["post", "hydrant", "post", "rack"]
          )[Math.floor(rand() * 4)];
          if (
            (kind === "hydrant" || kind === "rack") &&
            !clear(a, b, kind === "hydrant" ? 12 : 5, kind)
          )
            continue;
          add({ kind, x: a, z: b, radius: 0, angle: Math.PI / 2 - angle });
        }
      }
    }
  }
  for (const [id, away, ...args] of gapsites) {
    // Older snapshots have only coordinates and no surveyed lane tangent.
    const [x, z] = args.slice(-2).map(Number);
    const yaw = args.length === 3 ? Number(args[0]) : undefined;
    if (!clear(x, z, 1.58) || onGrass(x, z) || onSurface(x, z)) continue;
    const rand = random("access:" + id);
    if (+away && rand() < 0.39 && clear(x, z, 12, "tree"))
      add({ kind: "tree", x, z, radius: 2.35 + 1.16 * rand() });
    else if (yaw !== undefined && +away && rand() < 0.54 && clear(x, z, 1.9)) {
      const angle = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      if (
        [-1, 1].every((s) => !onSurface(x + s * dx, z + s * dz) && !blocked(x + s * dx, z + s * dz))
      )
        add({ kind: "stockade", x, z, angle, radius: 1 });
    } else if (rand() < 0.24 && clear(x, z, 12, "bin")) add({ kind: "bin", x, z, radius: 0 });
  }
  // Large divided streets do not produce parking slots. Fill the two
  // outer walks only after indexing inventory and ordinary curb fixtures.
  function place(site: Site, spacing = 6) {
    const { x, z, angle = 0, kind } = site;
    const tree = kind === "tree",
      lamp = kind === "globe";
    if (
      x < bounds[0] ||
      x > bounds[2] ||
      z < bounds[1] ||
      z > bounds[3] ||
      (kind !== "pedestrianSignal" && crossing?.(x, z)) ||
      !clear(x, z, tree ? 2.6 : 1.65) ||
      (kind === "signal" &&
        (!clear(x, z, 12, "signal") || !clear(x, z, 4, "tree") || !clear(x, z, 10, "junction"))) ||
      (tree && (!clear(x, z, spacing, "tree") || !clear(x, z, 5.5, "signal"))) ||
      (lamp && (!clear(x, z, 16, "globe") || !clear(x, z, 16, "lamp")))
    )
      return false;
    // Check the pit corners and preserve a walk behind the fixture.
    const dx = Math.sin(angle),
      dz = Math.cos(angle),
      r = tree ? 0.75 : 0.32;
    for (const u of [0, r, -r, -r - 1.45])
      for (const d of [-r, 0, r]) {
        const a = x + dx * u + dz * d,
          b = z + dz * u - dx * d;
        if (onSurface(a, b) || blocked(a, b) || onGrass(a, b)) return false;
      }
    add(site);
    return true;
  }
  return {
    place,
    sidewalks,
    cables: cables.filter(({ a, b, drop }) => poles.has(a.join()) && (drop || poles.has(b.join()))),
  };
}
