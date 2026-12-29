import { grade, inside, random, type Point } from "../generation/geography.ts";

import { bodyRadius } from "../generation/contacts.ts";
import { fittings } from "./fittings.ts";
import { interiorContact } from "./support.ts";
import {
  hasWindow,
  inset,
  outerDoorHalf,
  partitionThickness,
  shellThickness,
  within,
  type Level,
  type Partition,
  type Plan,
  type Room,
  type RoomKind,
  type Shell,
  type Spot,
  type Stair,
} from "./plan.ts";

const doorWidth = 0.92,
  tread = 0.26,
  half = partitionThickness / 2,
  near = shellThickness;
type Opened = [at: number, width?: number];
const across = (t: number, left: number, right: number, ...doors: Opened[]): Partition => ({
  a: [left, t],
  b: [right, t],
  doors: doors.map(([s, width = doorWidth]) => ({ at: s - left, width })),
});
const along = (s: number, front: number, back: number, doors: number[]): Partition => ({
  a: [s, front],
  b: [s, back],
  doors: doors.map((t) => ({ at: t - front, width: doorWidth })),
});

// Surveyed side walls drift by a few centimeters over a long run. Inner walls
// are straight, on the deeper side of the drift, and keep only the real steps.
function straighten(edge: Spot[], sign: number): Spot[] {
  const runs: { from: number; to: number; s: number; S: number }[] = [];
  for (let i = 1; i < edge.length; i++) {
    const [[s, from], [S, to]] = [edge[i - 1], edge[i]];
    if (to - from < 0.01) continue;
    const last = runs.at(-1);
    let run = { from, to, s, S };
    if (to - from > 0.9 && Math.abs(S - s) <= 0.25) {
      const deep = sign * Math.max(sign * s, sign * S);
      run = { from, to, s: deep, S: deep };
    }
    // Small steps between straight runs disappear into the wall.
    if (last && last.s === last.S && run.s === run.S && Math.abs(last.s - run.s) < 0.2) {
      last.s = last.S = sign * Math.max(sign * last.s, sign * run.s);
      last.to = to;
    } else runs.push(run);
  }
  // A slanted step starts and ends on the straight walls beside it. Without this
  // it leaves a spur, and the inner wall cuts across the real corner.
  runs.forEach((run, i) => {
    if (run.s === run.S) return;
    const { from, to, s, S } = run;
    const meet = (wall: number) => from + ((wall - s) / (S - s)) * (to - from);
    const [before, after] = [runs[i - 1], runs[i + 1]];
    if (before && before.s === before.S && (before.s - s) * (before.s - S) < 0) {
      run.s = before.s;
      run.from = before.to = meet(before.s);
    }
    if (after && after.s === after.S && (after.s - s) * (after.s - S) < 0) {
      run.S = after.s;
      run.to = after.from = meet(after.s);
    }
  });
  return runs.flatMap(({ from, to, s, S }): Spot[] => [
    [s, from],
    [S, to],
  ]);
}

function innerWalls({ sides, bay, depth, width }: Shell) {
  const [entry, far] = [straighten(sides[0], 1), straighten(sides[1], -1)];
  const outline = [...bay, ...far, [width, depth] as Spot, [0, depth] as Spot, ...entry.reverse()];
  // Neighboring walls need different directions to meet at a corner.
  const ring = outline.filter((p, i) => {
    const q = outline[(i + 1) % outline.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02;
  });
  const corners = ring.filter((q, i) => {
    const p = ring.at(i - 1)!,
      r = ring[(i + 1) % ring.length];
    const turn = (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
    return (
      Math.abs(turn) >
      0.01 * Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(r[0] - q[0], r[1] - q[1])
    );
  });
  return inset(corners, shellThickness);
}

// Both side walls as functions of the depth, from the inner outline.
function sidesOf(envelope: Spot[]) {
  const span = (t: number) => {
    let left = Infinity,
      right = -Infinity;
    envelope.forEach(([s, u], i) => {
      const [S, U] = envelope[(i + 1) % envelope.length];
      if ((u > t && U > t) || (u < t && U < t)) return;
      const ends = u === U ? [s, S] : [s + ((S - s) * (t - u)) / (U - u)];
      left = Math.min(left, ...ends);
      right = Math.max(right, ...ends);
    });
    return [left, right];
  };
  // The widest and narrowest extent between two depths.
  const extent = (front: number, back: number) => {
    const e = 1e-4;
    const at = [
      front + e,
      back - e,
      ...envelope.flatMap(([, t]) => (t > front + 0.01 && t < back - 0.01 ? [t - e, t + e] : [])),
    ].map(span);
    const lefts = at.map(([l]) => l),
      rights = at.map(([, r]) => r);
    return {
      outer: [Math.min(...lefts), Math.max(...rights)],
      clear: [Math.max(...lefts), Math.min(...rights)],
    };
  };
  return { span, extent };
}

// Stretches where a side wall stands out from the wall on both sides of it. A
// bay belongs to one room, so no partition may end between its corners.
function baysOf(envelope: Spot[], side: number, width: number): [front: number, back: number][] {
  const edge = envelope
    .filter(([s, t]) => +(s > width / 2) === side && t > 0.1)
    .map(([s, t]) => ({ t, out: side ? s : -s }))
    .sort((p, q) => p.t - q.t);
  // Surveyed walls wander this far from straight.
  const step = 0.3,
    straight = 0.1;
  return edge.flatMap(({ out }, i): [number, number][] => {
    // Start from the first corner of each outermost stretch.
    if (i && edge[i - 1].out > out - straight) return [];
    let last = i;
    while (last + 1 < edge.length && Math.abs(edge[last + 1].out - out) < straight) last++;
    if (edge[last + 1]?.out > out) return [];
    let [from, to] = [i, last];
    while (from && edge[from - 1].out < edge[from].out - straight) from--;
    while (to + 1 < edge.length && edge[to + 1].out < edge[to].out - straight) to++;
    if (out - edge[from].out < step || out - edge[to].out < step) return [];
    const [front, back] = [edge[from].t, edge[to].t];
    if (back - front < longestBay) return [[front, back]];
    // A longer one is a wing. Its rooms may divide away from its middle, where
    // the windows are, and between the slanted ends.
    const half = (back - front) / 2,
      middle = front + half;
    return [
      [front, edge[i].t],
      [middle - half * 0.35, middle + half * 0.35],
      [edge[last].t, back],
    ];
  });
}
// Bays reach about this far along a side wall. Anything longer is a wing.
const longestBay = 5.2;

// Cut a stretch into rooms near their ideal lengths, only where walls may stand.
type Share = {
  least: number;
  ideal: number;
  most: number;
  fits?: (a: number, b: number) => boolean;
};
function divide(from: number, to: number, shares: Share[], free: (t: number) => boolean) {
  const stops: number[] = [];
  for (let t = from + 0.7; t < to - 0.7; t += 0.1) if (free(t)) stops.push(t);
  let paths = [{ at: from, cost: 0, cuts: [] as number[] }];
  shares.forEach(({ least, ideal, most, fits }, i) => {
    const ends = i === shares.length - 1 ? [to] : stops;
    paths = ends.flatMap((end) => {
      let best: (typeof paths)[number] | undefined;
      for (const path of paths) {
        const length = end - path.at;
        if (length < least || length > most || (fits && !fits(path.at, end))) continue;
        const cost = path.cost + ((length - ideal) / ideal) ** 2;
        if (!best || cost < best.cost) best = { at: end, cost, cuts: [...path.cuts, end] };
      }
      return best ? [best] : [];
    });
  });
  return paths[0]?.cuts.slice(0, -1);
}

// How the back of the house is arranged. The kitchen takes one rear corner,
// that corner with the end of the hall, or the whole width.
type Rear = "split" | "entry" | "bay" | "full";
type Choice = {
  // The vestibule reaches across the hall.
  wide: boolean;
  landing: number;
  corridor: number;
  // Moves the hall toward the door, off the rear windows.
  shift: number;
};

// Which home each floor belongs to. Two households in three storeys share them
// as a flat below and a home on two levels above.
function homesOf({ floors, households, depth }: Shell) {
  // A small footprint holds one home on all its floors.
  if (households === 1 || depth < 10) return Array<number>(floors).fill(0);
  if (households === 2 && floors === 3) return [0, 1, 1];
  return Array.from({ length: floors }, (_, i) => i);
}

// Every plan has a common stair on the entry side, a hall beside it and rooms
// along the bay side. The lot, the windows and a stable seed settle the rest.
export function deckerPlan(shell: Shell): Plan | undefined {
  const envelope = innerWalls(shell);
  const next = random(`layout:${shell.id}`);
  const mixed = <T>(list: T[]) =>
    list
      .map((value) => ({ value, key: next() }))
      .sort((a, b) => a.key - b.key)
      .map(({ value }) => value);
  const door = shell.rear?.door,
    preferred = next() < 0.5 ? "entry" : "bay";
  const wide = next() < 0.4;
  const rears = mixed<Rear>(["split", "entry", "bay", "full"]);
  // One room across the whole back suits the shallow houses.
  if (shell.depth > 13.5) rears.sort((a, b) => +(a === "full") - +(b === "full"));
  const landings =
    shell.depth < 13.5 ? [2.3, 3, 3.6, 2.05] : [3.4 + 0.5 * Math.floor(next() * 2), 3.4, 2.7, 2.2];
  const kitchenAt = (rear: Rear) =>
    rear === "entry" || rear === "bay"
      ? rear
      : door === undefined
        ? preferred
        : door < shell.width / 2
          ? "entry"
          : "bay";
  let tries = 0;
  // A house that fits no layout may straighten the wall beside its stair and bath.
  for (const seals of [false, true]) {
    const site = survey(shell, envelope, seals);
    for (const landing of landings)
      for (const corridor of [1.3, 1.12])
        for (const shift of [0, 0.35, 0.7])
          for (const across of [wide, !wide]) {
            const finish = arrange(site, { wide: across, landing, corridor, shift });
            if (!finish) continue;
            for (const rear of rears) {
              const plan = finish(rear, kitchenAt(rear));
              if (!plan) continue;
              if (complete(plan) && passable(plan)) return plan;
              // Rooms that miss a fixture rarely gain it from a small change.
              if (++tries > 30) return;
            }
          }
  }
}

// Where partitions may meet the outer walls of one house.
function survey(shell: Shell, envelope: Spot[], seals: boolean) {
  const { width, depth } = shell,
    back = depth - near;
  const openings = shell.openings.map(({ a, b, door }, index) => {
    const [[s, t], [S, T]] = [shell.local(...a), shell.local(...b)];
    return {
      index,
      door,
      left: Math.min(s, S),
      right: Math.max(s, S),
      front: Math.min(t, T),
      back: Math.max(t, T),
      middle: (t + T) / 2,
    };
  });
  const beside = openings.filter((o) => o.middle > 0.05 && o.middle < depth - 0.05);
  // Between windows, clear of the steps in the siding and outside every bay.
  const bays = [0, 1].map((side) => baysOf(envelope, side, width));
  const free = [0, 1].map((side) => {
    const blocked = [
      ...beside
        .filter((o) => +(o.left + o.right > width) === side)
        .map((o) => [o.front - 0.16, o.back + 0.16]),
      ...envelope
        .filter(([s, t]) => +(s > width / 2) === side && t > near + 0.1 && t < back - 0.1)
        .map(([, t]) => [t - 0.1, t + 0.1]),
      ...bays[side],
    ];
    return (t: number) => !blocked.some(([a, b]) => t > a && t < b);
  });
  return {
    shell,
    envelope,
    ...sidesOf(envelope),
    front: openings.filter((o) => o.middle < 0.05),
    rearward: openings.filter((o) => o.middle > depth - 0.05),
    free,
    // A straight wall can close a whole bay behind the stair and the bath.
    closable: (t: number) => seals && bays[0].some(([a, b]) => t > a && t < b),
    seals,
    // Windows behind a false wall. They keep their painted rooms.
    hidden: (front: number, back: number, wallAt: number) =>
      beside.filter(
        (o) => o.middle > front && o.middle < back && (o.left + o.right) / 2 < wallAt - near - 0.3,
      ),
  };
}

// Fit the entry, the stair and the hall. What remains is the back of the house.
function arrange(
  {
    shell,
    envelope,
    span,
    extent,
    front,
    rearward,
    free,
    closable,
    hidden,
    seals,
  }: ReturnType<typeof survey>,
  { wide, landing: goal, corridor, shift }: Choice,
) {
  const { width, depth, bay, floors, storey, entry } = shell,
    back = depth - near;
  // The hall runs beside the front bay, so no wall crosses its glass.
  const doorEdge = entry + 0.85;
  const glass = Math.min(
    bay.length ? bay[0][0] - half : Infinity,
    ...front.filter((o) => !o.door && o.left > entry + 0.7).map((o) => o.left - 0.16),
  );
  // A wide house gives the extra room to its front rooms, not to the stair.
  const line =
    -shift + Math.min(glass, Math.max(doorEdge, extent(goal, goal + 5).clear[0] + 2.7 + corridor));
  const hall = line - corridor;
  if (line < doorEdge || width - line > 7.4) return;
  if (!wide && entry + outerDoorHalf + 0.17 > hall) return;

  function fit(target: number, low: number, high: number, fits = free[0]) {
    for (let shift = 0; shift < 1.6; shift += 0.05)
      for (const t of [target + shift, target - shift])
        if (t >= low && t <= high && fits(t)) return t;
  }
  const clearOfGlass = (s: number) =>
    !rearward.some((o) => s > o.left - 0.16 && s < o.right + 0.16);

  const landing = fit(goal, Math.max(2.05, goal - 0.6), goal + 0.8);
  if (!landing) return;
  // Without room for a vestibule the front door opens onto a stair hall.
  const lobby = fit(Math.min(2.4, landing - 0.85), 1.25, landing - 0.7);
  const steps = 2 * Math.ceil(storey / 0.19 / 2),
    flight = (steps / 2 - 1) * tread;
  let stair: Stair | undefined;
  let lining: Partition | undefined;
  // The well needs a straight wall. Slide it past a step in the siding, or
  // line the step with a partition.
  for (const lined of [false, true])
    for (let start = landing + 1.25; start < landing + 3.2 && !stair; start += 0.1) {
      const turn = start + flight,
        end = fit(turn + 1.2, turn + 1.1, turn + 2.4, (t) => free[0](t) || closable(t));
      if (!end) continue;
      const {
        outer: [low],
        clear: [wallAt],
      } = extent(start - 0.05, end);
      const right = hall - half,
        stepped = wallAt - low > 0.005;
      if (!lined && !free[0](end)) continue;
      if (stepped !== lined || (lined && !seals && hidden(start, end, wallAt).length)) continue;
      const left = lined ? wallAt + partitionThickness : wallAt;
      if (right - left < 1.66) continue;
      if (lined) lining = along(wallAt + half, start - 0.06, end, []);
      const spine = (left + right) / 2;
      stair = {
        well: { left, right, front: start, back: end - half },
        gap: [spine - 0.06, spine + 0.06],
        turn,
        steps,
        tread,
        rise: storey / steps,
      };
    }
  if (!stair) return;
  const { front: start } = stair.well,
    wellBack = stair.well.back + half;

  return (rear: Rear, kitchen: "entry" | "bay"): Plan | undefined => {
    // Kitchens need the rear porch door inside their own walls.
    const exit = shell.rear?.door;
    const reaches = (left: number, right: number) =>
      exit === undefined || (exit > left + 0.65 && exit < right - 0.65);
    if (rear === "split" && !(kitchen === "entry" ? reaches(0, hall) : reaches(line, width)))
      return;
    if (rear === "entry" && !reaches(0, line)) return;
    if (rear === "bay" && !reaches(hall, width)) return;
    if ((rear === "split" || rear === "entry") && !clearOfGlass(line)) return;
    if ((rear === "split" || rear === "bay") && !clearOfGlass(hall)) return;

    // A partition hides any step in the wall behind the stair or a bath.
    function lined(front: number, back: number) {
      const { outer, clear } = extent(front, back);
      return clear[0] - outer[0] > 0.005 ? clear[0] + partitionThickness : clear[0];
    }
    const bathRoom: Share = {
      least: 1.55,
      ideal: 1.85,
      most: 4.2,
      fits(a, b) {
        const wallAt = lined(a, b),
          across = hall - wallAt;
        if (!seals && hidden(a, b, wallAt).length) return false;
        // Both rooms must close the bay, or the wall between them shows in it.
        if (!free[0](a) && wallAt < extent(a, b).clear[0] + 0.005) return false;
        return across > 2.12 || (across > 1.72 && b - a > 2.3);
      },
    };
    const bedroom: Share = { least: 2.4, ideal: 3.5, most: 6.7 },
      kitchenRoom: Share = { least: 2.7, ideal: 3.7, most: 6.7 },
      closet: Share = { least: 0.95, ideal: 1.3, most: 2.6 };
    const parlor: Share = {
      least: Math.max(3.1, landing + 1.12 - near),
      ideal: 4.5,
      most: 7.4,
    };
    // Rooms behind the stair and rooms behind the parlor, for a given back wall.
    function behindStair(end: number, last?: Share) {
      const middles = [
        [],
        [bedroom],
        [closet],
        [bedroom, closet],
        [bedroom, bedroom],
        [bedroom, bedroom, closet],
      ];
      for (const rooms of middles) {
        const list = [bathRoom, ...rooms, ...(last ? [last] : [])];
        const cuts = divide(wellBack, end, list, free[0]);
        if (!cuts) continue;
        return {
          cuts,
          kinds: [
            "bath",
            ...rooms.map((r) => (r === closet ? "storage" : "bedroom")),
          ] as RoomKind[],
        };
      }
    }
    function behindParlor(end: number, last?: Share) {
      const count = end - near - (last ? 3.7 : 0) - 4.3;
      const middles = Math.max(0, Math.round(count / 3.5));
      for (const n of [middles, middles + 1, middles - 1, middles + 2]) {
        if (n < 0) continue;
        const list = [parlor, ...Array<Share>(n).fill(bedroom), ...(last ? [last] : [])];
        const cuts = divide(near, end, list, free[1]);
        if (cuts) return cuts;
      }
    }
    let entryRooms: ReturnType<typeof behindStair>,
      bayCuts: number[] | undefined,
      row = back;
    if (rear === "full") {
      for (let q = back - 3.6, shift = 0; shift < 1.3 && !(entryRooms && bayCuts); shift += 0.1)
        for (const at of [q + shift, q - shift]) {
          if (at > back - 2.7 || !free[0](at) || !free[1](at)) continue;
          entryRooms = behindStair(at);
          bayCuts = entryRooms && behindParlor(at);
          row = at;
          if (bayCuts) break;
        }
    } else {
      entryRooms = behindStair(back, rear === "bay" ? undefined : kitchenRoom);
      bayCuts = behindParlor(back, rear === "entry" ? bedroom : kitchenRoom);
    }
    if (!entryRooms || !bayCuts) return;
    const entryCuts = [...entryRooms.cuts],
      entryKinds = entryRooms.kinds;
    const lastEntry = entryCuts.at(-1),
      lastBay = bayCuts.at(-1);
    if (rear === "entry") row = lastEntry!;
    if (rear === "bay") {
      if (lastBay === undefined) return;
      row = lastBay;
    }
    if (rear === "split") {
      if (lastEntry === undefined || lastBay === undefined) return;
      row = Math.max(lastEntry + 1.2, back - 1.6);
      // The hall must reach both rear rooms.
      if (row < lastBay + 1.2 || back - row < 1) row = Math.min(back - 1, lastBay + 1.25);
      if (row < lastBay + 1.2 || row < lastEntry + 1.15) return;
    }
    const homes = homesOf(shell);
    const kitchens = homes.map((home, i) => homes.indexOf(home) === i);

    const bathEnd = entryRooms.cuts[0] ?? (rear === "bay" ? back : row);
    const sealed = [
      [start, wellBack],
      [wellBack, bathEnd],
    ].flatMap(([a, b]) => hidden(a, b, lined(a, b)).map(({ index }) => index));
    const levels = Array.from({ length: floors }, (_, floor): Level | undefined => {
      const upper = !kitchens[floor],
        alone = homes.every((h) => h === homes[0]);
      const rooms: Room[] = [];
      const add = (kind: RoomKind, left: number, right: number, front: number, back: number) => {
        const { outer, clear } = extent(front, back);
        const [l, r] = [left < hall ? 0 : 1, right > line ? 0 : 1];
        const room: Room = {
          kind,
          left: l ? left : outer[0],
          right: r ? right : outer[1],
          front,
          back,
          clear: { left: l ? left : clear[0], right: r ? right : clear[1], front, back },
        };
        rooms.push(room);
        return room;
      };
      const outer = 0,
        far = width;
      // Doors along the hall. A wall across the hall must not end in one.
      const hallStart = floor ? landing : wide ? (lobby ?? landing) : near;
      const clearOf = (t: number, low: number, high: number) => {
        if (rear === "split" || Math.abs(t - row) > 0.64) return t;
        return [row - 0.66, row + 0.66].find((u) => u > low && u < high) ?? NaN;
      };
      const stairDoors = [(landing + start) / 2],
        bayDoors: number[] = [];
      add("stair", outer, hall, floor || (wide && !lobby) ? landing : (lobby ?? near), start);
      const partitions: Partition[] = [];
      const wall = (t: number, left: number, right: number, ...doors: Opened[]) => {
        // Run the ends into the outer walls, which can slope.
        const [l, r] = span(t);
        partitions.push(
          across(t, left < hall ? l - 0.03 : left, right > line ? r + 0.03 : right, ...doors),
        );
      };
      if (free[0](wellBack)) wall(wellBack, outer, hall);
      else {
        const left = Math.min(lined(start - 0.05, wellBack), lined(wellBack, bathEnd));
        partitions.push(across(wellBack, left - partitionThickness, hall));
      }
      if (lining) partitions.push(lining);

      // Behind the stair.
      const entryStops = [wellBack, ...entryCuts, ...(rear === "full" ? [row] : [])];
      const entryEnd = rear === "bay" ? back : entryStops.at(-1)!;
      entryKinds.forEach((kind, i) => {
        const from = entryStops[i],
          to = entryStops[i + 1] ?? entryEnd;
        const r = add(kind, outer, hall, from, to);
        const wallAt = lined(from, to);
        if (kind === "bath" && wallAt > r.clear.left + 0.005) {
          r.left = r.clear.left = wallAt - half;
          partitions.push(along(r.left, from, to, []));
        }
        const roomy = r.clear.right - r.clear.left > 2.12 && to - from < 2.3;
        const at = kind === "bath" ? (roomy ? (from + to) / 2 : from + 0.62) : from + 0.75;
        stairDoors.push(clearOf(Math.min(at, (from + to) / 2 + 0.3), from + 0.55, to - 0.55));
        if (i) wall(from, outer, hall);
      });

      // Behind the parlor.
      const bayStops = [near, ...bayCuts];
      const bayRooms = bayStops.map((from, i) =>
        add(
          "bedroom",
          rear === "bay" && i === bayStops.length - 1 ? hall : line,
          far,
          from,
          bayStops[i + 1] ?? (rear === "full" ? row : back),
        ),
      );
      if (!upper) {
        bayRooms[0].kind = "living";
        if (kitchen === "bay" && rear !== "full") bayRooms.at(-1)!.kind = "kitchen";
        // The room beside the kitchen is for dining when bedrooms are left over.
        const own = rear !== "full";
        const dining = own ? bayRooms.length - 2 : bayRooms.length - 1;
        const spare = entryKinds.includes("bedroom") || floor > 0 || bayRooms.length > 3 || alone;
        if (dining > 0 && spare) bayRooms[dining].kind = "dining";
      }
      bayRooms.forEach((room, i) => {
        const { front: from, back: to } = room;
        const last = i === bayRooms.length - 1;
        if (i) {
          const before = bayRooms[i - 1];
          const together = !upper && room.kind !== "bedroom" && before.kind !== "bedroom";
          const [left, right] = [line, Math.min(before.clear.right, room.clear.right)];
          const space = right - left;
          // Living and dining rooms join through a wider cased opening.
          const broad = before.kind === "living" && room.kind === "dining" && space > 2.9;
          const doors: Opened[] = together
            ? [[left + space * 0.55, broad ? Math.min(2.2, space - 1) : doorWidth]]
            : [];
          if (last && rear === "bay") {
            doors.unshift([(hall + line) / 2]);
            wall(from, hall, far, ...doors);
            return;
          }
          wall(from, line, far, ...doors);
        }
        if (!i) {
          const at = to - 0.56;
          if (at - 0.5 < hallStart) bayDoors.push(NaN);
          bayDoors.push(clearOf(at, Math.max(hallStart, landing) + 0.5, to - 0.5));
        } else bayDoors.push(clearOf(from + 0.68, from + 0.55, to - 0.55));
      });

      // The back of the house.
      const cook: RoomKind = upper ? "bedroom" : "kitchen";
      if (rear === "split") {
        const from = lastEntry!;
        add(kitchen === "entry" ? cook : "bedroom", outer, hall, from, back);
        wall(from, outer, hall);
        stairDoors.push(from + 0.62);
        add("storage", hall, line, row, back);
        wall(row, hall, line);
        // The closet opens to the room beside it.
        bayDoors.push(Math.max(row + 0.55, lastBay! + 1.75));
        if (bayDoors.at(-1)! > back - 0.62) return;
      } else if (rear === "entry") {
        add(cook, outer, line, row, back);
        wall(row, outer, line, [(hall + line) / 2]);
      } else if (rear === "full") {
        add(cook, outer, far, row, back);
        const last = bayRooms.at(-1)!;
        const doors: Opened[] = [[(hall + line) / 2]];
        if (!upper && last.kind !== "bedroom") doors.push([(line + last.clear.right) / 2]);
        wall(row, outer, far, ...doors);
      }
      if ([...stairDoors, ...bayDoors].some(Number.isNaN)) return;
      const [stairEnd, bayEnd] = [
        rear === "entry" || rear === "full" ? row : back,
        rear === "bay" || rear === "full" ? row : back,
      ];
      partitions.push(
        along(hall, hallStart, stairEnd, stairDoors),
        along(line, floor || wide ? hallStart : near, bayEnd, bayDoors),
      );
      add("hall", hall, line, hallStart, row);

      if (floor) {
        // The front bedroom takes the space used by the lobby below.
        add(landing - near > 2.45 ? "bedroom" : "den", outer, line, near, landing);
        wall(landing, outer, line, [(hall + line) / 2]);
        partitions.push(along(line, near, landing, []));
      } else if (lobby) {
        add("vestibule", outer, wide ? line : hall, near, lobby);
        const [left] = span(lobby);
        const at = Math.max(left + 0.6, Math.min(entry, hall - 0.6));
        wall(lobby, outer, wide ? line : hall, [at]);
        if (wide) partitions.push(along(line, near, lobby, []));
      } else if (wide) {
        add("stair", outer, line, near, landing);
        wall(landing, hall, line);
        partitions.push(along(line, near, landing, []));
      }
      for (const room of rooms) {
        const { left, right, front, back } = room.clear;
        if (room.kind !== "bedroom") continue;
        // Nobody sleeps in a room without a window. Narrow ones hold a desk.
        if (!hasWindow(shell, room, floor) || right - left < 2.05 || back - front < 2)
          room.kind = "den";
      }
      if (rooms.some(({ clear }) => clear.right - clear.left < 0.9)) return;
      return { rooms, partitions, upper, open: upper || alone };
    });
    if (levels.includes(undefined)) return;
    const plan: Plan = { shell, envelope, levels: levels as Level[], stair, sealed };
    // Every home needs somewhere to sleep and a front room of a useful width.
    const sleeps = homes.every((home) =>
      levels.some((l, i) => homes[i] === home && l!.rooms.some((r) => r.kind === "bedroom")),
    );
    const parlorRoom = levels[0]!.rooms.find((r) => r.kind === "living")!;
    if (!sleeps || parlorRoom.clear.right - parlorRoom.clear.left < 2.3) return;
    return plan;
  };
}

// Whether every kitchen and bath holds all of its fixtures.
function complete(plan: Plan) {
  const all = fittings(plan);
  return plan.levels.every(({ upper }, floor) => {
    const here = new Set(
      all.flatMap((item) => {
        if (item.floor !== floor) return [];
        return item.kind === "counter" ? item.modules.map(({ kind }) => kind) : [item.kind];
      }),
    );
    return (
      ["tub", "toilet", "basin"].every((kind) => here.has(kind as never)) &&
      (upper || ["sink", "range", "fridge"].every((kind) => here.has(kind as never)))
    );
  });
}

// Whether someone can walk through every doorway and up every flight.
function passable(plan: Plan) {
  const { shell, levels, stair } = plan,
    { storey, datum } = shell,
    contact = interiorContact(plan);
  const clear = (s: number, t: number, y: number) => {
    const [x, z] = shell.point([s, t]);
    return !contact(x, z, datum + y - grade(x, z), bodyRadius);
  };
  // Straight through and half a meter past both sides of the wall.
  const crossed = (
    s: number,
    t: number,
    y: number,
    lengthwise: boolean,
    from = -0.55,
    to = 0.55,
  ) => {
    for (let d = from; d <= to; d += 0.11)
      if (!clear(s + (lengthwise ? d : 0), t + (lengthwise ? 0 : d), y)) return false;
    return true;
  };
  const { well, gap, turn, steps, rise } = stair;
  const flights = [(well.left + gap[0]) / 2, (gap[1] + well.right) / 2];
  return (
    levels.every(({ partitions }, floor) => {
      const y = floor * storey;
      return partitions.every(({ a, b, doors }) =>
        doors.every(({ at, width }) => {
          const lengthwise = a[0] === b[0],
            length = lengthwise ? b[1] - a[1] : b[0] - a[0];
          if (at - width / 2 < 0.03 || at + width / 2 > length - 0.03) return false;
          return lengthwise
            ? crossed(a[0], a[1] + at, y, true)
            : crossed(a[0] + at, a[1], y, false);
        }),
      );
    }) &&
    crossed(shell.entry, shellThickness, 0, false, 0.2, 0.7) &&
    levels.every(
      (_, floor) =>
        !shell.rear ||
        floor < shell.rear.first ||
        crossed(shell.rear.door, shell.depth - shellThickness, floor * storey, false, -1.1, 0.65),
    ) &&
    flights.every((s, way) =>
      Array.from({ length: Math.floor((turn + 0.4 - well.front) / 0.13) }, (_, i) => i).every(
        (i) => {
          const t = well.front - 0.3 + i * 0.13,
            climbed = Math.max(0, Math.min(steps / 2, (t - well.front) / tread + 1)) * rise;
          return clear(s, t, (way ? storey - climbed : climbed) + 0.02);
        },
      ),
    ) &&
    levels.every((_, floor) => roams(plan, floor, clear))
  );
}

// Whether someone who leaves the stair can walk into every room of a floor.
function roams(
  { shell, envelope, levels, stair: { well } }: Plan,
  floor: number,
  clear: (s: number, t: number, y: number) => boolean,
) {
  const step = 0.13,
    y = floor * shell.storey,
    outline = envelope as Point[];
  const from: Spot = [(well.left + well.right) / 2, well.front - 0.6];
  const seen = new Set<number>(),
    queue: Spot[] = [[0, 0]],
    waiting = new Set(levels[floor].rooms);
  while (queue.length && waiting.size) {
    const [i, j] = queue.pop()!,
      s = from[0] + i * step,
      t = from[1] + j * step;
    for (const room of waiting) {
      const { left, right, front, back } = room.clear;
      if (s > left + 0.3 && s < right - 0.3 && t > front + 0.3 && t < back - 0.3)
        waiting.delete(room);
    }
    for (const [I, J] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      const key = (I + 500) * 1000 + J + 500;
      if (seen.has(key)) continue;
      seen.add(key);
      const spot: Spot = [from[0] + I * step, from[1] + J * step];
      if (within(well, ...spot) || !inside(...spot, outline) || !clear(...spot, y)) continue;
      queue.push([I, J]);
    }
  }
  return !waiting.size;
}
