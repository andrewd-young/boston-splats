import { baysFor } from "./forecourt.ts";
import { grade, random, seed, type Lot, type Point, type Wall } from "./geography.ts";
import { doorHalf, type FrontageStyle, type Neighborhood, type Venue } from "./neighborhood.ts";

type Tenant = NonNullable<Neighborhood["shopTenants"]>[number];
export type Shop = Pick<Tenant, "canopy" | "merchandise" | "cafe"> & {
  outdoor?: "yes" | "no" | "-";
  format?: "counter" | "dining";
  panel?: number;
  tenant: number;
  independentEntry: boolean;
  depth: number;
  blade: boolean;
  striped: boolean;
};

export type Elevation = {
  form: "sash" | "paired" | "arched" | "stone" | "loft";
  first: number;
  count: number;
};

export function continuesWall(a: Wall, b: Wall) {
  if (
    a.id !== b.id ||
    a.kind !== b.kind ||
    a.top !== b.top ||
    a.base !== b.base ||
    a.b[0] !== b.a[0] ||
    a.b[1] !== b.a[1]
  )
    return false;
  const dx = a.b[0] - a.a[0],
    dz = a.b[1] - a.a[1],
    u = b.b[0] - b.a[0],
    v = b.b[1] - b.a[1];
  return dx * u + dz * v > 0 && Math.abs(dx * v - dz * u) <= 0.04 * Math.hypot(dx + u, dz + v);
}

function facadeForm(w: Wall, span: number): Elevation["form"] {
  const identity = w.identity;
  if (identity?.finish === "stone") return "stone";
  if (identity?.row === "middle") return "sash";
  if (identity?.row === "end") return "paired";
  if (identity?.year && identity.year < 1900 && identity.finish === "masonry") return "arched";
  if (identity?.year && identity.year >= 2005 && identity.finish !== "brick") return "loft";
  if (identity?.mansard && span >= 21) return "sash";
  if (identity?.era === "later" && identity.use === "office") return "loft";
  if (identity?.era === "later" && identity.use === "home") return "paired";
  if ((w.kind === "shop" && span >= 21) || (w.kind === "commercial" && w.top > 26)) return "loft";
  const roll = seed("elevation:" + w.id) % 10;
  if (roll < 3) return "paired";
  if (roll < 5 && w.top < 26) return "arched";
  return roll < 7 ? "stone" : "sash";
}

// An imported wall can be split at a roof break or every few metres
// for streaming. Keep the upper-storey rhythm across shop boundaries.
function elevations(walls: Wall[], defaults: FrontageStyle) {
  for (let i = 0; i < walls.length;) {
    const a = walls[i++];
    if (
      !a.street ||
      a.rear ||
      a.base ||
      a.top < 6 ||
      !["brick", "shop", "commercial"].includes(a.kind)
    )
      continue;
    const start = i - 1;
    let span = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
    while (i < walls.length) {
      const w = walls[i];
      if (!w.street || w.rear || !continuesWall(walls[i - 1], w)) break;
      span += Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      i++;
    }
    const form = facadeForm(a, span);
    let count = 0;
    for (let k = start; k < i; k++) {
      const w = walls[k];
      w.elevation = { form, first: count, count: 0 };
      count += baysFor(w, w.style ?? defaults, Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])).bays;
    }
    for (let k = start; k < i; k++) walls[k].elevation!.count = count;
  }
}

// Only the street-facing side of a mixed parcel receives retail. Check the
// wall normal as well as distance so a corner does not spill down the hill.
function retailSide(a: Point, b: Point, axis: Point[]) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    length = Math.hypot(dx, dz);
  let closest = 23,
    facing: boolean | undefined;
  for (let i = 1; i < axis.length; i++) {
    const [x, z] = axis[i - 1],
      u = axis[i][0] - x,
      v = axis[i][1] - z;
    const span = Math.hypot(u, v);
    if (!span) continue;
    const px = a[0] + dx / 2 - x,
      pz = a[1] + dz / 2 - z;
    const t = Math.max(0, Math.min(1, (px * u + pz * v) / (span * span)));
    const distance = Math.hypot(px - t * u, pz - t * v);
    if (distance >= closest) continue;
    closest = distance;
    facing = Math.abs(dx * u + dz * v) >= 0.87 * length * span && pz * dx - px * dz > 0;
  }
  return facing;
}

export function planFrontages(
  walls: Wall[],
  style: FrontageStyle,
  fixtures: string[][],
  clear: (x: number, z: number) => boolean,
  named: Neighborhood["shopTenants"] = [],
  evidence: string[][] = [],
  storefronts?: Neighborhood["storefronts"],
) {
  elevations(walls, style);
  // The atlas has four names per trade. Preserve the trade and change
  // only the name when the same sign would recur down the block.
  const tenants: Wall[][] = Array.from({ length: 16 }, () => []);
  const diners: Wall[][] = Array.from({ length: 4 }, () => []);
  // A restaurant point describes the tenant inside a roof, not its door.
  // Resolve to one nearby exposed wall, preferring an established shop row.
  const restaurants = new Map<Wall, Shop["outdoor"]>();
  const byRoof = new Map<string, Wall[]>();
  // Shops below apartments keep their mapped trade where rows open to the walk.
  const businesses = new Set<Wall>();
  for (const [kind, id] of evidence)
    if (kind === "restaurant" || kind === "business") byRoof.set(id, []);
  for (const w of walls) {
    if (
      w.street &&
      !w.base &&
      !w.rear &&
      !w.style?.draw &&
      ((w.style ?? style).courts || (w.style ?? style).counterPanels) &&
      (w.kind === "shop" || w.kind === "brick" || w.kind === "glass") &&
      w.top >= 3
    )
      byRoof.get(w.id)?.push(w);
  }
  for (const [kind, id, x, z, outdoor] of evidence) {
    const business = kind === "business";
    if (!business && kind !== "restaurant") continue;
    let best = 19,
      match: Wall | undefined;
    for (const w of byRoof.get(id)!) {
      const [a, b] = w.a,
        dx = w.b[0] - a,
        dz = w.b[1] - b,
        length = Math.hypot(dx, dz);
      if (length < 2.85 || length > 23 || restaurants.has(w) || businesses.has(w)) continue;
      if (!(business ? (w.style ?? style).counterPanels : (w.style ?? style).courts)) continue;
      const u = a + dx / 2,
        v = b + dz / 2;
      const open = outdoor === "yes" && clear(u + (4 * dz) / length, v - (4 * dx) / length);
      const score =
        Math.hypot(u - Number(x), v - Number(z)) +
        (w.kind === "shop" ? 0 : 3) +
        (length < 4.5 ? 2 : 0) -
        (open ? 3 : 0);
      if (score < best && clear(u + dz / length, v - dx / length)) {
        best = score;
        match = w;
      }
    }
    if (match && business) {
      businesses.add(match);
      // A single-storey shop has no lobby or flats, so fill its split street wall.
      const row = match.top < 6 ? byRoof.get(id)! : [];
      const at = row.indexOf(match);
      for (let i = at + 1; i < row.length && continuesWall(row[i - 1], row[i]); i++)
        businesses.add(row[i]);
      for (let i = at - 1; i >= 0 && continuesWall(row[i], row[i + 1]); i--) businesses.add(row[i]);
    } else if (match) restaurants.set(match, outdoor === "yes" || outdoor === "no" ? outdoor : "-");
  }
  const [, awnings, signs] = fixtures.find(([kind]) => kind === "retail") ?? [];
  for (const w of walls) {
    if (w.base || (!w.street && !w.rear)) continue;
    const [x, z] = w.a,
      dx = w.b[0] - x,
      dz = w.b[1] - z,
      length = Math.hypot(dx, dz);
    const fits = (depth: number) => {
      for (let i = 0; i <= 4; i++) {
        const u = 0.32 + ((length - 0.64) * i) / 4;
        for (let j = 1; j <= 3; j++) {
          const d = (depth * j) / 3;
          if (!clear(x + (dx * u + dz * d) / length, z + (dz * u - dx * d) / length)) return false;
        }
      }
      return true;
    };
    // Reserve a 2.25 m sidewalk beyond the 2.2 m stoop. Rear landings project 1.4 m.
    if (w.rear || w.entry) w.tight = !fits(w.rear ? 1.5 : 4.45);
    if (
      w.rear ||
      (!restaurants.has(w) &&
        !businesses.has(w) &&
        w.kind !== "brick" &&
        w.kind !== "shop" &&
        !(w.kind === "commercial" && w.style?.apartment))
    )
      continue;
    const local = w.style ?? style;
    if (
      w.elevation?.form !== "loft" &&
      length > (local.orielMinWidth ?? 6) &&
      w.top >= 7 &&
      w.top <= 25 &&
      random("oriel:" + w.id)() < (local.orielChance ?? 0) &&
      fits(0.85)
    )
      w.oriel = true;
    if (length < 1.65 || w.top < 2.4) continue;
    // Bind before splitting into tiles. A surveyed blank bay, lobby or home
    // takes priority over parcel-wide mixed use and nearby business points.
    const bays = storefronts?.[w.id];
    if (bays) {
      const bay = bays.find(({ at }) => Math.hypot(x + dx / 2 - at[0], z + dz / 2 - at[1]) < 0.5);
      if (bay) {
        w.store = bay.design;
        w.panel = bay.panel;
        w.shop = {
          tenant: seed("tenant:" + w.id + ":" + w.a.join(",")),
          format: "counter",
          independentEntry: !w.entry && fits(0.65) && bay.design.form !== "vacant",
          depth: 0,
          blade: false,
          striped: false,
        };
      }
      continue;
    }
    // A parcel use alone cannot locate a storefront. Require a clear,
    // primary street frontage, leaving side walls and custom shops intact.
    const trade = w.identity?.trade;
    const axis = w.style?.retailAxis;
    const facing =
      axis && w.kind === "brick" && (trade || w.style?.streetRetail)
        ? retailSide(w.a, w.b, axis)
        : undefined;
    const business = businesses.has(w);
    if (facing === false && !business) continue;
    const retail = business || (facing && length >= 3.5);
    const store =
      trade &&
      w.kind === "brick" &&
      w.entry &&
      length >= 6 &&
      w.top >= 6 &&
      !w.tight &&
      !w.store &&
      (trade === "retail" || (w.elevation?.count ?? 0) >= 3);
    const outdoor = restaurants.get(w);
    if (!outdoor && !retail && !store && w.kind !== "shop") continue;
    const id = w.id + ":" + w.a.join(",");
    const draw = (key: string) => seed(key + id) / 2 ** 32;
    const depth = 1.08 + 0.48 * draw("depth");
    const independentEntry = !w.entry && (retail || outdoor ? fits(0.65) : length > 6 && fits(1.2));
    const dining =
      outdoor !== undefined ||
      (length >= 6 &&
        (w.entry || independentEntry) &&
        draw("restaurant") < (local.restaurantChance ?? 0));
    const nearby = dining ? diners : tenants;
    let tenant = seed("tenant:" + id);
    for (let i = 0; i < 3; i++) {
      if (
        !nearby[tenant % nearby.length].some(
          (other) => Math.hypot(other.a[0] - x, other.a[1] - z) < (dining ? 24 : 36),
        )
      )
        break;
      tenant += dining ? 1 : 4;
    }
    nearby[tenant % nearby.length].push(w);
    w.shop = {
      tenant,
      outdoor,
      independentEntry,
      format: retail && local.counterPanels ? "counter" : dining ? "dining" : undefined,
      depth: length > 3 && draw("awning") < Number(awnings) && fits(depth + 0.3) ? depth : 0,
      blade: length > 6 && draw("blade") < Number(signs) && fits(1.5),
      striped: draw("stripe") < 0.26,
    };
  }
  for (const {
    at: [x, z],
    panel,
    cafe,
    canopy,
    merchandise,
  } of named) {
    let nearest = 3,
      match: Shop | undefined;
    for (const w of walls) {
      if (!w.shop) continue;
      const d = Math.hypot((w.a[0] + w.b[0]) / 2 - x, (w.a[1] + w.b[1]) / 2 - z);
      if (d < nearest) {
        nearest = d;
        match = w.shop;
      }
    }
    if (match) {
      if (!canopy) {
        match.format = undefined;
        match.outdoor = undefined;
      }
      match.merchandise = merchandise;
      match.canopy = canopy;
      match.panel = panel;
      match.cafe = cafe;
      match.depth = 0;
      match.blade = false;
    }
  }
}

// Divide a wall between its bars. Neighbours meet halfway between their doors
// unless a narrower front leaves masonry between them.
export function assignVenues(walls: Wall[], venues: Neighborhood["venues"] = []) {
  const doors = new Map<Wall, { u: number; length: number; venue: Venue }[]>();
  for (const venue of venues)
    for (const [x, z] of venue.at) {
      let best = 3,
        match: { w: Wall; u: number; length: number } | undefined;
      for (const w of walls) {
        if (w.base || (w.kind !== "commercial" && w.shop?.format !== "counter")) continue;
        const dx = w.b[0] - w.a[0],
          dz = w.b[1] - w.a[1],
          length = Math.hypot(dx, dz);
        const t = ((x - w.a[0]) * dx + (z - w.a[1]) * dz) / length;
        const u = Math.max(0, Math.min(length, t));
        const distance = Math.hypot(x - w.a[0] - (dx * u) / length, z - w.a[1] - (dz * u) / length);
        if (distance < best) {
          best = distance;
          match = { w, u, length };
        }
      }
      if (!match) continue;
      const { w, u, length } = match;
      if (!doors.has(w)) doors.set(w, []);
      doors.get(w)!.push({ u, length, venue });
    }
  for (const [w, row] of doors) {
    row.sort((a, b) => a.u - b.u);
    w.venues = row.map(({ u, length, venue }, i) => {
      const reach = (venue.width ?? 16) / 2;
      const low = i ? (row[i - 1].u + u) / 2 : 0,
        high = i + 1 < row.length ? (row[i + 1].u + u) / 2 : length;
      const l = Math.max(low, u - reach),
        r = Math.min(high, u + reach);
      // Keep a jamb on either side when a point projects onto a corner.
      const margin = Math.min((r - l) / 2, doorHalf(venue.front));
      return { l, r, door: Math.max(l + margin, Math.min(r - margin, u)), venue };
    });
    w.panel = row[0].venue.panel;
  }
}

// Bind unique names once, before tile splitting. Allocate the other signs
// in stable spatial order and prefer the least repeated category nearby.
export function assignSigns(walls: Wall[], signs: Neighborhood["shopSigns"]) {
  if (!signs) return;
  const fronts = walls
    .filter((w) => w.kind === "commercial" || w.shop?.format === "counter")
    .map((w) => ({
      w,
      x: (w.a[0] + w.b[0]) / 2,
      z: (w.a[1] + w.b[1]) / 2,
    }))
    .sort((a, b) => a.x - b.x || a.z - b.z);
  for (const {
    at: [x, z],
    panel,
    design,
  } of signs.addresses) {
    let best = 16,
      match: Wall | undefined;
    for (const f of fronts) {
      const distance = Math.hypot(f.x - x, f.z - z);
      // A counter is one narrow shop. Its name cannot drift to a neighbour.
      const reach = f.w.kind === "commercial" ? best : Math.min(best, 3);
      if (distance < reach && f.w.panel === undefined && !f.w.store) {
        match = f.w;
        best = distance;
      }
    }
    if (match) {
      match.panel = panel;
      match.store = design ?? signs.designs?.[panel];
    }
  }
  for (const { w, x, z } of fronts) {
    // An empty local pool reserves signs for mapped tenants, including on
    // commercial side walls which would otherwise pick from the city pool.
    if (w.style?.counterPanels?.length === 0) {
      if (w.panel === undefined && !w.store) w.store = { form: "office" };
      continue;
    }
    const counters = w.shop?.format === "counter" && w.style?.counterPanels;
    if (
      w.store ||
      w.panel !== undefined ||
      (!counters && Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]) < 5)
    )
      continue;
    // Leave space for glazed lobbies along continuous podium storefronts.
    const spacing = w.style?.signSpacing;
    if (
      spacing &&
      fronts.some((f) => f.w.panel !== undefined && Math.hypot(f.x - x, f.z - z) < spacing)
    )
      continue;
    const nearby = fronts.filter((f) => Math.hypot(f.x - x, f.z - z) < 32);
    const options = (counters || signs.generic).filter((p) => !nearby.some((f) => f.w.panel === p));
    if (options.length) {
      w.panel = options[seed("fascia:" + w.id + w.a.join()) % options.length];
      w.store = signs.designs?.[w.panel];
    }
  }
}

// A flat building datum leaves shops floating or buried where the street climbs.
// Set the building between its shops, then step each threshold to its own walk.
// The roof stays level, so only the height of the storefront changes.
export function levelShops(walls: Wall[], roofs: Lot[]) {
  const ground = ({ a, b }: Wall) => grade((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  const buildings = new Map<string, Wall[]>();
  for (const w of walls)
    if (w.datum !== undefined && !w.base && w.street && (w.shop || w.kind === "commercial")) {
      const row = buildings.get(w.id);
      if (row) row.push(w);
      else buildings.set(w.id, [w]);
    }
  const datums = new Map<string, number>();
  for (const [id, row] of buildings) {
    const levels = row.map(ground);
    datums.set(id, (Math.min(...levels) + Math.max(...levels)) / 2);
  }
  for (const lot of roofs) if (datums.has(lot.id)) lot.datum = datums.get(lot.id);
  for (const w of walls) if (datums.has(w.id)) w.datum = datums.get(w.id);
  for (const row of buildings.values())
    for (const w of row) {
      // Keep room for a door under the fixed roof on the uphill side.
      const step = Math.min(ground(w) - w.datum!, Math.max(0, w.top - 3.2));
      w.datum! += step;
      w.top -= step;
    }
}
