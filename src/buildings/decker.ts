import { garden as plantBorder } from "../vegetation/garden.ts";
import { serviceBox } from "../streets/service.ts";
import {
  chimney,
  furnishRoof,
  gableFinish,
  outlineOverhang,
  outlineRoof,
  outset,
  pitchedRoof,
  roofOverhang,
  roofRise,
  type Pitch,
} from "./roof.ts";
import { exposedStoreys } from "../generation/forecourt.ts";
import type { Instances } from "../render/model.ts";
import { grade, inside, seed, type Lot, type Point } from "../generation/geography.ts";
import { Batch, fillAround, finish, frame, type Hole } from "../render/geometry.ts";
import type { Assessed } from "../interiors/homes.ts";
import {
  deckEdge,
  lowerRoof,
  outerDoorHalf,
  roofChimney,
  roofDoor,
  roofBuild,
  roofDrop,
  roofLanding,
  type DeckSteps,
  type DoorLook,
  type Opening,
  type Shell,
  type Spot,
} from "../interiors/plan.ts";
import { doorPaint, doorStreet } from "./outerDoor.ts";

export type Home = {
  setback: number;
  // Too far back for a sidewalk wall of its own. The compiler fits one to the lot.
  deep?: boolean;
  left: boolean;
  floors: number;
  roof: string;
  // Height above median local ground, at the ridge or flat roof surface. Slope in degrees.
  roofSurvey?: { height: number; slope?: number };
  finish: string;
  leftWall?: number[];
  rightWall?: number[];
  chimney?: boolean;
  cover?: string;
  weathered?: boolean;
  updated?: boolean;
  porch?: string;
  paint?: number;
  shutters?: boolean;
  // "angled" or "square", where the shape of the front bay is known.
  bay?: string;
  garage?: boolean;
  // False where the back of the house is known to have no deck.
  deck?: boolean;
  // Depth of a level that stands only on the back of a flat roof, in meters.
  raised?: number;
  // Homes and rooms on record. Unmatched houses leave this out.
  assessed?: Assessed;
};
const paint = [
  0x9daeb3, 0xc8c4ad, 0xd9d5c9, 0xa4ab92, 0xc8b48a, 0x778d9d, 0xc7c7c1, 0x9baba4, 0xb6a08c,
  0x899298, 0x596f84, 0x944f40, 0x6b847a, 0xb4946e,
];

const roofColors: Record<string, number> = { S: 0x464e58, R: 0x393839, C: 0x6a6159 };
// Asphalt shingles fade from charcoal toward gray and brown.
const asphalt = [0x524d49, 0x68645e, 0x5e5348, 0x4a4d51, 0x75716a];
const finishes: Record<string, number> = {
  W: finish.shakes,
  M: finish.vinyl,
  "10": finish.vinyl,
  A: finish.panel,
  P: finish.panel,
};

// The way left between the front steps and a building that stands before them.
const passage = 0.65;
// Eaves cover a return in a side wall up to this deep. Past it the roof turns with
// the walls. scripts/mission.py holds returns at the front corner to the same depth.
const shallowReturn = 1.75;

// Stacked front porches are rare on the hill, so only the survey places them.
// Decks belong at the back. See fitRear.
function porchStyle(home: Home, style: number) {
  if (home.porch) return home.porch;
  if (home.garage) return "plain";
  if (home.updated && home.finish === "C") return "recessed";
  return style % 4 === 0 ? "plain" : "single";
}

// Keep the same floor spacing for stairs, rooms, rear decks and the shell. If it
// reaches a limit, absorb a modest difference in the pitch to preserve the ridge.
const floorSpacing = (height: number) => Math.min(3.36, Math.max(2.86, height));
function fitSurvey(home: Home, base: number, run: number, raised: boolean) {
  if (!home.roofSurvey) return;
  const { height, slope } = home.roofSurvey;
  const top = height - base;
  if (home.roof === "F") {
    const floors = home.floors + (raised ? 1 : 0);
    const walls = top - roofBuild + (raised ? roofDrop : 0);
    const storey = floorSpacing(walls / floors);
    if (Math.abs(storey * floors - walls) < 1) return { storey, rise: 0 };
    return;
  }
  if (!slope || slope < 18 || slope > 55) return;
  const rise = run * Math.tan((slope * Math.PI) / 180);
  const storey = floorSpacing((top - rise) / home.floors);
  const fitted = top - storey * home.floors;
  // Reject sections too shallow for the attic or inconsistent with the full span.
  if (fitted >= 1.6 && Math.abs(fitted - rise) < 1) return { storey, rise: fitted };
}

// `reach` is how far the front steps may run out from the front of the lot.
export function housePlan({ id, ring, top }: Lot, home: Home, reach?: number) {
  const [a, b, c] = ring;
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]),
    depth = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const dx = (b[0] - a[0]) / width,
    dz = (b[1] - a[1]) / width;
  const point = (u: number, d: number): Point => [a[0] + dx * u + dz * d, a[1] + dz * u - dx * d];
  const hash = seed("porch:" + id);
  const trim = home.weathered
    ? 0xc3b9a6
    : home.updated
      ? 0xf3f1e9
      : [0xeee9d9, 0xe9dfc5, 0xdddeda, 0xddd7ca][hash % 4];
  const slate = roofColors[home.cover ?? ""] ?? asphalt[seed("shingles:" + id) % asphalt.length];
  const siding = finishes[home.finish] ?? finish.clapboard;
  const style = seed("elevation:" + id);
  const porch = porchStyle(home, style);
  const paired = porch === "paired";
  const square = home.bay
    ? home.bay === "square"
    : !paired && (porch === "recessed" || (!home.garage && style % 5 === 1));
  const flat = porch === "plain" && !home.garage;
  const shutters = home.shutters ?? (flat || style % 9 === 0);
  const left = home.left,
    span = Math.min(width * 0.44, 4.5);
  const l = paired ? width / 2 - 1.55 : left ? 0.12 : width - span,
    r = paired ? width - l : left ? span : width - 0.12;
  const door = (l + r) / 2;
  const foot = Math.min(reach ?? 2.15, home.setback),
    tight = reach !== undefined;
  const ground = grade(...point(door, foot));
  const corners = ring.map((p) => grade(...p)).sort((a, b) => a - b);
  const high = corners[3];
  const rise = home.garage
    ? 2.62
    : Math.min(
        1.46 + (foot - 1.12) * 0.54,
        Math.max(0.72 + (hash % 4) * 0.11, high - ground + 0.32),
      );
  const datum = ground + rise;
  const steps = Math.ceil(rise / 0.18),
    // Steps cut short by a building in front are steeper, with a shallower porch.
    tread = tight ? 0.25 : 0.286,
    landing = foot - steps * tread;
  const wall = Math.min(landing - (tight ? 1.04 : 1.38), -1.14) - (porch === "recessed" ? 0.93 : 0);
  // A side wall that steps in near the back stays in to the rear corner.
  const settled = (profile: number[] = []) => profile.at(-1) ?? 0;
  // Share side returns between both draw distances and walking collisions.
  function outline(u: number, sign: number, profile: number[] = []) {
    const points = [point(u, wall)];
    for (let i = 0; i < profile.length; i += 2) {
      const t = profile[i];
      if (t > -wall + 0.25 && t < depth - 0.2) points.push(point(u + sign * profile[i + 1], -t));
    }
    points.push(point(u + sign * settled(profile), -depth));
    return points;
  }
  const rightSide = outline(width, -1, home.rightWall),
    leftSide = outline(0, 1, home.leftWall);
  // The walls behind the porch and bay, then everything on the ground.
  const body = [...rightSide, ...leftSide.slice().reverse()];
  const footprint = [a, b, ...body];
  const deep = [home.leftWall, home.rightWall].some((profile) =>
    profile?.some((inset, i) => i % 2 === 1 && inset > shallowReturn),
  );
  // A side wall can slant away from the front corner. The roof turns there squarely
  // first, so the front eave stays level.
  const plate = [
    body[0],
    point(width, wall - 0.2),
    ...body.slice(1, -1),
    point(0, wall - 0.2),
    body.at(-1)!,
  ];
  const ledge = home.setback;
  const garden = !home.deep && ledge > 1.55 && (high - ground > 0.52 || hash % 3 !== 0);
  const wings = [
    [0.05, door - 1.04],
    [door + 1.04, width - 0.05],
  ].filter(([l, r]) => r - l > 0.38);
  const raised = home.roof === "F" && !home.garage && !paired ? home.raised : undefined;
  // The entrance can be well downhill of the surrounding ground.
  const median = (corners[1] + corners[2]) / 2;
  const run = width / 2 + (deep ? outlineOverhang : roofOverhang);
  const fit = fitSurvey(home, datum - median, run, !!raised);
  const storey =
    fit?.storey ?? floorSpacing((top - rise - (home.roof === "F" ? 0 : 1.5)) / home.floors);
  // The front wall of a raised level, on the same scale as `wall`, and its eave.
  const upper = raised
    ? { front: raised - depth, crown: storey * (home.floors + 1) - roofDrop }
    : undefined;
  const eave = storey * home.floors - (upper ? roofDrop : 0);
  // Exposure that clears a basement window sill, and a door below the main floor.
  const walkout = 2.55;
  function support(x: number, z: number) {
    const u = (x - a[0]) * dx + (z - a[1]) * dz,
      d = (x - a[0]) * dz - (z - a[1]) * dx;
    if (garden && Math.abs(d - ledge) < 0.16 && wings.some(([l, r]) => u >= l && u <= r))
      return null;
    if (d <= foot && d >= landing && Math.abs(Math.abs(u - door) - 0.94) < 0.1) return null;
    if (d > foot || d < wall + 0.05 || Math.abs(u - door) > 0.82) return;
    return datum - grade(x, z) - (Math.max(0, Math.floor((d - landing) / tread)) * rise) / steps;
  }
  const color = home.paint ?? paint[seed("siding:" + id) % paint.length];
  const accent = [0x344f55, 0x583831, 0x374456, 0x494536][hash % 4];
  const bottom = corners[0] - datum - 0.6;
  // Many front doors have some glass. Most rear ones have a tall pane.
  const doorSeed = seed("door glass:" + id);
  const frontGlass: DoorLook["glass"] =
    doorSeed % 10 < 4 ? "half" : doorSeed % 10 < 7 ? "lights" : "none";
  const rearGlass: DoorLook["glass"] = (doorSeed >>> 8) % 4 ? "half" : "lights";
  const stacked = porch === "enclosed" || porch === "open";
  // The rear wall, from the left of the rear elevation.
  const back = { from: settled(home.rightWall), to: width - settled(home.leftWall) };
  // Rear access uses an existing window bay. Reserve the entire projection
  // once, after neighboring foundations and yard fences have been indexed.
  const bays = Math.max(1, Math.floor(width / 3.05));
  const stain = seed("porch finish:" + id);
  const painted = !home.weathered && stain % 10 < (home.updated ? 5 : 3);
  const lumber = [0xc4af99, 0xad8d78, 0xbeb1a1, 0xa79786, 0xc3a381][(stain >>> 8) % 5];
  const rearSeed = seed("rear porch:" + id);
  const rearPoint = (u: number, d: number) => point(width - u, -depth - d);
  type Balcony = {
    bay: number;
    // Its middle, from the left of the rear elevation.
    door: number;
    left: number;
    right: number;
    reach: number;
    first: number;
    // A corner cut at 45 degrees, clear of a side walk. Its side in elevation.
    chamfer?: { side: "left" | "right"; size: number };
    covered: boolean;
    ring: Point[];
    // A flight from the back edge of a low deck to the yard.
    steps?: DeckSteps & { left: number; right: number; ring: Point[] };
  };
  let balcony: Balcony | undefined;
  // Most decks run nearly the full width of the house. Survey the yard once,
  // then keep the largest deck that fits and still reaches a door.
  function fitRear(clear: (x: number, z: number) => boolean) {
    if (home.deck === false || home.floors < 2 || rearSeed % 10 >= 7) return;
    const edge = back.from + 0.12,
      usable = back.to - back.from - 0.24;
    const target = Math.min(9.5, usable * [1, 0.94, 0.86, 0.76, 0.62][(rearSeed >>> 4) % 5]);
    const deepest = 2.15 + ((rearSeed >>> 8) % 5) * 0.22;
    const columns = Math.ceil(usable / 0.35),
      rows = Math.ceil(deepest / 0.35);
    // How far the open ground runs behind each column, and its highest point.
    const open = Array.from({ length: columns + 1 }, (_, i) => {
      const u = edge + (usable * i) / columns,
        high: number[] = [];
      for (let j = 0; j <= rows; j++) {
        // The survey reserves a 48 cm strip at each foundation.
        const [x, z] = rearPoint(u, 0.58 + (j * (deepest - 0.34)) / rows);
        if (!clear(x, z)) break;
        high.push(Math.max(high.at(-1) ?? -Infinity, grade(x, z)));
      }
      return high;
    });
    const preferred = Math.floor((bays - 1) / 2) + (bays % 2 === 0 ? rearSeed % 2 : 0);
    // A side wall can step in just before the back. No room stands behind that
    // part of the rear wall, so the door slides clear of it.
    const steppedIn = (profile: number[] = []) => {
      let most = 0;
      for (let i = 0; i < profile.length; i += 2)
        if (profile[i] > depth - 1.3 || i === profile.length - 2)
          most = Math.max(most, profile[i + 1]);
      return most + 0.72;
    };
    const [doorLow, doorHigh] = [steppedIn(home.rightWall), width - steppedIn(home.leftWall)];
    let best = 0;
    for (const reach of [deepest, 2.1, 1.75, 1.48]) {
      if (reach > deepest) continue;
      const row = Math.min(rows, Math.ceil(((reach - 0.34) / (deepest - 0.34)) * rows));
      for (let k = 0; k < bays; k++) {
        const bay = (preferred + k) % bays,
          middle = ((bay + 0.5) * width) / bays,
          door = Math.min(doorHigh, Math.max(doorLow, middle));
        // The windows of the next bays keep their places.
        if (doorLow > doorHigh || Math.abs(door - middle) > 1.3) continue;
        const near = Math.round(((door - edge) / usable) * columns);
        if (open[near].length <= row) continue;
        let from = near,
          to = near;
        while (from > 0 && open[from - 1].length > row) from--;
        while (to < columns && open[to + 1].length > row) to++;
        // Leave room for the rim and roof edge beside whatever stopped the deck.
        const spare = 0.3;
        const low = edge + (usable * from) / columns + (from > 0 ? spare : 0),
          high = edge + (usable * to) / columns - (to < columns ? spare : 0);
        const size = Math.min(target, high - low);
        if (size < 2.8 || size * reach <= best * 1.05) continue;
        const left = Math.min(high - size, Math.max(low, door - size / 2)),
          right = left + size;
        if (door - left < 0.72 || right - door < 0.72) continue;
        let ground = -Infinity;
        for (let i = from; i <= to; i++) ground = Math.max(ground, open[i][row]);
        const first = ground > datum - 0.35 ? 1 : 0;
        if (home.floors - first < 2 || ground > datum + first * storey - 0.45) continue;
        best = size * reach;
        const cut = Math.min(1.5, reach - 0.9);
        const side = door > (left + right) / 2 ? "left" : "right";
        const chamfer: Balcony["chamfer"] =
          size > 4.6 && cut > 0.8 && (rearSeed >>> 12) % 3 === 0 ? { side, size: cut } : undefined;
        const ring = [
          rearPoint(left, 0),
          rearPoint(right, 0),
          ...(chamfer?.side === "right"
            ? [rearPoint(right, reach - cut), rearPoint(right - cut, reach)]
            : [rearPoint(right, reach)]),
          ...(chamfer?.side === "left"
            ? [rearPoint(left + cut, reach), rearPoint(left, reach - cut)]
            : [rearPoint(left, reach)]),
        ];
        // Gabled houses often leave the top deck open to the sky.
        const covered = home.roof === "F" ? (rearSeed >>> 16) % 4 > 0 : (rearSeed >>> 16) % 3 === 0;
        balcony = {
          bay,
          door,
          left,
          right,
          reach,
          first,
          chamfer,
          covered,
          ring,
        };
      }
    }
    if (balcony) balcony.steps = yardSteps(balcony, clear);
    return balcony;
  }
  const postSpaces = (length: number) => Math.max(1, Math.ceil(length / 2.7));
  // The back edge of a deck, between its corners.
  const backEdge = ({ left, right, chamfer }: Balcony) => {
    const from = left + (chamfer?.side === "left" ? chamfer.size : 0),
      to = right - (chamfer?.side === "right" ? chamfer.size : 0);
    return { from, to, spaces: postSpaces(to - from) };
  };
  // A deck near the ground gets steps between two of its posts, as close to the
  // door as the yard allows.
  function yardSteps(deck: Balcony, clear: (x: number, z: number) => boolean) {
    if (deck.first) return;
    const { from, to, spaces } = backEdge(deck),
      space = (to - from) / spaces,
      half = Math.min(1.1, space - 0.36) / 2,
      tread = 0.27;
    if (half < 0.42) return;
    const middles = Array.from({ length: spaces }, (_, k) => from + (k + 0.5) * space).sort(
      (p, q) => Math.abs(p - deck.door) - Math.abs(q - deck.door),
    );
    for (const middle of middles) {
      const drop = (run: number) => datum - grade(...rearPoint(middle, deck.reach + run + 0.3));
      let count = Math.ceil(drop(0.8) / 0.185);
      count = Math.ceil(drop((count - 1) * tread) / 0.185);
      const run = (count - 1) * tread,
        fall = drop(run);
      if (count < 2 || fall > 1.75) continue;
      const [left, right] = [middle - half, middle + half];
      // Somewhere to stand at the foot, too.
      let open = true;
      for (let d = 0.2; open && d < run + 1; d += 0.3)
        for (const u of [left - 0.1, middle, right + 0.1])
          open &&= clear(...rearPoint(u, deck.reach + d));
      if (!open) continue;
      const ring = [
        rearPoint(left, deck.reach),
        rearPoint(right, deck.reach),
        rearPoint(right, deck.reach + run),
        rearPoint(left, deck.reach + run),
      ];
      return { left, right, count, tread, rise: fall / count, ring };
    }
  }
  // An open house swaps painted windows and doors for real gaps. The closed
  // pass draws them painted, the recording pass surveys them and the cut pass,
  // given batches for its windows, leaves them open.
  // Its painted windows match the closed ones and fade as the walker comes near.
  let survey: { openings: Opening[]; bay: Spot[] } | undefined;
  let recording = false;
  // Which openings glow at night, once the rooms behind them are planned.
  let glows: (boolean | undefined)[] | undefined;
  // Neighbors can share a side wall. Nothing on it has room for glass or pipes.
  let covered: ((x: number, z: number) => boolean | undefined) | undefined;
  // A neighbor's surveyed outline runs into this house.
  let crowded = false;
  type Frame = ReturnType<typeof frame>;
  function draw(
    batch: Batch,
    near: boolean,
    models?: Instances,
    panes?: { glass: Batch; painted: Batch },
    sealed: number[] = [],
  ) {
    const main = frame(batch, a, b, false, datum);
    const { box, face, at } = main;
    const cut = panes && survey;
    // Every pass meets the openings in the order of the survey.
    let met = 0;
    function gap(
      f: Frame,
      l: number,
      r: number,
      low: number,
      high: number,
      d: number,
      door?: DoorLook,
    ) {
      const index = met++;
      const [x, , z] = f.at(l, 0, d),
        [X, , Z] = f.at(r, 0, d);
      if (recording) survey!.openings.push({ a: [x, -z], b: [X, -Z], low, high, door });
      return { closed: sealed.includes(index), glow: glows?.[index] };
    }
    // Siding around every opening in one straight wall.
    function skin(f: Frame, d = 0, holes: Hole[] = [], [from, to] = [0, eave]) {
      const [x, , z] = f.at(0, 0, d),
        [X, , Z] = f.at(f.length, 0, d);
      const ux = (X - x) / f.length,
        uz = (Z - z) / f.length;
      const gaps = [...holes];
      for (const [i, { a, b, low, high }] of survey!.openings.entries()) {
        if (sealed.includes(i)) continue;
        const [p, q] = [a, b].map(([i, j]) => ({
          u: (i - x) * ux + (-j - z) * uz,
          d: Math.abs((i - x) * uz - (-j - z) * ux),
        }));
        // Another wall can stand in line with this one. Its openings lie past the ends.
        const [left, right] = [Math.max(0, p.u), Math.min(f.length, q.u)];
        if (Math.max(p.d, q.d) < 0.06 && right > left) gaps.push({ left, right, low, high });
      }
      fillAround(f.length, from, to, gaps, ({ left, right, low, high }) =>
        f.face(left, right, low, high, d, color, siding),
      );
    }
    function casing(f: Frame, u: number, y: number, d: number, head: number) {
      for (const side of [-1, 1])
        f.box(
          u + side * 0.52 - 0.05,
          u + side * 0.52 + 0.05,
          y,
          y + head,
          d - 0.02,
          d + 0.055,
          trim,
          finish.paintedWood,
        );
      f.box(
        u - 0.57,
        u + 0.57,
        y + head - 0.1,
        y + head,
        d - 0.02,
        d + 0.055,
        trim,
        finish.paintedWood,
      );
    }
    // An open house hangs the same leaf in the gap. See render/interiors.ts.
    function outerDoor(f: Frame, u: number, y: number, door: DoorLook, d = 0, opens = true) {
      const [l, r, high] = [u - outerDoorHalf, u + outerDoorHalf, y + 2.16];
      const { closed, glow } = opens
        ? gap(f, l, r, y, high, d, door)
        : { closed: true, glow: undefined };
      casing(f, u, y, d, 2.26);
      if (cut && !closed) return;
      const place = { a: onWall(f, l, d), b: onWall(f, r, d), low: y, high, door };
      doorStreet(batch, place, datum, accent);
      doorPaint(batch, place, datum, glow);
    }
    if (garden && !near) {
      for (const [a, b] of wings) {
        const f = frame(batch, point(a, ledge), point(b, ledge));
        const h = Math.min(0.93, 0.34 + Math.max(0, high - ground) * 0.27);
        f.box(0, b - a, -0.15, h, -0.15, 0.13, 0x887d70, finish.stone);
        f.box(-0.025, b - a + 0.025, h, h + 0.095, -0.18, 0.16, 0xbfb6a6, finish.granite);
      }
    }
    function onWall(f: Frame, u: number, d = 0): Point {
      const [x, , z] = f.at(u, 0, d);
      return [x, -z];
    }
    function windowAt(
      f: ReturnType<typeof frame>,
      u: number,
      y: number,
      d: number,
      w = 1.03,
      shade = false,
      painted = false,
    ) {
      const lo = y + 0.68,
        hi = y + 2.35,
        x = u - w / 2,
        X = u + w / 2;
      if (!near) {
        const { closed, glow } = painted ? { closed: true } : gap(f, x, X, lo, hi, d);
        // An open house paints its windows into the batch that fades.
        let target = f;
        if (cut && !closed) {
          const [glassFrame, paintedFrame] = [panes.glass, panes.painted].map((batch) =>
            frame(batch, onWall(f, 0), onWall(f, f.length), false, datum),
          );
          glassFrame.face(x, X, lo, hi, d + 0.03, 0x465059, finish.glass);
          target = paintedFrame;
        }
        target.face(x - 0.1, X + 0.1, lo - 0.1, hi + 0.12, d + 0.025, trim, finish.paintedWood);
        const use = glow === undefined ? "home" : glow ? "lit" : "dark";
        target.room(x, X, lo, hi, d + 0.04, 0x465059, hash + Math.round(u * 57 + y * 13), use);
        return;
      }
      if (shade)
        for (const edge of [x - 0.47, X + 0.14]) {
          f.box(edge, edge + 0.33, lo, hi, d, d + 0.055, accent, finish.paintedWood);
          for (const h of [lo, lo + 0.78, hi - 0.075])
            f.box(
              edge,
              edge + 0.33,
              h,
              h + 0.075,
              d + 0.054,
              d + 0.076,
              accent,
              finish.paintedWood,
            );
        }
      for (const j of [x - 0.066, X + 0.066])
        f.box(j - 0.066, j + 0.066, lo - 0.06, hi + 0.08, d, d + 0.092, trim, finish.paintedWood);
      f.box(x - 0.17, X + 0.17, hi, hi + 0.15, d, d + 0.135, trim, finish.paintedWood);
      f.box(x - 0.18, X + 0.18, lo - 0.11, lo, d, d + 0.17, trim, finish.paintedWood);
      f.box(x, X, y + 1.46, y + 1.52, d + 0.034, d + 0.074, trim, finish.paintedWood);
      f.face(u - 0.018, u + 0.018, y + 1.5, hi, d + 0.058, trim, finish.paintedWood);
    }
    const bay = home.garage
      ? left
        ? r + 1.86
        : l - 1.86
      : left
        ? (width + span) / 2
        : (width - span) / 2;
    const bayBack = home.garage ? -1.18 : wall;
    const half = Math.min(
      home.garage ? 1.66 : porch === "recessed" ? 1.58 : 1.88 + 0.16 * (hash % 4),
      (width - span) / 2 - 0.22,
    );
    const projection = flat ? wall : home.garage ? -0.15 : wall + (square ? 1.27 : 1.02);
    // A shallow bed can fit inside a recessed frontage even when the
    // pavement abuts the original roof envelope. Keep the stoop clear.
    const bedFront = Math.min(foot - 0.14, garden ? ledge - 0.25 : 1.2);
    if (!paired && !home.garage && !flat && bedFront - projection > 0.76) {
      const start = left ? r + 0.2 : 0.12,
        end = left ? width - 0.12 : l - 0.2;
      const front = frame(batch, point(start, bedFront), point(end, bedFront));
      const w = end - start,
        back = projection - bedFront + 0.09;
      const h = garden ? 0.33 : 0.13;
      if (!near) {
        front.box(0, w, -0.16, h, back, 0, 0x61503c, finish.soil);
        front.box(-0.025, w + 0.025, -0.1, h + 0.03, -0.09, 0.03, 0x938975, finish.granite);
      } else if (models)
        plantBorder(models, front.at, "border:" + id, 0, w, back, -0.08, h, 0, true);
    }
    // The rake belongs to the upper wall. Give each projection its own
    // shallow hip, with the back edge tucked against the main roof.
    const roofFront = wall + 0.35;
    function cap(start: number, end: number, back: number, front: number, bevel: number) {
      const inset = Math.min((end - start) * 0.35, bevel + 0.38);
      const a = at(start, eave, back),
        b = at(start + bevel, eave, front);
      const c = at(end - bevel, eave, front),
        d = at(end, eave, back);
      const h = eave + (home.roof === "G" ? 0.29 : 0.14);
      const left = at(start + inset, h, back),
        right = at(end - inset, h, back);
      batch.quad(a, b, left, left, slate, finish.shingle);
      batch.quad(b, c, right, left, slate, finish.shingle);
      batch.quad(c, d, right, right, slate, finish.shingle);
    }
    if (!near && stacked) {
      box(l - 0.12, r + 0.12, eave - 0.12, eave, wall, landing + 0.2, trim, finish.paintedWood);
      cap(l - 0.12, r + 0.12, wall, landing + 0.2, 0);
    }
    if (!near && !flat && home.roof === "F") {
      // The bay covers this part of the wall, and an open one has its room there.
      const [from, to] = paired || home.garage ? [width, width] : [bay - half, bay + half];
      for (const [u, v] of [
        [-0.15, from],
        [to, width + 0.15],
      ])
        if (v > u) box(u, v, eave - 0.48, eave - 0.42, wall, wall + 0.15, trim, finish.paintedWood);
      for (let u = 0.18; u < width; u += 0.68) {
        if (u > from - 0.07 && u < to + 0.07) continue;
        box(
          u - 0.07,
          u + 0.07,
          eave - 0.44,
          eave - 0.25,
          wall,
          wall + 0.18,
          trim,
          finish.paintedWood,
        );
      }
    }
    if (!near) {
      face(0, width, bottom, 0, wall, 0x807970, finish.stone);
      const bay = cut?.bay.length ? [cut.bay[0][0], cut.bay[3][0]] : undefined;
      if (cut) {
        const behind = bay ? [{ left: bay[0], right: bay[1], low: 0, high: eave }] : [];
        skin(frame(batch, a, b, false, datum), wall, behind);
      } else face(0, width, 0, eave, wall, color, siding);
      // Under a roof that follows the walls, each wall has its own eave.
      const shaped = deep && !upper;
      if (shaped)
        body.slice(0, -1).forEach((p, i) => {
          const f = frame(batch, p, body[i + 1], false, datum),
            end = f.length;
          if (end < 0.05) return;
          f.box(-0.02, end + 0.02, eave - 0.22, eave, -0.02, 0.2, trim, finish.paintedWood);
          f.box(
            -0.02,
            end + 0.02,
            eave - 0.08,
            eave + 0.025,
            -0.02,
            0.27,
            trim,
            finish.paintedWood,
          );
        });
      box(
        -0.22,
        width + 0.22,
        // Above the top ceiling, which lies a slab below the eave.
        eave - 0.22,
        eave,
        // It would close the stair to a raised level.
        shaped ? wall - 0.02 : (upper?.front ?? -depth - 0.2),
        roofFront - 0.07,
        trim,
        finish.paintedWood,
      );
      box(
        -0.28,
        width + 0.28,
        eave - 0.08,
        eave + 0.025,
        shaped ? wall - 0.02 : (upper?.front ?? -depth - 0.27),
        roofFront,
        trim,
        finish.paintedWood,
      );
      for (const u of [0, width - 0.13])
        box(u, u + 0.13, 0, eave, wall, wall + 0.065, trim, finish.paintedWood);
      // Keep the base board clear of the door, and of the bay behind it in an open house.
      const [from, to] = bay ?? [width + 0.06, width + 0.06];
      for (const [u, v] of [
        [-0.06, Math.min(from, door - 0.57)],
        [to, door - 0.57],
        [door + 0.57, Math.max(from, door + 0.57)],
        [Math.max(to, door + 0.57), width + 0.06],
      ])
        if (v > u) box(u, v, -0.08, 0.112, wall, wall + 0.08, trim, finish.paintedWood);
      const look = { slate, trim, wall: color, siding, accent };
      if (home.roof === "F") {
        const y = eave + roofBuild;
        const slab = [
          point(-0.3, wall + 0.36),
          point(width + 0.3, wall + 0.36),
          point(width + 0.3, upper?.front ?? -depth - 0.26),
          point(-0.3, upper?.front ?? -depth - 0.26),
        ];
        const roof = shaped ? outset(plate, 0.33) : slab;
        roof.forEach((p, i) => {
          const side = frame(batch, p, roof[(i + 1) % roof.length], false, datum);
          side.face(0, side.length, eave, y, 0, slate);
        });
        // The hatch stands near the usual stair, behind the entry.
        const stair = point(left ? 1.6 : width - 1.6, wall - 5.5);
        furnishRoof(batch, id, roof, y, datum, look, {
          chimney: home.chimney,
          stair,
          bare: !!upper,
        });
      } else {
        const form = home.roof as Pitch,
          rise = fit?.rise ?? roofRise(id, form, width, top - (datum - ground) - eave);
        if (shaped)
          outlineRoof(
            batch,
            { id, ring: plate, datum },
            [point(0, wall), point(width, wall), depth + wall],
            form,
            eave,
            rise,
            look,
            { wall: color, material: siding, gable: gableFinish(id, siding) },
          );
        else
          pitchedRoof(
            batch,
            main,
            id,
            form,
            { width, front: wall, back: -depth, eave, rise },
            look,
          );
        // Clear of a return, the chimney moves toward the front.
        const back = [0.57, 0.45, 0.33, 0.24].find((t) =>
          [0, 1].every((e) => inside(...point(width * 0.58 + e * 0.7, -depth * t), body)),
        );
        if (home.chimney && back)
          chimney(main, width * 0.58, -depth * back, eave - 0.1, eave + rise + 0.66);
      }
      box(l, r, bottom, -0.13, wall, landing, 0x716b63, finish.stone);
      if (home.garage) {
        const start = left ? r + 0.16 : 0.16,
          end = left ? width - 0.16 : l - 0.16;
        const bays = Math.max(1, Math.floor((end - start) / 2.52));
        box(start, end, bottom, 0, wall, bayBack, 0x8d8475, finish.stone);
        box(start, end, 0, eave, wall, bayBack, color, siding);
        box(
          start - 0.12,
          end + 0.12,
          eave - 0.17,
          eave,
          wall,
          bayBack + 0.19,
          trim,
          finish.paintedWood,
        );
        box(
          start - 0.05,
          start + 0.09,
          0,
          eave,
          bayBack - 0.14,
          bayBack + 0.04,
          trim,
          finish.paintedWood,
        );
        for (let i = 0; i < bays; i++) {
          const dx = (end - start) / bays;
          const a = start + i * dx + 0.1,
            b = a + dx - 0.2;
          box(
            a - 0.075,
            b + 0.075,
            -2.74,
            -0.12,
            bayBack,
            bayBack + 0.065,
            trim,
            finish.paintedWood,
          );
          face(a, b, -2.71, -0.18, bayBack + 0.07, 0x79746b);
          for (let j = 0; j < 5; j++) {
            const y = -2.69 + j * 0.5;
            face(a, b, y, y + 0.49, bayBack + 0.08, trim, finish.paintedWood);
            if (j === 4)
              for (let k = 0; k < 4; k++)
                face(
                  a + ((b - a) * (k + 0.1)) / 4,
                  a + ((b - a) * (k + 0.9)) / 4,
                  y + 0.13,
                  y + 0.37,
                  bayBack + 0.085,
                  0x494946,
                  finish.glass,
                );
          }
        }
      }
      if (stacked) {
        for (const [u, v] of [
          [l, door - 1.03],
          [door + 1.03, r],
        ]) {
          if (v - u < 0.18) continue;
          face(u, v, bottom, -0.17, landing + 0.012, trim, finish.lattice);
        }
        for (const u of [l, r]) {
          const side = frame(batch, point(u, wall), point(u, landing), false, datum);
          side.face(0, side.length, bottom, -0.17, u === l ? 0.014 : -0.014, trim, finish.lattice);
        }
      }
      const timber = stacked || porch === "recessed";
      for (let i = 0; i < steps; i++) {
        const d = landing + i * tread,
          y = (-rise * i) / steps;
        box(
          door - 0.86,
          door + 0.86,
          bottom,
          y,
          d,
          d + tread,
          timber ? trim : 0x938c80,
          timber ? finish.paintedWood : finish.concrete,
        );
        if (timber)
          box(
            door - 0.9,
            door + 0.9,
            y - 0.042,
            y + 0.003,
            d,
            d + tread + 0.027,
            0x87634c,
            finish.wood,
          );
      }
      for (const u of [door - 0.94, door + 0.94]) {
        for (let i = 0; i < steps; i++) {
          const d = landing + i * tread,
            h = 0.115 - (rise * i) / steps;
          box(
            u - 0.09,
            u + 0.09,
            bottom,
            h,
            d,
            d + tread,
            timber ? trim : 0x817b73,
            timber ? finish.paintedWood : finish.stone,
          );
        }
        for (let i = 0; i <= steps; i++) {
          const d = landing + i * tread;
          box(
            u - 0.026,
            u + 0.026,
            -0.04 - (rise * i) / steps,
            0.84 - (rise * i) / steps,
            d - 0.025,
            d + 0.025,
            accent,
          );
        }
        if (timber)
          box(
            u - 0.064,
            u + 0.064,
            -rise,
            0.93 - rise,
            foot - 0.068,
            foot + 0.068,
            trim,
            finish.paintedWood,
          );
        const rail = timber ? 0x78523c : hash % 3 ? accent : trim;
        batch.quad(
          at(u - 0.04, 0.9 - rise, foot),
          at(u + 0.04, 0.9 - rise, foot),
          at(u + 0.04, 0.9, landing),
          at(u - 0.04, 0.9, landing),
          rail,
        );
        for (const side of [-0.04, 0.04]) {
          const x = u + side;
          batch.quad(
            at(x, 0.825 - rise, foot),
            at(x, 0.825, landing),
            at(x, 0.9, landing),
            at(x, 0.9 - rise, foot),
            rail,
          );
        }
      }
    }
    if (home.garage) {
      const front = frame(batch, a, b, false, datum);
      const center = left ? width - 1.73 : 1.73;
      for (let j = 0; j < home.floors; j++)
        for (const offset of [-0.55, 0.55])
          windowAt(front, center + offset, j * storey, bayBack, 0.86);
      const side = left ? width - 0.16 : 0.16;
      const f = left
        ? frame(batch, point(side, bayBack), point(side, wall), false, datum)
        : frame(batch, point(side, wall), point(side, bayBack), false, datum);
      for (let j = 0; j < home.floors; j++) windowAt(f, f.length * 0.5, j * storey, 0, 0.82);
      if (near && models) {
        f.box(0.32, 0.41, -rise, eave - 0.12, 0, 0.14, trim, finish.metal);
        f.box(0.39, 2.42, -0.36, -0.32, 0, 0.075, 0x5f625d, finish.metal);
        for (let j = 0; j < home.floors; j++)
          models.place(
            serviceBox,
            f.at(1.4 + j * 0.45, -1.9, 0),
            Math.atan2(-dx, dz) + (left ? Math.PI : 0),
          );
      }
    }
    if (flat) {
      const front = frame(batch, a, b, false, datum);
      for (let j = 0; j < home.floors; j++)
        for (const offset of [-0.68, 0.68]) windowAt(front, bay + offset, j * storey, wall, 1);
    } else {
      if (paired) {
        const center = l / 2;
        for (const u of [center, width - center]) drawBay(u, Math.min(2.15, center - 0.14));
        if (l > 8) {
          const front = frame(batch, a, b, false, datum);
          for (const u of [1.1, l - 1.05, r + 1.05, width - 1.1])
            for (let j = 0; j < home.floors; j++) windowAt(front, u, j * storey, wall);
        }
      } else drawBay(bay, half);
    }
    function drawBay(center: number, radius: number) {
      const bevel = square ? 0 : paired ? Math.min(0.83, radius - 0.53) : 0.83;
      if (!near)
        cap(
          center - radius - 0.14,
          center + radius + 0.14,
          bayBack,
          projection + 0.14,
          bevel + (square ? 0 : 0.08),
        );
      const fronts = [
        [center - radius, bayBack],
        [center - radius + bevel, projection],
        [center + radius - bevel, projection],
        [center + radius, bayBack],
      ];
      if (survey && !panes) survey.bay = fronts as Spot[];
      for (let i = 0; i < 3; i++) {
        const [x, d] = fronts[i],
          [X, D] = fronts[i + 1];
        const side = frame(batch, point(x, d), point(X, D), false, datum);
        if (!near) {
          if (!home.garage) side.face(0, side.length, bottom, 0, 0, 0x837d72, finish.stone);
          if (cut) skin(side);
          else side.face(0, side.length, 0, eave, 0, color, siding);
          side.box(0, side.length, eave - 0.22, eave, 0, 0.14, trim, finish.paintedWood);
          side.box(0, 0.105, 0, eave, 0, 0.06, trim, finish.paintedWood);
          for (let j = 0; j < home.floors; j++)
            side.box(
              0,
              side.length,
              j * storey - 0.07,
              j * storey + 0.09,
              0,
              0.075,
              trim,
              finish.paintedWood,
            );
        }
        for (let j = 0; j < home.floors; j++) {
          const y = j * storey;
          if (square && i !== 1) continue;
          if (!near && (paired || porch === "recessed") && home.updated) {
            side.face(0, side.length, y + 0.09, y + 0.57, 0.02, trim, finish.paintedWood);
            for (const u of [0.13, side.length - 0.13])
              side.box(u - 0.055, u + 0.055, y, y + storey, 0, 0.092, trim, finish.paintedWood);
          }
          if (side.length > 2.18)
            for (const s of [-0.55, 0.55]) windowAt(side, side.length / 2 + s, y, 0, 0.88);
          else windowAt(side, side.length / 2, y, 0, Math.min(1.2, side.length - 0.34));
        }
      }
    }
    // Join each surveyed return to its neighbors. Openings fit a single
    // plane, so their sills cannot bridge an inside corner.
    let service = false;
    // The part of a wall that a raised level stands on.
    function above(f: Frame, count: number) {
      if (!upper) return;
      const [p, q] = [0, f.length].map((u) => {
        const [x, z] = onWall(f, u);
        return upper.front - ((x - a[0]) * dz - (z - a[1]) * dx);
      });
      // Distance behind the front wall of the level, along this wall.
      const meets = (f.length * p) / (p - q);
      const [from, to] = [p < 0 ? meets : 0, q < 0 ? meets : f.length];
      if (Math.max(p, q) <= 0 || to - from < 0.05) return;
      const part = frame(batch, onWall(f, from), onWall(f, to), false, datum);
      if (!near) {
        if (cut) skin(part, 0, [], [eave, upper.crown]);
        else part.face(0, to - from, eave, upper.crown, 0, color, siding);
        part.box(0, 0.115, eave, upper.crown, 0, 0.048, trim, finish.paintedWood);
      }
      const spacing = f.length / count;
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) * spacing;
        if (f.length > 1.18 && u - 0.75 > from && u + 0.75 < to)
          windowAt(f, u, home.floors * storey, 0, Math.min(0.98, f.length - 0.38));
      }
    }
    function elevation(start: Point, end: Point, rear = false) {
      const f = frame(batch, start, end, false, datum);
      const w = f.length;
      // Bays divide the whole width of the house at the back, so a side wall that
      // steps in leaves the windows where they are.
      const [whole, wallStart] = rear ? [width, back.from] : [w, 0];
      const count = Math.max(1, Math.floor(whole / 3.05));
      const spacing = whole / count;
      const within = (u: number, margin = 0) =>
        Math.min(w - margin, Math.max(margin, u - wallStart));
      // A steep lot uncovers a walk-out storey. Step the siding and its windows
      // down each bay of a side wall, or level along the back of the house.
      const drops = Array.from({ length: count + 1 }, (_, i) => {
        const [x, , z] = f.at(within(i * spacing), 0, 0);
        return datum - grade(x, -z);
      });
      const exposure = (i: number) =>
        rear ? Math.min(...drops) : Math.min(drops[i], drops[i + 1]);
      if (!near) {
        for (let i = 0; i < count; i++) {
          const l = within(i * spacing),
            r = within((i + 1) * spacing),
            open = exposure(i);
          const sill = exposedStoreys(open, storey, walkout) ? 0.35 - open : 0;
          f.face(l, r, bottom, sill, 0, 0x8a7f71, finish.stone);
          if (sill) f.face(l, r, sill, 0, 0, color, siding);
          f.box(l, r, sill - 0.075, sill + 0.085, 0, 0.045, trim, finish.paintedWood);
          if (sill && (!i || i === count - 1))
            for (const u of i ? [r - 0.115] : count > 1 ? [l] : [l, r - 0.115])
              f.box(u, u + 0.115, sill, 0, 0, 0.048, trim, finish.paintedWood);
        }
        if (cut) skin(f);
        else f.face(0, w, 0, eave, 0, color, siding);
        f.box(0, Math.min(w, 0.115), 0, eave, 0, 0.048, trim, finish.paintedWood);
      }
      above(f, count);
      if (w < 1.18) return;
      const hidden = (u: number, half = 0) => {
        if (rear || !covered) return false;
        return [-half, 0, half].some((offset) => {
          const [x, , z] = f.at(u + offset, 0, 0.3);
          return covered!(x, -z);
        });
      };
      const exit = rear ? (balcony?.bay ?? Math.floor(count / 2)) : -1;
      for (let i = 0; i < count; i++) {
        const cellars = exposedStoreys(exposure(i), storey, walkout);
        const paired = spacing > 3.45 && (style + i) % 3 === 0;
        const size = paired ? 0.85 : Math.min(0.98, w - 0.38);
        const middle = (i + 0.5) * spacing,
          u = within(middle, Math.min(w / 2, size / 2 + (paired ? 0.72 : 0.18)));
        // A window slides a little to clear a corner. Past that its bay has none.
        if (rear && count > 1 && i !== exit && Math.abs(u + wallStart - middle) > 0.4) continue;
        // A neighbor can cover one window of a pair.
        const windows = (paired ? [-0.54, 0.54] : [0]).filter(
          (offset) => !hidden(u + offset, size / 2),
        );
        if (!windows.length) continue;
        for (let j = -cellars; j < home.floors; j++) {
          if (i === exit && j === -cellars && cellars) {
            // The lowest rear door opens straight onto the yard.
            if (!near) {
              const [x, , z] = f.at(u, 0, 0),
                y = grade(x, -z) - datum + 0.06;
              f.box(u - 0.57, u + 0.57, y - 0.4, y, 0, 0.42, 0x938c80, finish.concrete);
              outerDoor(f, u, y, { glass: "half", variant: hash + 7 }, 0, false);
            }
            continue;
          }
          if (rear && balcony && i === balcony.bay && j >= balcony.first) {
            if (!near)
              outerDoor(f, balcony.door - back.from, j * storey, {
                glass: rearGlass,
                variant: hash + j,
              });
            continue;
          }
          for (const offset of windows)
            windowAt(f, u + offset, j * storey, 0, size, !paired && shutters && spacing > 2.5);
          if (near && j > 0 && !paired && spacing > 2 && (style + i * 7 + j * 13) % 19 === 0) {
            const y = j * storey + 0.7;
            f.box(u - 0.32, u + 0.32, y, y + 0.36, 0.02, 0.38, 0xc7c3b7, finish.metal);
            f.face(u - 0.285, u + 0.285, y + 0.037, y + 0.32, 0.386, 0x424743);
            for (let k = 1; k < 7; k++)
              f.face(u - 0.28, u + 0.28, y + k * 0.046, y + k * 0.046 + 0.015, 0.391, 0xaaa79d);
          }
        }
        if (!near) {
          const [x, , z] = f.at(u, 0, 0);
          if (cellars || grade(x, -z) > datum - 1.02) continue;
          f.face(u - 0.57, u + 0.57, -0.86, -0.24, 0.02, trim);
          f.face(u - 0.48, u + 0.48, -0.79, -0.32, 0.035, 0x363936);
          f.face(u - 0.02, u + 0.02, -0.79, -0.32, 0.048, trim);
        }
      }
      if (near && models && service && w > 2.55 && !hidden(0.21)) {
        service = false;
        const yaw = Math.atan2(end[1] - start[1], end[0] - start[0]);
        const u = 0.21;
        const [x, , z] = f.at(u, 0, 0);
        const base = grade(x, -z) - datum;
        f.box(u - 0.045, u + 0.045, base + 0.15, eave - 0.12, 0, 0.123, trim, finish.metal);
        for (let h = base + 0.4; h < eave - 0.25; h += 2.35)
          f.box(u - 0.067, u + 0.067, h, h + 0.038, 0, 0.14, 0x88857d, finish.metal);
        if (w > 3.4) {
          f.box(0.31, 0.34, base + 1.6, storey * 1.68, 0, 0.056, 0x575756, finish.metal);
          f.box(0.31, 0.99, base + 1.6, base + 1.64, 0, 0.08, 0x575756, finish.metal);
          for (let j = 0; j < Math.min(2, home.floors); j++)
            models.place(serviceBox, f.at(0.55 + j * 0.395, Math.min(base, 0.62 - 1.8), 0), yaw);
        }
      }
    }
    for (const edge of [rightSide, leftSide]) {
      service = true;
      for (let i = 1; i < edge.length; i++) {
        if (edge === rightSide) elevation(edge[i - 1], edge[i]);
        else elevation(edge[i], edge[i - 1]);
      }
    }
    service = false;
    elevation(rightSide.at(-1)!, leftSide.at(-1)!, true);
    // The scan has nine boards across two metres. Run the grain along
    // each member and stagger the cuts so adjacent pickets age differently.
    function member(
      f: Frame,
      l: number,
      r: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      deck = false,
    ) {
      if ((painted && !deck) || (f === main && porch !== "open"))
        return f.box(l, r, lo, hi, back, front, trim, finish.paintedWood);
      const first = batch.courses.length;
      f.box(l, r, lo, hi, back, front, lumber, finish.wood);
      grain(f, first, l, r, lo, hi, back, front, deck);
    }
    function grain(
      f: Frame,
      first: number,
      l: number,
      r: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      deck = false,
    ) {
      const vertical = hi - lo > Math.max(r - l, front - back);
      const lateral = r - l > front - back;
      const cut = Math.round(37 * l + 53 * back + 11 * lo) + (stain % 997);
      const offset = (((cut % 9) + 0.5) * 2) / 9;
      const [ox, , oz] = f.at(0, 0, 0),
        [ex, , ez] = f.at(1, 0, 0);
      const ux = ex - ox,
        uz = ez - oz;
      for (let k = first; k < batch.courses.length; k += 3) {
        const x = batch.positions[k] - ox,
          z = batch.positions[k + 2] - oz;
        const u = x * ux + z * uz,
          v = z * ux - x * uz,
          h = batch.positions[k + 1] - datum;
        const across = vertical ? u - l + v - back : lateral ? h - lo + v - back : h - lo + u - l;
        batch.courses[k] = offset + (deck ? across : across * 0.53 - 0.07);
        batch.courses[k + 1] = (vertical ? h : lateral ? u : v) + (cut % 17) * 0.317;
        batch.courses[k + 2] = finish.timber;
      }
    }
    // The front of a raised level: a door onto the lower roof, its landing and a
    // chimney, as photographed at 17 Parker Hill Avenue.
    if (upper && !near) {
      const { front: d, crown } = upper,
        y = home.floors * storey,
        roof = lowerRoof({ floors: home.floors, storey }),
        f = frame(batch, a, b, false, datum);
      // Positions count from the entry side, as they do indoors.
      const across = (s: number, S: number) =>
        left ? ([s, S] as const) : ([width - S, width - s] as const);
      const u = left ? roofDoor : width - roofDoor;
      if (cut) skin(f, d, [], [eave, crown]);
      else f.face(0, width, eave, crown, d, color, siding);
      outerDoor(f, u, y, { glass: "grid", variant: hash + 11, color: 0xe9e8e3 }, d);
      for (const [l, r] of [across(0, 0.13), across(width - 0.13, width)])
        f.box(l, r, eave, crown, d, d + 0.065, trim, finish.paintedWood);
      // A deep metal edge hangs over the walls below the upper roof.
      f.box(
        -0.24,
        width + 0.24,
        crown - 0.22,
        crown + 0.16,
        -depth - 0.24,
        d + 0.26,
        0xc6c9c9,
        finish.metal,
      );
      const top = [
        point(-0.24, d + 0.26),
        point(width + 0.24, d + 0.26),
        point(width + 0.24, -depth - 0.24),
        point(-0.24, -depth - 0.24),
      ];
      const look = { slate, trim, wall: color, siding, accent };
      furnishRoof(batch, id + ":upper", top, crown + 0.17, datum, look, { bare: true });
      const [pipe] = across(3.6, 3.7);
      f.box(pipe, pipe + 0.1, crown + 0.16, crown + 0.95, d - 0.7, d - 0.6, 0xe4e3dd);
      const [stack] = across(roofChimney.left, roofChimney.right);
      chimney(
        f,
        stack,
        d,
        roof - 0.05,
        crown + 1.15,
        roofChimney.right - roofChimney.left,
        roofChimney.deep,
      );
      // A lantern beside the door and a floodlight toward the chimney.
      const [lamp, flood] = [across(0.56, 0.7)[0], across(3.1, 3.36)[0]];
      f.box(lamp, lamp + 0.14, y + 1.55, y + 1.86, d, d + 0.16, 0x2b2c2b, finish.metal);
      f.box(flood, flood + 0.26, y + 1.72, y + 1.86, d, d + 0.14, 0xdedcd4, finish.metal);

      const { left: s, right: S, deep, tread: run } = roofLanding,
        [l, r] = across(s, S),
        out = d + deep;
      const board = (l: number, r: number, lo: number, hi: number, back: number, front: number) =>
        member(f, l, r, lo, hi, back, front, true);
      const rows = Math.round(deep / 0.14);
      for (let i = 0; i < rows; i++) {
        const v = d + (deep * i) / rows;
        board(l, r, y - 0.045, y - 0.01, v + 0.003, v + deep / rows - 0.003);
      }
      board(l, r, roof, y - 0.05, out - 0.05, out - 0.01);
      for (const [p, P] of [across(s, s + 0.04), across(S - 0.04, S)])
        board(p, P, roof, y - 0.05, d + 0.02, out - 0.05);
      for (const [[p, P], v] of [
        [across(s, s + 0.09), out - 0.09],
        [across(S - 0.09, S), out - 0.09],
        [across(s, s + 0.09), d + 0.02],
      ] as const)
        board(p, P, roof, y + 1, v, v + 0.09);
      // Rails along the front and the side nearer the corner of the house.
      const [side, edge] = across(s + 0.02, s + 0.07);
      for (const h of [0.1, 0.88]) {
        board(l + 0.09, r - 0.09, y + h, y + h + 0.07, out - 0.07, out - 0.02);
        board(side, edge, y + h, y + h + 0.07, d + 0.11, out - 0.09);
      }
      for (let v = l + 0.2; v < r - 0.14; v += 0.14)
        board(v - 0.018, v + 0.018, y + 0.17, y + 0.88, out - 0.063, out - 0.027);
      for (let v = d + 0.24; v < out - 0.14; v += 0.14)
        board(side + 0.007, edge - 0.007, y + 0.17, y + 0.88, v - 0.018, v + 0.018);
      const [near, far] = across(S, S + run);
      board(near, far, roof, (roof + y) / 2, d + 0.3, out - 0.2);
    }
    if (balcony) {
      const rear = frame(batch, point(width, -depth), point(0, -depth), false, datum);
      const { left: a, right: b, reach, first, chamfer, covered: roofed, steps } = balcony;
      // Outer edges in order from the left return to the right one.
      const size = chamfer?.size ?? 0,
        atLeft = chamfer?.side === "left";
      const outer: Point[] = [
        [a, 0],
        ...(chamfer && atLeft
          ? ([
              [a, reach - size],
              [a + size, reach],
            ] as Point[])
          : [[a, reach] as Point]),
        ...(chamfer && !atLeft
          ? ([
              [b - size, reach],
              [b, reach - size],
            ] as Point[])
          : [[b, reach] as Point]),
        [b, 0],
      ];
      // Fill a level polygon, split where the cut corner begins.
      const level = (y: number, over: number, tint: number, kind: number) => {
        const from = batch.courses.length;
        const [l, r, d] = [a - over, b + over, reach + over];
        const quad = (points: Point[]) =>
          batch.quad(
            rear.at(points[0][0], y, points[0][1]),
            rear.at(points[1][0], y, points[1][1]),
            rear.at(points[2][0], y, points[2][1]),
            rear.at(points[3][0], y, points[3][1]),
            tint,
            kind,
          );
        if (!chamfer)
          quad([
            [l, 0],
            [r, 0],
            [r, d],
            [l, d],
          ]);
        else if (atLeft) {
          quad([
            [l + size, 0],
            [r, 0],
            [r, d],
            [l + size, d],
          ]);
          quad([
            [l, 0],
            [l + size, 0],
            [l + size, d],
            [l, d - size],
          ]);
        } else {
          quad([
            [l, 0],
            [r - size, 0],
            [r - size, d],
            [l, d],
          ]);
          quad([
            [r - size, 0],
            [r, 0],
            [r, d - size],
            [r - size, d],
          ]);
        }
        return from;
      };
      const sides = outer.slice(1).map((p, i) => {
        const q = outer[i];
        return frame(batch, rearPoint(...q), rearPoint(...p), false, datum);
      });
      const backSide = atLeft ? 2 : 1;
      // The lowest rail opens at the head of the steps.
      const rails = (j: number, i: number, from: number, to: number) => {
        if (j || i !== backSide || !steps) return [[from, to]];
        const start = outer[i][0];
        return [
          [from, steps.left - start],
          [steps.right - start, to],
        ];
      };
      // Railings and rims face away from the deck.
      const inset = 0.09;
      const posts = sides.flatMap((f, i) => {
        if (!i) return [];
        const [p, q] = [outer[i], outer[i + 1]];
        if (i === sides.length - 1) return [[f, inset] as const];
        const n = postSpaces(Math.hypot(q[0] - p[0], q[1] - p[1]));
        return Array.from({ length: n }, (_, k) => [f, k ? (f.length * k) / n : inset] as const);
      });
      if (!near) {
        const top = roofed ? eave - 0.15 : (home.floors - 1) * storey + 1.12;
        if (roofed) {
          level(eave, 0.1, slate, finish.metal);
          level(eave - 0.18, 0.1, trim, finish.paintedWood);
          for (const f of sides)
            f.box(-0.06, f.length + 0.06, eave - 0.2, eave, -0.06, 0.1, trim, finish.paintedWood);
        }
        for (const [f, u] of posts) {
          const [x, , z] = f.at(u, 0, -inset);
          const base = grade(x, -z) - datum;
          member(f, u - 0.075, u + 0.075, base - 0.1, top, -inset - 0.075, -inset + 0.075);
        }
      }
      for (let j = first; j < home.floors; j++) {
        const y = j * storey;
        if (!near) {
          for (const h of [y - 0.045, y]) {
            const from = level(h, 0, lumber, finish.wood);
            grain(rear, from, a, b, h, h, 0, reach, true);
          }
          for (const [i, f] of sides.entries()) {
            member(f, 0, f.length, y - 0.25, y - 0.01, -0.05, 0.012);
            for (const [l, r] of rails(j, i, 0.02, f.length - 0.02))
              for (const h of [0.1, 0.98])
                member(f, l, r, y + h, y + h + 0.085, -inset - 0.05, -inset + 0.05);
          }
          continue;
        }
        for (const [i, f] of sides.entries())
          for (let u = 0.18; u < f.length - 0.1; u += 0.16)
            if (rails(j, i, 0, f.length).some(([l, r]) => u > l && u < r))
              member(f, u - 0.025, u + 0.025, y + 0.18, y + 0.98, -inset - 0.025, -inset + 0.025);
        // Joists carry the boards out from the house, open to the deck below.
        for (let u = a + 0.42; u < b - 0.1; u += 0.41) {
          const cut = atLeft ? a + size - u : u - b + size;
          const end = reach - 0.05 - (chamfer ? Math.max(0, cut) : 0);
          member(rear, u - 0.022, u + 0.022, y - 0.235, y - 0.045, 0, end);
        }
      }
      if (steps) {
        const { left, right, count, rise, tread } = steps,
          run = (count - 1) * tread,
          // The line through the back of every tread.
          slope = (d: number) => -rise * (1 + d / tread);
        // A board that follows the flight, from one height above it to another.
        const pitched = (u: number, U: number, lo: number, hi: number, from: number) => {
          const start = batch.courses.length;
          const p = (u: number, h: number, d: number) => rear.at(u, slope(d) + h, reach + d);
          const tint = painted ? trim : lumber,
            kind = painted ? finish.paintedWood : finish.wood;
          for (const h of [lo, hi])
            batch.quad(p(u, h, run), p(U, h, run), p(U, h, from), p(u, h, from), tint, kind);
          for (const v of [u, U])
            batch.quad(p(v, lo, run), p(v, lo, from), p(v, hi, from), p(v, hi, run), tint, kind);
          batch.quad(p(u, lo, run), p(U, lo, run), p(U, hi, run), p(u, hi, run), tint, kind);
          if (!painted) grain(rear, start, u, U, lo, hi, reach, reach + run);
        };
        for (const side of [left, right]) {
          const [u, U] = side === left ? [side, side + 0.045] : [side - 0.045, side];
          if (!near) {
            pitched(u, U, -0.12, 0.13, 0);
            // Two steps need no handrail, only an end to the one above.
            member(
              rear,
              u - 0.02,
              U + 0.02,
              -0.25,
              1.08,
              reach - inset - 0.045,
              reach - inset + 0.04,
            );
            if (count > 2) {
              const foot = reach + run;
              const [x, , z] = rear.at(u, 0, foot);
              const base = Math.min(slope(run), grade(x, -z) - datum) - 0.1;
              member(rear, u - 0.02, U + 0.02, base, slope(run) + 1.12, foot - 0.09, foot);
              pitched(u - 0.01, U + 0.01, 0.96, 1.045, -inset);
            }
          } else if (count > 2)
            for (let d = 0.08; d < run - 0.12; d += 0.14)
              member(
                rear,
                u + 0.004,
                U - 0.004,
                slope(d) + 0.12,
                slope(d) + 0.97,
                reach + d - 0.018,
                reach + d + 0.018,
              );
        }
        if (!near)
          for (let i = 1; i < count; i++)
            member(
              rear,
              left + 0.045,
              right - 0.045,
              -i * rise - 0.045,
              -i * rise,
              reach + (i - 1) * tread,
              reach + i * tread + 0.025,
              true,
            );
      }
    }
    for (let j = 0; j < home.floors; j++) {
      const y = j * storey;
      if (!stacked && j) {
        windowAt(frame(batch, a, b, false, datum), door, y, wall, 1.3, shutters);
        continue;
      }
      if (j && porch === "enclosed") {
        if (!near) {
          box(l, r, y - 0.18, y + 0.62, wall, landing + 0.07, trim, finish.paintedWood);
          box(l, r, y + 0.62, y + storey - 0.05, wall, landing, color, siding);
          box(
            l - 0.1,
            r + 0.1,
            y + storey - 0.23,
            y + storey,
            wall,
            landing + 0.19,
            trim,
            finish.paintedWood,
          );
        }
        const front = frame(batch, a, b, false, datum);
        const step = (r - l - 0.3) / 3;
        for (let n = 0; n < 3; n++)
          windowAt(front, l + 0.15 + (n + 0.5) * step, y, landing, step - 0.18, false, true);
        continue;
      }
      if (!near) {
        box(l - 0.1, r + 0.1, y - 0.19, y, wall, landing + 0.11, 0x91877b, finish.wood);
        box(
          l - 0.16,
          r + 0.16,
          y + storey - 0.27,
          y + storey - 0.08,
          wall,
          landing + 0.18,
          trim,
          finish.paintedWood,
        );
        for (const u of [l + 0.12, r - 0.12])
          member(main, u - 0.096, u + 0.096, y, y + storey - 0.25, landing - 0.21, landing - 0.02);
        if (paired) {
          const y = storey - 0.05;
          for (const side of [-1, 1]) {
            const e = door + side * 1.86;
            batch.quad(
              at(e, y, landing + 0.19),
              at(door, y + 0.66, landing + 0.19),
              at(door, y + 0.66, wall),
              at(e, y, wall),
              slate,
            );
            batch.quad(
              at(e, y - 0.12, landing + 0.21),
              at(door, y + 0.55, landing + 0.21),
              at(door, y + 0.72, landing + 0.21),
              at(e, y + 0.03, landing + 0.21),
              trim,
              finish.paintedWood,
            );
          }
          batch.quad(
            at(l - 0.18, y - 0.1, landing + 0.2),
            at(r + 0.18, y - 0.1, landing + 0.2),
            at(door, y + 0.55, landing + 0.2),
            at(door, y + 0.55, landing + 0.2),
            trim,
            finish.paintedWood,
          );
        }
        const front = frame(batch, point(0, wall), point(width, wall), false, datum);
        outerDoor(front, door, y, { glass: frontGlass, variant: hash + j });
      } else {
        const lamp = landing - 0.65;
        box(
          door - 0.14,
          door + 0.14,
          y + storey - 0.34,
          y + storey - 0.255,
          lamp - 0.14,
          lamp + 0.14,
          0x353633,
          finish.metal,
        );
        box(
          door - 0.105,
          door + 0.105,
          y + storey - 0.44,
          y + storey - 0.34,
          lamp - 0.105,
          lamp + 0.105,
          0xe0d6b7,
          finish.litTrim,
        );
        if (!j)
          for (let i = 0; i < home.floors; i++) {
            const h = 1.12 + i * 0.21;
            box(door - 0.98, door - 0.7, h, h + 0.175, wall, wall + 0.15, 0x393a39, finish.metal);
            face(door - 0.92, door - 0.76, h + 0.04, h + 0.092, wall + 0.16, 0xdfd7b8);
          }
        for (const [u, v] of j
          ? [[l, r]]
          : [
              [l, door - 0.82],
              [door + 0.82, r],
            ]) {
          for (const h of [0.12, 0.92])
            member(main, u, v, y + h, y + h + 0.084, landing - 0.16, landing - 0.035);
          for (let s = u + 0.09; s < v; s += 0.145)
            member(main, s - 0.022, s + 0.022, y + 0.16, y + 0.94, landing - 0.12, landing - 0.075);
        }
        for (const u of [l + 0.12, r - 0.12]) {
          for (const h of [0, storey - 0.4])
            member(
              main,
              u - 0.145,
              u + 0.145,
              y + h,
              y + h + 0.14,
              landing - 0.26,
              landing + 0.025,
            );
          for (let d = wall + 0.11; d < landing - 0.19; d += 0.15)
            member(main, u - 0.02, u + 0.02, y + 0.16, y + 0.95, d - 0.018, d + 0.018);
          for (const h of [0.13, 0.94])
            member(main, u - 0.04, u + 0.04, y + h, y + h + 0.08, wall, landing - 0.15);
        }
      }
    }
  }
  // Measure the finished shell for a floor plan. Call after the rear porch is
  // fitted. Garages and paired entries stay closed.
  function shell(): Shell | undefined {
    if (home.garage || paired || crowded) return;
    survey = { openings: [], bay: [] };
    recording = true;
    draw(new Batch(), false);
    recording = false;
    const { openings, bay } = survey;
    const spot = (u: number, d: number): Spot => [left ? u : width - u, wall - d];
    const order = (spots: Spot[]) => (left ? spots : spots.reverse());
    const local = (x: number, z: number) =>
      spot((x - a[0]) * dx + (z - a[1]) * dz, (x - a[0]) * dz - (z - a[1]) * dx);
    const sides = [leftSide, rightSide].map((edge) => edge.map((p) => local(...p)));
    const span = (u: number, v: number) => {
      const [p, q] = [spot(u, 0)[0], spot(v, 0)[0]];
      return { left: Math.min(p, q), right: Math.max(p, q) };
    };
    return {
      id,
      datum,
      storey,
      floors: home.floors,
      raised: upper && wall - upper.front,
      assessed: home.assessed,
      width,
      depth: depth + wall,
      sides: left ? [sides[0], sides[1]] : [sides[1], sides[0]],
      bay: order(bay.map(([u, d]) => spot(u, d))),
      entry: spot(door, 0)[0],
      porch:
        porch === "open"
          ? { ...span(l + 0.16, r - 0.16), front: wall - landing + 0.2, back: 0, first: 0 }
          : undefined,
      rear: balcony && {
        ...span(width - balcony.left - 0.16, width - balcony.right + 0.16),
        front: depth + wall,
        back: depth + wall + balcony.reach - deckEdge,
        chamfer: balcony.chamfer && {
          high: (balcony.chamfer.side === "left") === left,
          size: balcony.chamfer.size,
        },
        first: balcony.first,
        steps: balcony.steps && {
          ...balcony.steps,
          ...span(width - balcony.steps.left, width - balcony.steps.right),
        },
        door: spot(width - balcony.door, 0)[0],
      },
      openings,
      accent,
      point: ([s, t]) => point(left ? s : width - s, wall - t),
      local,
    };
  }
  return {
    draw,
    shell,
    glow(lamps: (boolean | undefined)[]) {
      glows = lamps;
    },
    adjoin(test: (x: number, z: number) => boolean | undefined, overlapped: boolean) {
      covered = test;
      crowded = overlapped;
    },
    support,
    // Where the steps must end to leave a way past the building in front of them.
    stepsClear(taken: (x: number, z: number) => boolean | undefined) {
      for (let d = 0.3; d < foot + passage; d += 0.05)
        for (let u = door - 1.05; u < door + 1.06; u += 0.15)
          if (taken(...point(u, d))) return d - passage;
    },
    footprint,
    body,
    // A side wall steps in farther than the eaves reach.
    deep,
    plate,
    eaves: datum + eave,
    // Top of the highest rooms.
    crown: datum + (upper?.crown ?? eave),
    fitRear,
    get balcony() {
      return balcony;
    },
  };
}
