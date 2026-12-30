import { interiorContact, interiorSupport, interiorVolume } from "../interiors/support.ts";
import { inset, type Plan } from "../interiors/plan.ts";
import { shoreline } from "./shoreline.ts";
import { contacts } from "./contacts.ts";
import { pathStairs, type PathStair } from "./pathStairs.ts";
import { housePlan } from "../buildings/decker.ts";
import { sidewalkInventory } from "./sidewalks.ts";
import { amenities } from "./amenities.ts";
import { pitch, type Pitch, type Track } from "./pitches.ts";
import { joinApproaches, lanePlan } from "../streets/lanes.ts";
import { courtyardTrees, inventoryTrees, measuredTrees, planTrees, treeSite } from "./trees.ts";
import { planCrosswalks } from "./crosswalks.ts";
import { crossings, type Run } from "./crossings.ts";
import { places } from "./places.ts";
import { forecourts } from "./forecourt.ts";
import { identifyBuildings } from "./identity.ts";
import { assignSigns, assignVenues, levelShops, planFrontages } from "./architecture.ts";
import { landingPads, streetGrid } from "./grid.ts";
import { pathField } from "../terrain/path.ts";
import { populateStreets } from "./streets.ts";
import { populateParks } from "./parks.ts";
import { relief } from "../terrain/relief.ts";
import { furnish, mappedFurniture } from "./sites.ts";
import type { DistrictData, Neighborhood } from "./neighborhood.ts";
import type { MultiPolygon, Polygon } from "polygon-clipping";
import clip from "./clip.ts";
import {
  inside,
  random,
  surfaceTest,
  deck,
  tileKey,
  tileSize,
  type Lot,
  type Point,
  type Site,
  type Wall,
} from "./geography.ts";
const rows = (data: string) =>
  data
    .split("\n")
    .filter((s) => s && !s.startsWith("#"))
    .map((s) => s.split(/\s+/));
function points(v: number[]) {
  const result: Point[] = [];
  for (let i = 0; i < v.length; i += 2) result.push([v[i], v[i + 1]]);
  return result;
}

export function district(
  {
    blocks,
    lots,
    details = "",
    identities,
    sidewalks: survey = "",
    skyline = "",
    core = "",
    streets,
    lanes = "",
    river = "",
    fixtures,
    trees = "",
    crowns = "",
  }: DistrictData,
  profile: Neighborhood,
  bakedTrails?: MultiPolygon,
) {
  const { bounds } = profile;
  const fixtureRows = rows(fixtures);
  const pitches: Pitch[] = [];
  const stairways: PathStair[] = [];
  const tracks = new Map<string, Track>();
  const walls: Wall[] = [],
    sites: Site[] = [],
    roofs: Lot[] = [],
    runs: Run[] = [];
  // Sites placed by a rule rather than a survey. Mapped fixtures replace them.
  const inferred = new Set<Site>();
  const houses = new Map<Lot, ReturnType<typeof housePlan>>();
  type Surface = {
    support(x: number, z: number, previous?: number): number | null | undefined;
    contact?: typeof contact;
    indoors?(x: number, z: number, level: number): boolean;
  };
  const stairs = new Map<string, Surface[]>();
  // The renderer supplies a plan while a house is open or about to open.
  const interiors = new Map<Lot, Rooms>();
  function indexStairs(plan: Surface, ring: Point[], margin = 0, first = false) {
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    const right = Math.max(...xs) + margin,
      top = Math.max(...zs) + margin;
    for (let x = Math.min(...xs) - margin; x < right + tileSize; x += tileSize)
      for (let z = Math.min(...zs) - margin; z < top + tileSize; z += tileSize) {
        const key = tileKey(x, z),
          bucket = stairs.get(key);
        if (bucket && first) bucket.unshift(plan);
        else if (bucket) bucket.push(plan);
        else stairs.set(key, [plan]);
      }
  }
  const obstacles = new Map<
    string,
    { ring: Point[]; left: number; right: number; low: number; high: number }[]
  >();
  const streetRows = rows(streets);
  const { runs: laneRuns, reserved } = lanePlan(rows(lanes));
  const rears = new Set(
    streetRows
      .filter(([k]) => k === "rear")
      .map(([, id, x, z]) => id + ":" + Number(x) + "," + Number(z)),
  );
  const entries = new Map<string, Wall>();
  const length = (w: Wall) => Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]);
  for (const [kind, ...args] of rows(blocks)) {
    if (kind === "tree") {
      sites.push(treeSite(args));
    } else if (args.length <= 3) {
      const [z, x, radius = 0] = args.map(Number).reverse();
      const site = { kind, x, z, radius };
      sites.push(site);
      // The district compiler spaces lamps and racks along each street.
      if (kind === "lamp" || kind === "globe" || kind === "rack") inferred.add(site);
    } else {
      const [id, ...v] = args,
        [top, base, street, ...coords] = v.map(Number),
        [a, b] = points(coords);
      const rear = rears.has(id + ":" + a.join(","));
      const wall = { id, kind, top, base, street: !!street, a, b, rear };
      walls.push(wall);
      const prior = entries.get(id);
      if (
        street &&
        !rear &&
        !base &&
        length(wall) >= 2.65 &&
        (!prior || length(wall) > length(prior))
      )
        entries.set(id, wall);
    }
  }
  for (const w of entries.values()) if (length(w) > 4) w.entry = true;
  const passages = streetRows
    .filter(([kind]) => kind === "passage")
    .map(([, id, height, ...coords]) => ({
      id,
      height: Number(height),
      ring: points(coords.map(Number)),
    }));
  const special = new Set(core.trim().split("\n"));
  for (const [id, height, ...coords] of rows(lots + "\n" + skyline)) {
    const top = Number(height),
      values = coords.map(Number),
      ring = points(values);
    const lot = { id, top, ring };
    if (profile.landmarks?.some((l) => l.omitPart && l.replace?.includes(id) && l.omitPart(lot)))
      continue;
    roofs.push(lot);
    const home = profile.homes?.[id];
    if (home) {
      houses.set(lot, housePlan(lot, home));
      continue;
    }
    if (id === "mass" || special.has(id)) {
      ring.forEach((a, i) =>
        walls.push({
          id,
          kind: id === "mass" ? "mass" : "stone",
          top,
          base: 0,
          street: false,
          a,
          b: ring[(i + 1) % ring.length],
        }),
      );
    }
    const openings = passages.filter((p) => p.id === id);
    const solid = openings.length
      ? clip.difference([ring], ...openings.map((p) => [p.ring])).map(([outer]) => outer)
      : [ring];
    indexObstacle(ring, solid);
  }
  function indexObstacle(ring: Point[], solid = [ring]) {
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    const parts = solid.map((ring) => {
      const u = ring.map((p) => p[0]),
        v = ring.map((p) => p[1]);
      return {
        ring,
        left: Math.min(...u),
        right: Math.max(...u),
        low: Math.min(...v),
        high: Math.max(...v),
      };
    });
    for (let x = Math.min(...xs); x <= Math.max(...xs) + tileSize; x += tileSize)
      for (let z = Math.min(...zs); z <= Math.max(...zs) + tileSize; z += tileSize) {
        const key = tileKey(x, z);
        if (!obstacles.has(key)) obstacles.set(key, []);
        obstacles.get(key)!.push(...parts);
      }
  }
  const blocked = (x: number, z: number) =>
    obstacles
      .get(tileKey(x, z))
      ?.some(
        (r) => x >= r.left && x <= r.right && z >= r.low && z <= r.high && inside(x, z, r.ring),
      );
  // Fit the front steps once every wall is known. A neighbor can stand closer to
  // the street, with its corner in front of this house.
  for (const [lot, first] of houses) {
    const { ring } = lot,
      home = profile.homes![lot.id];
    const near = [...houses].filter(
      ([other]) =>
        other !== lot &&
        Math.hypot(other.ring[0][0] - ring[0][0], other.ring[0][1] - ring[0][1]) < 50,
    );
    const reach = first.stepsClear(
      (x, z) => blocked(x, z) || near.some(([, { body }]) => inside(x, z, body)),
    );
    const plan = reach === undefined ? first : housePlan(lot, home, reach);
    houses.set(lot, plan);
    indexStairs(plan, ring, home.setback + 0.2);
    indexObstacle(ring, [plan.footprint]);
  }
  const groves: number[][] = [],
    treeRows: number[][] = [];
  const layers: Record<string, Polygon[]> = {};
  // Waterfront ground includes the distant bank backdrop and has its own
  // grove and shoreline rules. Urban lawn polygons receive park infill.
  const surfaceRows = [...streetRows, ...rows(river)];
  for (const [row, [kind, ...args]] of [...surfaceRows, ...fixtureRows].entries()) {
    if (["rear", "wire", "drop", "gapsite", "bay", "pole", "curb", "mouth"].includes(kind))
      continue;
    if (kind === "pathAxis") {
      const [id, mapped, width, ...coords] = args;
      const [a, b] = points(coords.map(Number));
      stairways.push(...pathStairs(id, a, b, +width, mapped === "divided" ? mapped : !!+mapped));
      continue;
    }
    if (kind === "walksite") {
      const [type, radius, angle, x, z] = args;
      sites.push({ kind: type, x: +x, z: +z, radius: +radius, angle: +angle });
      continue;
    }
    if (kind === "track") {
      tracks.set(args[0], { lanes: +args[1], outer: points(args.slice(2).map(Number)) });
      continue;
    }
    if (kind === "turf") {
      const fence = args[2] === "open" || args[2] === "sideline" ? args[2] : "closed";
      const start = fence === "closed" ? 2 : 3;
      const ripple = args[start] === "ripple";
      pitches.push(
        pitch(
          args[0],
          args[1],
          points(args.slice(start + Number(ripple)).map(Number)),
          tracks.get(args[0]),
          fence,
          ripple,
        ),
      );
      continue;
    }
    const v = args.map(Number);
    if (
      kind === "screened" ||
      kind === "span" ||
      kind === "ramp" ||
      kind === "dock" ||
      kind === "landing"
    ) {
      const [width, start, end, ...coords] = v,
        path = points(coords);
      const lengths = path.slice(1).map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1]));
      const total = lengths.reduce((a, b) => a + b, 0);
      let distance = 0,
        y = start;
      for (const [i, d] of lengths.entries()) {
        distance += d;
        const next = i === lengths.length - 1 ? end : start + ((end - start) * distance) / total;
        runs.push({
          dock: kind === "dock" || kind === "landing",
          landing: kind === "landing",
          screened: kind === "screened",
          width,
          start: y,
          end: next,
          a: path[i],
          b: path[i + 1],
        });
        y = next;
      }
    } else if (kind === "globe") {
      const site = { kind, x: v[0], z: v[1], radius: 0 };
      sites.push(site);
      // Fixture rows are authored. Compiled campus lamps follow path edges.
      if (row < surfaceRows.length) inferred.add(site);
    } else if (kind === "grove") {
      groves.push(v);
    } else if (kind === "row") {
      treeRows.push(v);
    } else if (
      [
        "road",
        "litter",
        "cutlitter",
        "yardSoil",
        "cutyardSoil",
        "lotPaving",
        "cutlotPaving",
        "grass",
        "lawn",
        "park",
        "cutpark",
        "plaza",
        "shore",
        "path",
        "basin",
        "deck",
        "cutroad",
        "cutpath",
        "walkway",
        "cutwalkway",
        "walkBrick",
        "cutwalkBrick",
        "walkGravel",
        "cutwalkGravel",
        "walkPacked",
        "cutwalkPacked",
        "walkAsphalt",
        "cutwalkAsphalt",
        "walkConcrete",
        "cutwalkConcrete",
        "walkBlocks",
        "cutwalkBlocks",
        "cutlawn",
        "cutbasin",
        "cutgrass",
      ].includes(kind)
    ) {
      (layers[kind] ??= []).push([points(v)]);
    }
  }
  const spans = crossings(runs);
  for (const s of spans)
    if (profile.landmarks?.some((l) => l.replacesPiers?.(s))) s.customPiers = true;
  const merge = (kind: string): MultiPolygon => {
    const [first, ...rest] = layers[kind] ?? [];
    if (!first) return [];
    return clip.difference(clip.union(first, ...rest), ...(layers["cut" + kind] ?? []));
  };
  const corridors = profile.landmarks?.flatMap((l) => (l.road ? [l.road] : [])) ?? [];
  for (const { lawns, paved, sites: plantings } of corridors) {
    (layers.grass ??= []).push(...lawns);
    (layers.cutroad ??= []).push(...lawns, ...paved);
    for (const site of plantings) sites.push({ ...site, designed: true });
  }
  const lines = profile.landmarks?.flatMap((l) => (l.transit ? [l.transit] : [])) ?? [];
  for (const line of lines) (layers.road ??= []).push(line.median);
  const turf: MultiPolygon = pitches.map((p) => [p.ring]);
  for (const { rooftopField, interior } of profile.landmarks ?? []) {
    if (rooftopField) turf.push([rooftopField]);
    // Walkable buildings lay their own ground.
    if (interior) turf.push([interior.floor]);
  }
  const onTurf = surfaceTest(turf);
  for (const landmark of profile.landmarks ?? []) {
    if (landmark.walkways) (layers.walkway ??= []).push(...landmark.walkways);
    if (landmark.driveways) (layers.lotPaving ??= []).push(...landmark.driveways);
  }
  const inventory = sidewalkInventory(rows(survey));
  (layers.cutroad ??= []).push(...inventory.cuts);
  const shorePads: MultiPolygon = [];
  const water = merge("basin").map((rings) =>
    profile.waterfront?.reflective(rings)
      ? rings.map((ring) => shoreline(ring, layers.walkBlocks ?? [], shorePads))
      : rings,
  );
  (layers.path ??= []).push(...shorePads);
  (layers.walkBlocks ??= []).push(...shorePads);
  // Overlapping carriageways can enclose scraps too small for a real refuge.
  const area = (ring: Point[]) =>
    Math.abs(
      ring.reduce((sum, [x, z], i) => sum + x * ring.at(i - 1)![1] - z * ring.at(i - 1)![0], 0),
    ) / 2;
  const roads = merge("road").map((rings) => rings.filter((ring, i) => !i || area(ring) >= 4)),
    paths = clip.difference(merge("path"), water, roads, turf),
    walkways = clip.difference(merge("walkway"), roads, water, turf),
    decks = merge("deck"),
    publicParks = merge("park"),
    plazas = merge("plaza"),
    stairPads: MultiPolygon = stairways.map((s) => [s.ring]),
    parking = clip.difference(merge("lotPaving"), roads, water, paths, walkways, turf, decks),
    parks = clip.difference(
      merge("grass"),
      parking,
      paths,
      walkways,
      roads,
      water,
      decks,
      turf,
      stairPads,
    ),
    // Formal lawns have deliberate tree rows and clear sightlines.
    lawns = [
      ...parks,
      ...clip.difference(
        [...merge("shore"), ...merge("lawn")],
        paths,
        walkways,
        roads,
        water,
        decks,
        turf,
        parking,
        parks,
        stairPads,
      ),
    ];
  const local = places(profile, roofs, walls, plazas);
  const supports = local.landmarks.filter((l) => l.support);
  // Walkable roofs take precedence over the underlying solid building.
  for (const { rooftopField, interior, supportBounds, support } of supports) {
    if (rooftopField && support) indexStairs({ support }, rooftopField, 6);
    const bounds = supportBounds ?? interior?.floor;
    if (bounds && support) indexStairs({ support }, bounds);
  }
  const cuts = local.landmarks.flatMap(
    (l) => l.excavations ?? (l.excavation ? [l.excavation] : []),
  );
  const walkMaterials = {
    brick: merge("walkBrick"),
    gravel: merge("walkGravel"),
    packed: merge("walkPacked"),
    asphalt: merge("walkAsphalt"),
    concrete: merge("walkConcrete"),
    blocks: merge("walkBlocks"),
  };
  // Rolled asphalt stands above the lawn. Campus courts and unbound
  // surfaces stay at grade. Keep the complete footprint for clearance.
  const { asphalt, concrete, brick, blocks: units, gravel, packed } = walkMaterials;

  for (const stair of stairways) indexStairs(stair, stair.ring);
  // Production ships the clipped trails with the paving instead of the full sidewalk survey.
  const mappedTrails =
    bakedTrails ??
    clip.difference(
      clip.union(
        clip.intersection(walkways, publicParks, asphalt),
        // Inferred path buffers often end in a round cap on a surveyed sidewalk.
        // Keep the clearance footprint but let the sidewalk own that paving.
        clip.difference(paths, local.paving.pavers, concrete, brick, units, gravel, packed),
      ),
      stairPads,
      inventory.known,
    );
  const onRoad = surfaceTest(roads);
  for (const place of local.landmarks)
    for (const site of place.sites ?? []) sites.push({ ...site, designed: true });
  const onParking = surfaceTest(parking);
  const onStair = surfaceTest(stairPads);
  const onPath = surfaceTest([...paths, ...walkways]);
  const inWater = surfaceTest(water);
  const onPlaza = surfaceTest(plazas);
  const onDeck = surfaceTest(decks);
  const evidence = rows(details);
  const clearGround = (x: number, z: number) =>
    x >= bounds[0] &&
    x <= bounds[2] &&
    z >= bounds[1] &&
    z <= bounds[3] &&
    !blocked(x, z) &&
    !onParking(x, z) &&
    !onTurf(x, z) &&
    !onRoad(x, z) &&
    !onStair(x, z) &&
    deck(spans, x, z) === undefined;
  identifyBuildings(
    local.facades,
    identities ?? "",
    evidence,
    (x, z) => clearGround(x, z) && !inWater(x, z),
  );
  const detailed = new Map(
    local.facades.flatMap((w) => (w.style?.roofscape ? [[w.id, w] as const] : [])),
  );
  for (const lot of roofs) {
    const wall = detailed.get(lot.id);
    if (wall) lot.roof = { pitch: wall.identity?.pitch, wall };
  }
  // Projecting bays can leave a rowhouse with only short wall fragments.
  // A single door still fits the widest clear return beside the bay.
  for (const w of entries.values()) {
    if (
      w.entry ||
      !w.identity?.row ||
      w.identity.use !== "home" ||
      w.kind !== "brick" ||
      length(w) > 4
    )
      continue;
    const dx = w.b[0] - w.a[0],
      dz = w.b[1] - w.a[1],
      offset = 0.8 / length(w);
    if (clearGround(w.a[0] + dx / 2 + dz * offset, w.a[1] + dz / 2 - dx * offset)) w.entry = true;
  }
  const doors = local.facades.flatMap(({ a, b, entryAt: t }) =>
    t === undefined ? [] : [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]],
  );
  const buildingLabels: [string, number, number][] = [];
  const names = new Set(profile.labels.map(([name]) => name.toLowerCase()));
  for (const [name] of profile.destinations ?? []) names.add(name.toLowerCase());
  for (const [kind, x, z, value] of evidence) {
    if (kind !== "label") continue;
    const name = decodeURIComponent(value);
    if (
      !names.has(name.toLowerCase()) &&
      !profile.labels.some(([, a, b]) => Math.hypot(+x - a, +z - b) < 25)
    ) {
      buildingLabels.push([name, +x, +z]);
      names.add(name.toLowerCase());
    }
  }
  planFrontages(
    local.facades,
    profile.frontage,
    fixtureRows,
    (x, z) => clearGround(x, z) && !inWater(x, z),
    profile.shopTenants,
    evidence,
    profile.storefronts,
  );
  assignVenues(local.facades, profile.venues);
  assignSigns(local.facades, profile.shopSigns);
  levelShops(local.facades, roofs);
  // Inferred residential lawns can span the entire setback of a shop.
  // Carry the pavement to the storefront only on a clear run to the curb.
  const aprons: MultiPolygon = [];
  for (const w of local.facades) {
    if ((!w.shop && w.kind !== "commercial") || !w.style?.retailAxis) continue;
    const { a, b } = w;
    const nx = (b[1] - a[1]) / length(w),
      nz = (a[0] - b[0]) / length(w);
    for (let d = 0.75; d <= 16; d += 0.5) {
      const x = (a[0] + b[0]) / 2 + nx * d,
        z = (a[1] + b[1]) / 2 + nz * d;
      if (onRoad(x, z)) {
        aprons.push([[a, b, [b[0] + nx * d, b[1] + nz * d], [a[0] + nx * d, a[1] + nz * d]]]);
        break;
      }
      if (!clearGround(x, z) || inWater(x, z)) break;
    }
  }
  const grass = aprons.length
    ? clip.difference(lawns, clip.difference(aprons, publicParks))
    : lawns;
  const onGrass = surfaceTest(grass);
  const onSurface = (x: number, z: number) =>
    onRoad(x, z) || onPath(x, z) || inWater(x, z) || onParking(x, z) || onStair(x, z);
  // Preserve inventory points off the walking surface. Inferred rows must
  // also clear intersecting streets and cross paths.
  for (let i = sites.length - 1; i >= 0; i--) {
    const { x, z } = sites[i];
    const site = sites[i];
    if (site.kind === "lotCar" || site.kind === "stall") {
      if (!onParking(x, z)) sites.splice(i, 1);
      else if (site.kind === "lotCar") {
        site.kind = "car";
        site.level = 0;
      }
    } else if (onSurface(x, z) && site.level === undefined) sites.splice(i, 1);
  }
  for (const [, u, v, d] of rows(trees)) {
    const x = Number(u),
      z = Number(v);
    if (
      !blocked(x, z) &&
      !onSurface(x, z) &&
      !sites.some((s) => s.kind === "tree" && Math.hypot(s.x - x, s.z - z) < 2)
    )
      sites.push({ kind: "tree", x, z, radius: Math.min(5, 2 + Number(d) * 0.11) });
  }
  for (const row of treeRows) {
    const [a, b, c, d, step, radius] = row;
    const dx = c - a,
      dz = d - b;
    const length = Math.hypot(dx, dz);
    if (!length || step <= 0) continue;
    for (let u = 0; u <= length; u += step) {
      const x = a + (dx * u) / length,
        z = b + (dz * u) / length;
      if (onGrass(x, z) && !blocked(x, z) && !sites.some((s) => Math.hypot(x - s.x, z - s.z) < 2)) {
        const site = { kind: "tree", x, z, radius, designed: true };
        sites.push(site);
        inferred.add(site);
      }
    }
  }
  // Measured crowns claim their ground before any inferred planting.
  const measured = measuredTrees(sites, rows(crowns), (x, z) => !blocked(x, z) && !onSurface(x, z));
  // Inferred grove trees stay on grass, clear of paths, decks and the river.
  for (const [left, lo, right, hi, step] of groves) {
    const rand = random(profile.groveSeed ?? profile.name + " grove");
    for (let u = left; u < right; u += step)
      for (let v = lo; v < hi; v += step) {
        const x = u + rand() * step,
          z = v + rand() * step;
        if (onGrass(x, z) && deck(spans, x, z) === undefined && !blocked(x, z)) {
          const site = { kind: "tree", x, z, radius: 2.3 + rand() * 1.5 };
          sites.push(site);
          inferred.add(site);
        }
      }
  }
  const vacant = inventoryTrees(sites, evidence);
  const access = (x: number, z: number) =>
    clearGround(x, z) &&
    (onPath(x, z) || (onPlaza(x, z) && !onGrass(x, z) && !inWater(x, z) && !onDeck(x, z)));
  furnish(sites, roads, grass, paths, water, spans, fixtureRows, blocked);

  const { avenues, crosses, corners, ramp, roadLevel } = streetGrid(
    fixtureRows,
    sites,
    onRoad,
    onSurface,
    blocked,
    inventory.landings,
  );
  // A landing carries its paths down to the curb with the sidewalk. A raised
  // trail there would stand clear of the slope. Baked trails are already split.
  const pads = landingPads(corners);
  const trailLandings = bakedTrails ? [] : clip.intersection(mappedTrails, pads);
  const trails = bakedTrails ?? clip.difference(mappedTrails, pads);
  mappedFurniture(
    sites,
    evidence,
    paths,
    (x, z) =>
      clearGround(x, z) &&
      (!profile.walkable || profile.walkable(x, z)) &&
      !inWater(x, z) &&
      !onDeck(x, z) &&
      !ramp(x, z) &&
      !doors.some(([a, b]) => Math.hypot(x - a, z - b) < 2.2) &&
      !local.landmarks.some((l) => l.support?.(x, z) !== undefined || l.overhead?.(x, z)),
    access,
    onRoad,
    onGrass,
    inferred,
    fixtureRows,
  );
  const publicGround = surfaceTest([...publicParks, ...parks]);
  const soil = merge("yardSoil"),
    litter = merge("litter");
  const managed = surfaceTest([...soil, ...litter]);
  if (parks.length || local.infill.length)
    populateParks(
      parks,
      sites,
      (x, z) => clearGround(x, z) && !ramp(x, z),
      access,
      publicParks,
      local.allowParkTree,
      local.infill,
      (x, z) =>
        onGrass(x, z) &&
        !publicGround(x, z) &&
        !managed(x, z) &&
        !supports.some((l) => l.support?.(x, z) !== undefined),
      measured,
    );
  joinApproaches(spans, laneRuns, roadLevel);
  const crosswalks = planCrosswalks(profile, fixtureRows, { avenues, crosses }, onRoad);
  const { place, sidewalks, cables } = populateStreets(
    streetRows,
    sites,
    fixtureRows,
    spans,
    bounds,
    onGrass,
    onSurface,
    blocked,
    (x, z) => crosswalks.blocksParking(x, z) || ramp(x, z) < 0,
    reserved,
    local.facades,
    inventory.cuts.length ? onRoad : undefined,
  );
  for (const road of corridors) road.furnish(onRoad, place);
  const stops = crosswalks.approaches(place);
  crosswalks.pedestrians(place, sites);
  courtyardTrees(
    walls,
    local.mixAt,
    (x, z) =>
      clearGround(x, z) && !onPlaza(x, z) && !onGrass(x, z) && !onPath(x, z) && !inWater(x, z),
    place,
  );
  // Clear inferred and mapped fixtures from the stage and reserved sightlines
  // after generation to preserve the seed sequence elsewhere.
  // Within the crown survey, a tree without a record or a designed form is a guess.
  const invented = (s: Site) =>
    !s.mapped && !s.crown && !s.garden && !s.designed && measured(s.x, s.z);
  for (let i = sites.length - 1; i >= 0; i--) {
    const { kind, x, z } = sites[i];
    if (
      vacant.has(sites[i]) ||
      (kind === "tree" && invented(sites[i])) ||
      onTurf(x, z) ||
      ((kind === "tree" ||
        kind === "globe" ||
        kind === "lamp" ||
        kind === "rack" ||
        kind === "planter") &&
        ramp(x, z) < 0) ||
      (kind === "tree" &&
        ((!sites[i].lawn && !sites[i].crown && !local.allowParkTree(x, z)) ||
          local.landmarks.some((l) => l.overhead?.(x, z)))) ||
      (sites[i].level === undefined && supports.some((l) => l.support?.(x, z) !== undefined))
    )
      sites.splice(i, 1);
  }
  for (const site of sites) if (site.kind === "tree") site.lawn = onGrass(site.x, site.z);
  const courts = forecourts(
    local.facades,
    sites,
    profile.frontage,
    (x, z) =>
      clearGround(x, z) &&
      !inWater(x, z) &&
      !onDeck(x, z) &&
      !onGrass(x, z) &&
      !onPath(x, z) &&
      !ramp(x, z),
  );
  for (const [record, kind, , , , variant] of fixtureRows)
    if (record === "amenity" && kind === "subway" && !profile.stationNames?.[+variant])
      throw Error("Missing station name for subway entrance " + variant);
  // Keep the first steps from the starting point open.
  const { start } = profile,
    ahead: Point = [Math.sin(start.yaw), Math.cos(start.yaw)];
  const opening = (x: number, z: number) => {
    const u = (x - start.x) * ahead[0] + (z - start.z) * ahead[1],
      d = (x - start.x) * ahead[1] - (z - start.z) * ahead[0];
    return u > -1 && u < 15 && Math.abs(d) < 0.7;
  };
  amenities(
    sites,
    local.facades,
    fixtureRows,
    profile.frontage,
    (x, z, crowded) =>
      clearGround(x, z) &&
      !opening(x, z) &&
      !inWater(x, z) &&
      (crowded || !onPath(x, z)) &&
      !onGrass(x, z) &&
      !ramp(x, z) &&
      courts.level(x, z) === 0 &&
      !supports.some((l) => l.support?.(x, z) !== undefined),
    onRoad,
  );
  planTrees(sites, spans, blocked, local.mixAt);
  const contact = contacts(sites);
  // Stockades are centred on their pivot. Iron panels start at a post.
  for (const { kind, x, z, angle = 0, radius } of sites) {
    if (!["stockade", "fence", "wirepanel", "yardFence", "lotWall"].includes(kind)) continue;
    const u = Math.sin(angle),
      v = Math.cos(angle);
    const a = kind === "stockade" ? -1.17 : -0.05,
      b = kind === "stockade" ? 1.17 : radius + 0.05;
    const corner = (along: number, across: number): Point => [
      x + along * u + across * v,
      z + along * v - across * u,
    ];
    indexObstacle([corner(a, -0.2), corner(b, -0.2), corner(b, 0.2), corner(a, 0.2)]);
  }
  // Decks stand over paved yards as well as lawns. Parked cars and fences block them.
  const rearClear = (x: number, z: number) =>
    (onGrass(x, z) || onParking(x, z)) &&
    !onRoad(x, z) &&
    !blocked(x, z) &&
    !contact(x, z, 0, 0.25);
  // A back wall with nothing between it and a street reads as another front.
  function backsOntoStreet([a, b, c, d]: Point[]) {
    const [x, z] = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2],
      [u, v] = [x - (a[0] + b[0]) / 2, z - (a[1] + b[1]) / 2],
      length = Math.hypot(u, v);
    for (let far = 1; far < 16; far += 0.5) {
      const p: Point = [x + (u * far) / length, z + (v * far) / length];
      if (blocked(...p)) return false;
      if (onRoad(...p)) return true;
    }
    return false;
  }
  for (const [lot, house] of houses) {
    const inner = inset(house.body, 0.02),
      [x, z] = lot.ring[0];
    const overlapped = roofs.some((other) => {
      const { ring } = other;
      const near = Math.hypot(ring[0][0] - x, ring[0][1] - z) < 80;
      if (!near || ring === lot.ring) return false;
      // Lower eaves next door reach past their walls, into the rooms here.
      const lower = (houses.get(other)?.eaves ?? Infinity) < house.crown - 0.3;
      const edge = lower ? inset(ring, -0.32) : ring;
      return edge.some(([u, v], i) => {
        const [U, V] = edge[(i + 1) % edge.length],
          steps = Math.ceil(Math.hypot(U - u, V - v) / 0.5);
        for (let k = 0; k < steps; k++)
          if (inside(u + ((U - u) * k) / steps, v + ((V - v) * k) / steps, inner)) return true;
        return false;
      });
    });
    house.adjoin(blocked, overlapped);
    const deck = backsOntoStreet(lot.ring) ? undefined : house.fitRear(rearClear);
    if (deck) indexObstacle(deck.ring);
    if (deck?.steps) indexObstacle(deck.steps.ring);
  }
  // Rooms need the fitted rear porch. Test them before the stoop, which has no
  // upper floors. A house without a plan stays solid.
  for (const lot of houses.keys()) {
    let plan: Plan | undefined, surface: Required<Surface> | undefined;
    const rooms = () =>
      (surface ??= plan && {
        support: interiorSupport(plan),
        contact: interiorContact(plan),
        indoors: interiorVolume(plan),
      });
    interiors.set(lot, {
      adopt(found) {
        plan = found;
        surface = undefined;
        rooms();
      },
    });
    indexStairs(
      {
        support: (x, z, previous) => rooms()?.support(x, z, previous),
        contact: (...args) => !!rooms()?.contact(...args),
        indoors: (...args) => !!rooms()?.indoors(...args),
      },
      lot.ring,
      // The deepest rear deck, with the longest flight below it.
      houses.get(lot)!.balcony?.steps ? 5.6 : 3.1,
      true,
    );
  }
  // Mapped service drops run on into the house. End each one at the siding.
  for (const cable of cables) {
    if (!cable.drop) continue;
    const { a, b } = cable;
    const lot = [...houses.keys()].find(({ ring }) => inside(...b, ring));
    if (!lot) continue;
    const { body } = houses.get(lot)!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const along = (d: number): Point => [
      a[0] + ((b[0] - a[0]) * d) / length,
      a[1] + ((b[1] - a[1]) * d) / length,
    ];
    let reach = 0;
    while (reach < length && !inside(...along(reach), body)) reach += 0.02;
    cable.b = along(Math.min(length, reach + 0.02));
  }
  const terrain = relief(
    grass,
    sites,
    spans,
    paths,
    water,
    profile.lawnCare,
    local.lawns,
    soil,
    litter,
  );
  const pavement = pathField(trails, onGrass);
  function floor(x: number, z: number, previous?: number) {
    if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3]) return;
    const entries = stairs.get(tileKey(x, z));
    if (entries)
      for (const plan of entries) {
        const y = plan.support(x, z, previous);
        if (y !== undefined) return y ?? undefined;
      }
    if (blocked(x, z)) return;
    if (profile.walkable && !profile.walkable(x, z)) return;
    const y = deck(spans, x, z, previous);
    if (y !== undefined) return y;
    if (inWater(x, z)) return;
    for (const field of pitches) if (field.fence(x, z)) return;
    if (onTurf(x, z)) return 0;
    for (const landmark of supports) {
      const y = landmark.support?.(x, z, previous);
      if (y !== undefined) return y ?? undefined;
    }
    const court = courts.level(x, z);
    if (court !== 0) return court;
    return onRoad(x, z)
      ? roadLevel(x)
      : ramp(x, z) + Math.max(terrain.elevation(x, z), pavement.elevation(x, z));
  }
  // Rooms add their walls to the street furniture.
  const touch: typeof contact = (x, z, level, pad, correct) =>
    contact(x, z, level, pad, correct) ||
    !!stairs.get(tileKey(x, z))?.some((s) => s.contact?.(x, z, level, pad, correct));
  return {
    ...local,
    houses,
    interiors,
    buildingLabels,
    inventory,
    parking,
    walkMaterials,
    crosswalks: crosswalks.lines,
    stops,
    laneRuns,
    passages,
    excavations: [...cuts, ...corridors.flatMap((c) => c.cuts)],
    trails,
    trailLandings,
    stairways,
    stairPads,
    walls,
    courts,
    sidewalks,
    cables,
    sites,
    roofs,
    roads,
    water,
    grass,
    pitches,
    turf,
    publicParks,
    plazas,
    paths,
    walkways,
    avenues,
    crosses,
    corners,
    ramp,
    roadLevel,
    onRoad,
    onPath,
    onGrass,
    onTurf,
    onParking,
    inWater,
    blocked,
    spans,
    floor,
    // The paving continues beneath equipment. Only movement and map arrivals
    // need to test the above-grade assembly.
    contact: touch,
    indoors: (x: number, z: number, level: number) =>
      !!stairs.get(tileKey(x, z))?.some((s) => s.indoors?.(x, z, level)),
    walkFloor(x: number, z: number, previous?: number, pad = 0.03) {
      const y = floor(x, z, previous);
      return y === undefined || touch(x, z, y, pad) ? undefined : y;
    },
    terrain,
    pavement,
    profile,
    reflectiveWater: profile.waterfront ? water.filter(profile.waterfront.reflective) : [],
  };
}
// The rooms of one house. The renderer has a worker plan them and adopts the result.
type Rooms = { adopt(plan: Plan | undefined): void };
export type District = ReturnType<typeof district>;
