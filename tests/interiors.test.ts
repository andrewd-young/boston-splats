import { test } from "node:test";
import * as T from "three";
import assert from "node:assert/strict";
import { map } from "./city.ts";
import { bodyRadius } from "../src/generation/contacts.ts";
import { distanceTo, grade, inside } from "../src/generation/geography.ts";
import { hasClearance, motion } from "../src/viewer/motion.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { doorGlass, doorPaint, doorStreet } from "../src/buildings/outerDoor.ts";
import { Instances } from "../src/render/model.ts";
import { drawInterior } from "../src/interiors/draw.ts";
import { decoration, roomFinish } from "../src/interiors/finishes.ts";
import { entablature, ledge, sweep, type Face } from "../src/interiors/molding.ts";
import { headedThrough, roomDoors } from "../src/interiors/doors.ts";
import { fittings, footprint, overlaps, reserved } from "../src/interiors/fittings.ts";
import { heaters, radiator } from "../src/interiors/heating.ts";
import { bakeLight, channels, houseJob, outside, reviveShell } from "../src/interiors/light.ts";
import { ceilingLamps, windowLamps } from "../src/interiors/lamps.ts";
import { pruning } from "../src/vegetation/pruning.ts";
import { roomLight } from "../src/render/roomLight.ts";
import { deckerPlan } from "../src/interiors/decker.ts";
import { homesOf, upkeepOf, type Assessed } from "../src/interiors/homes.ts";
import {
  commonRooms,
  inset,
  partitionThickness,
  lowerRoof,
  roofDoor,
  slabOver,
  type Plan,
  type Spot,
} from "../src/interiors/plan.ts";

const plans = [...map.interiors].flatMap(([lot, home]) => {
  const shell = map.houses.get(lot)!.shell(),
    plan = shell && deckerPlan(shell);
  home.adopt(plan);
  return plan ? [[lot, plan] as const] : [];
});
// Walking and lighting take a while, so they visit a spread of the houses.
const visited = plans.filter(([{ id }], i) => ["B030999", "B031542"].includes(id) || i % 37 === 0);

const sample = (id: string, assessed?: Assessed) => ({ id, floors: 3, depth: 16, assessed });

// Walk outward from the sidewalk with the same step and clearance rules as the player.
function explore({ shell }: Plan) {
  const step = 0.12,
    seen = new Map<string, { s: number; t: number; y: number }>();
  const start: Spot = [shell.entry, -(shell.porch ? -shell.porch.front : 1) - 0.2];
  const [x, z] = shell.point(start);
  const level = map.floor(x, z, 0);
  assert.notEqual(level, undefined, "the stoop has a surface");
  const queue = [{ i: 0, j: 0, level: level! }];
  const key = (i: number, j: number, y: number) => i + "," + j + "," + Math.round(y / 0.5);
  while (queue.length) {
    const { i, j, level } = queue.pop()!;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const s = start[0] + (i + di) * step,
        t = start[1] + (j + dj) * step;
      if (t < start[1] - 1 || t > shell.depth + 3 || s < -1 || s > shell.width + 1) continue;
      const [x, z] = shell.point([s, t]);
      const next = map.floor(x, z, level);
      if (next === undefined || Math.abs(next - level) >= 0.55) continue;
      const y = next + grade(x, z) - shell.datum;
      const id = key(i + di, j + dj, y);
      if (seen.has(id) || !hasClearance(map, x, z, next) || map.contact(x, z, next, bodyRadius))
        continue;
      seen.set(id, { s, t, y });
      queue.push({ i: i + di, j: j + dj, level: next });
    }
  }
  return [...seen.values()];
}

test("every open house connects the sidewalk to all of its rooms and porches", () => {
  for (const [lot, plan] of visited) {
    const { shell, levels } = plan;
    const reached = explore(plan);
    levels.forEach(({ rooms }, floor) => {
      const here = reached.filter((p) => Math.abs(p.y - floor * shell.storey) < 0.05);
      for (const r of rooms)
        assert.ok(
          here.some(
            ({ s, t }) =>
              s > r.clear.left + 0.3 &&
              s < r.clear.right - 0.3 &&
              t > r.front + 0.3 &&
              t < r.back - 0.3,
          ),
          `${lot.id} floor ${floor} ${r.kind} at ${r.left.toFixed(1)}, ${r.front.toFixed(1)}`,
        );
      if (shell.porch)
        assert.ok(
          here.some(({ t }) => t < -0.4),
          `front porch ${floor}`,
        );
      if (shell.rear && floor >= shell.rear.first)
        assert.ok(
          here.some(({ t }) => t > shell.depth + 0.4),
          `rear porch ${floor}`,
        );
    });
    // Nobody falls through the well or leaves through a wall, which can step out in a bay.
    // Deck steps lead down to the yard, so the ground beside the house is fair to stand on.
    const walls = [...shell.sides[0], ...shell.sides[1].toReversed()] as Spot[];
    for (const { s, t, y } of reached) {
      if (t < 0.1 || t > shell.depth - 0.1) continue;
      const yard = grade(...shell.point([s, t])) - shell.datum;
      if (shell.rear?.steps && Math.abs(y - yard) < 0.05 && !inside(s, t, walls)) continue;
      assert.ok(inside(s, t, walls), `${lot.id} lets someone out at ${s}, ${t}`);
      assert.ok(y > -0.05 && y < (levels.length - 1) * shell.storey + 0.05);
    }
  }
});
test("partitions avoid the glass and a floor plan is stable across reloads", () => {
  for (const [lot, plan] of plans) {
    const { shell, levels, sealed } = plan;
    // A closed bay keeps painted windows behind its false wall.
    const glass = shell.openings.filter((_, i) => !sealed.includes(i));
    for (const { partitions } of levels)
      for (const { a, b } of partitions)
        for (const [s, t] of [a, b])
          for (const o of glass) {
            const [p, q] = [shell.local(...o.a), shell.local(...o.b)];
            // The nearest point on the opening must clear the partition's end.
            const x = q[0] - p[0],
              y = q[1] - p[1];
            const u = ((s - p[0]) * x + (t - p[1]) * y) / (x * x + y * y);
            const v = Math.max(0, Math.min(1, u));
            const gap = Math.hypot(s - p[0] - x * v, t - p[1] - y * v);
            assert.ok(gap > 0.15, `${lot.id} at ${s}, ${t}`);
          }
    const again = deckerPlan(map.houses.get(lot)!.shell()!)!;
    assert.deepEqual(again.levels, levels);
    if (!visited.some(([other]) => other === lot)) continue;
    const batches = [plan, again].map((p) => {
      const batch = new Batch();
      drawInterior(batch, p);
      return batch;
    });
    assert.ok(batches[0].positions.every(Number.isFinite));
    assert.deepEqual(batches[0].positions, batches[1].positions);
  }
});
test("bedrooms have windows and nothing from next door enters the rooms", () => {
  // Every neighbor is drawn once. Most of them stand beside two open houses.
  const drawn = new Map<string, Batch>();
  for (const [lot, { shell, envelope, levels }] of plans) {
    assert.ok(levels.some(({ rooms }) => rooms.some((r) => r.kind === "bedroom")));
    const [x, z] = shell.point([shell.width / 2, shell.depth / 2]);
    for (const [other, house] of map.houses) {
      if (other === lot || Math.hypot(other.ring[0][0] - x, other.ring[0][1] - z) > 45) continue;
      let batch = drawn.get(other.id);
      if (!batch) {
        drawn.set(other.id, (batch = new Batch()));
        house.draw(batch, false);
        house.draw(batch, true, new Instances());
      }
      for (let i = 0; i < batch.positions.length; i += 3) {
        const y = batch.positions[i + 1] - shell.datum;
        if (y < 0 || y > shell.floors * shell.storey - 0.3) continue;
        const [s, t] = shell.local(batch.positions[i], -batch.positions[i + 2]);
        if (s < -2 || s > shell.width + 2 || t < -2 || t > shell.depth) continue;
        if (inside(s, t, envelope))
          assert.fail(`${other.id} reaches ${s.toFixed(2)}, ${t.toFixed(2)} in ${lot.id}`);
      }
    }
  }
});
test("no outside surface shows in the rooms of an open house", () => {
  for (const [lot, plan] of plans) {
    const { shell, levels, sealed } = plan;
    const outer = new Batch();
    map.houses
      .get(lot)!
      .draw(outer, false, undefined, { glass: new Batch(), painted: new Batch() }, sealed);
    const { positions, indices } = outer,
      cores = levels.map(({ envelope }) => inset(envelope, 0.05));
    // Each part of the house has its own top ceiling.
    const indoors = (s: number, t: number, y: number) =>
      cores.some(
        (core, floor) =>
          y < (floor + 1) * shell.storey - slabOver(shell, floor) + 0.01 && inside(s, t, core),
      );
    const corner = (k: number) => {
      const i = indices[k] * 3;
      return [...shell.local(positions[i], -positions[i + 2]), positions[i + 1] - shell.datum];
    };
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
      for (let j = 0; j <= 6; j++)
        for (let k = 0; k <= 6 - j; k++) {
          const [s, t, y] = a.map((v, n) => (v * j + b[n] * k + c[n] * (6 - j - k)) / 6);
          // Clear of the top ceiling too, or the two flicker.
          if (y < 0.02) continue;
          if (indoors(s, t, y)) assert.fail(`${lot.id} at ${[s, t, y].map((v) => v.toFixed(2))}`);
        }
    }
  }
});
test("decks stay off the fronts of houses unless the survey has one", () => {
  let fronts = 0;
  for (const [lot, house] of map.houses) {
    if (house.shell()?.porch) fronts++;
    if (!house.balcony) continue;
    const [a, b, c, d] = lot.ring;
    const [x, z] = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2],
      [u, v] = [x - (a[0] + b[0]) / 2, z - (a[1] + b[1]) / 2],
      length = Math.hypot(u, v);
    for (let far = 1; far < 16; far += 0.5) {
      const [X, Z] = [x + (u * far) / length, z + (v * far) / length];
      if (map.blocked(X, Z)) break;
      assert.ok(!map.onRoad(X, Z), `${lot.id} has a deck facing a street`);
    }
  }
  assert.ok(fronts > 0 && fronts <= 6, `${fronts} open front porches`);
});
test("flats keep their own finishes behind a door off the shared stair", () => {
  let shared = 0;
  for (const [lot, plan] of plans) {
    const doors = roomDoors(plan);
    plan.levels.forEach(({ open }, floor) => {
      const halls = commonRooms(plan, floor);
      assert.equal(halls.length > 0, !open);
      if (open) return;
      shared++;
      assert.ok(
        doors.some((d) => d.floor === floor && d.entry && d.rest === 0),
        `${lot.id} floor ${floor} has a front door of its own`,
      );
    });
  }
  assert.ok(shared > 400, `${shared} floors`);
  const { common, flats } = decoration(sample("sample"));
  assert.ok(flats.every(({ trim }) => trim.surface !== common.trim.surface));
});
test("walls keep the camera clear while the walker slides along them at an indoor pace", () => {
  for (const [, plan] of visited) {
    const { shell, levels } = plan;
    const living = levels[0].rooms.find((r) => r.kind === "living")!;
    const s = (living.clear.left + living.clear.right) / 2,
      t = (living.front + living.back) / 2;
    const [x, z] = shell.point([s, t]);
    const { advance, arrive, body } = motion(map);
    for (const [running, speed] of [
      [false, 1.4],
      [true, 3],
    ] as const) {
      arrive(x, z, map.floor(x, z, shell.datum - grade(x, z))!);
      const seconds = 0.4;
      const [X, Z] = shell.point([s, t - 1]);
      for (let i = 0; i < 60 * seconds; i++) advance(1 / 60, X - x, Z - z, running);
      const pace = Math.hypot(body.x - x, body.z - z) / seconds;
      assert.ok(pace > speed * 0.7 && pace <= speed, `${pace}`);
    }
    // Walk into the walls from every direction. Glancing contact keeps moving.
    for (let k = 0; k < 32; k++) {
      const angle = (k * Math.PI) / 16;
      arrive(x, z, map.floor(x, z, shell.datum - grade(x, z))!);
      for (let i = 0; i < 240; i++) {
        advance(1 / 60, Math.sin(angle), Math.cos(angle), true);
        assert.ok(!map.contact(body.x, body.z, body.level, bodyRadius));
      }
    }
    // A wall that steps in would stop the walker.
    if (living.clear.right < living.right - 0.01) continue;
    const [a, b] = [shell.point([living.right - 0.5, t]), shell.point([living.right, t + 1])];
    arrive(...a, map.floor(...a, shell.datum - grade(...a))!);
    for (let i = 0; i < 30; i++) advance(1 / 60, b[0] - a[0], b[1] - a[1], false);
    assert.ok(shell.local(body.x, body.z)[1] > t + 0.3, "the walker slides along the side wall");
  }
});
test("the stairwell stays open through every floor and ceiling", () => {
  for (const [, plan] of visited) {
    const { shell, stairs } = plan;
    const batch = new Batch();
    drawInterior(batch, plan);
    const { positions, indices } = batch;
    const corner = (k: number) => {
      const i = indices[k] * 3;
      const [s, t] = shell.local(positions[i], -positions[i + 2]);
      return [s, t, positions[i + 1] - shell.datum];
    };
    // Look down through the first three treads, which lie clear of each slab.
    for (const { s, well, tread, top } of stairs.flatMap((stair) =>
      [stair.well.left + 0.4, stair.well.right - 0.4].map((s) => ({ ...stair, s })),
    )) {
      const t = well.front + tread * 1.5;
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
        if (Math.abs(a[2] - b[2]) > 0.001 || Math.abs(a[2] - c[2]) > 0.001) continue;
        const side = (p: number[], q: number[]) =>
          Math.sign((q[0] - p[0]) * (t - p[1]) - (q[1] - p[1]) * (s - p[0]));
        if (side(a, b) !== side(b, c) || side(b, c) !== side(c, a)) continue;
        // Only the slabs repeat at whole storeys, and the lowest floor stays solid.
        for (let floor = 1; floor <= top; floor++) {
          const y = floor * shell.storey;
          for (const slab of [y, y - slabOver(shell, floor - 1)])
            assert.ok(Math.abs(a[2] - slab) > 0.01, `slab at ${a[2]}`);
        }
      }
    }
  }
});
test("the walker climbs and descends every flight without stalling or jolting", () => {
  // At a home's own door the way back up leads through its rooms, so stop there.
  const flights = visited.flatMap(([, { shell, stairs }]) =>
    stairs.map((stair) => ({ ...stair, shell, last: Math.min(stair.top, ...stair.own) })),
  );
  for (const { shell, well, gap, steps, tread, last } of flights) {
    const up = (well.left + gap[0]) / 2,
      down = (gap[1] + well.right) / 2;
    const front = well.front - 0.6,
      turn = well.front + (steps / 2 - 1) * tread + 0.6;
    const climb: Spot[] = [
      [up, front],
      [up, turn],
      [down, turn],
      [down, front],
    ];
    const route = Array.from({ length: last }, () => climb).flat();
    for (const running of [false, true]) {
      const { advance, arrive, body } = motion(map);
      const [x, z] = shell.point(route[0]);
      arrive(x, z, map.floor(x, z, shell.datum - grade(x, z))!);
      const height = () => body.level + grade(body.x, body.z) - shell.datum;
      for (const path of [route, [...route].reverse()]) {
        for (const spot of path) {
          const [X, Z] = shell.point(spot);
          let frames = 0;
          while (Math.hypot(X - body.x, Z - body.z) > 0.12) {
            const before = body.eye + grade(body.x, body.z);
            advance(1 / 60, X - body.x, Z - body.z, running);
            // One riser spread over several frames, never a jump between floors.
            assert.ok(Math.abs(body.eye + grade(body.x, body.z) - before) < 0.12);
            assert.ok(++frames < 300, `stuck near ${spot} at ${height()}`);
          }
        }
        const goal = path === route ? last * shell.storey : 0;
        assert.ok(Math.abs(height() - goal) < 0.01, `${height()}`);
      }
    }
  }
});
test("daylight enters through the windows and lamps light the inner halls", () => {
  for (const [, plan] of visited.slice(0, 4)) {
    const {
      shell,
      levels,
      stairs: [stair],
    } = plan;
    // A worker receives the job, so it must survive a structured clone.
    const field = (() => {
      const job = structuredClone(houseJob(shell, map.blocked));
      return bakeLight({ ...plan, shell: reviveShell(job) }, job);
    })();
    const { size, edges, direct, bounced } = field;
    assert.ok(direct.every(Number.isFinite) && bounced.every(Number.isFinite));
    const fluence = ([s, t]: Spot, y: number, from: number, to: number) => {
      const [i, j, k] = [s, t, y].map((v, a) => edges[a].findLastIndex((e) => e <= v));
      const c = (i + size[0] * (j + size[1] * k)) * channels * 4;
      let sum = 0;
      for (let h = from; h < to; h++) sum += direct[c + h * 4] + bounced[c + h * 4];
      return sum / (4 * Math.PI);
    };
    const daylight = (spot: Spot, y: number) => fluence(spot, y, 0, 4);
    levels.forEach(({ rooms }, floor) => {
      const y = floor * shell.storey + 1.4;
      const living = rooms.find((r) => r.kind === "living"),
        hall = rooms.find((r) => r.kind === "hall")!;
      const lamp = fluence([(hall.left + hall.right) / 2, stair.well.back], y, 5, 6);
      assert.ok(lamp > 0.02, `${shell.id} hall lamp ${lamp}`);
      // Flat fronts have no bay to compare with the room behind it.
      if (!living || !shell.bay.length) return;
      // A square bay has a solid post at its midpoint. Sample just inside the
      // glass and along the same line into the room, even on a deep projection.
      const pane = field.windows.find(
        ({ a, b, low, high }) =>
          low <= y && y < high && a[1] < -0.2 && Math.abs(a[1] - b[1]) < 0.01,
      );
      assert.ok(pane, `${shell.id} floor ${floor} has a front bay window`);
      const middle = (pane.a[0] + pane.b[0]) / 2;
      const [window, center, inner] = [
        daylight([middle, pane.a[1] + 0.3], y),
        daylight([middle, (living.front + living.back) / 2], y),
        daylight([(hall.left + hall.right) / 2, stair.well.back], y),
      ];
      assert.ok(
        window < 0.5 && window > 1.15 * center && center > 2 * inner,
        `${shell.id} floor ${floor}: ${[window, center, inner]}`,
      );
    });
    // Reflections must be able to find every window and every lamp.
    const marks = new Set(field.marks);
    field.windows.forEach((_, i) => assert.ok(marks.has(outside + i + 1), `window ${i}`));
    field.zones.forEach(({ lamp, first, last }, i) => {
      assert.ok(marks.has(i + 1), `zone ${i}`);
      if (!lamp) return;
      const cell = [...lamp.spot, lamp.y].map((v, a) => edges[a].findLastIndex((e) => e <= v));
      assert.ok(cell.every((c, a) => c >= first[a] && c <= last[a]));
    });
    // Plaster absorbs some light at each bounce, so the total stays bounded.
    let first = 0,
      later = 0;
    for (let i = 0; i < direct.length; i += 4) {
      first += direct[i];
      later += bounced[i];
    }
    assert.ok(later > 0.3 * first && later < 3 * first, `${later / first}`);
    // A cell boundary farther off would light a strip of one room from the next.
    for (const { a, b } of levels.flatMap((l) => l.partitions)) {
      const axis = a[0] === b[0] ? 0 : 1;
      assert.ok(edges[axis].some((e) => Math.abs(e - a[axis]) < partitionThickness / 2));
    }
    // Decode the lookup rows as the shader does. They must find every cell.
    const light = {
      uniforms: { night: { value: 0 }, sunlight: { value: new T.Color(1, 1, 1) } },
      ambient: new T.HemisphereLight(),
      beam: new T.DirectionalLight(),
      dir: new T.Vector3(0, 1, 0),
    } as unknown as Parameters<typeof roomLight>[2];
    const { uniforms, mix, dispose } = roomLight(field, shell, light);
    const texture = uniforms.indoorLight.value;
    const { data } = texture.image as { data: Uint16Array };
    // A frame only pays for one slice, and never shows a half mixed house.
    const work = mix();
    let slices = 0;
    while (!work.next().done) {
      slices++;
      assert.equal(texture.version, 0);
    }
    assert.ok(slices > 20 && texture.version === 1, `${slices} slices`);
    for (const axis of [0, 1]) {
      const e = edges[axis];
      for (let i = 0; i < e.length - 1; i++) {
        const metres = (e[i] + e[i + 1]) / 2 - e[0],
          entry = Math.floor(metres * 50),
          o = (size[0] * size[1] * size[2] * 2 + entry) * 4 + axis * 2;
        const [at, scale] = [data[o], data[o + 1]].map(T.DataUtils.fromHalfFloat);
        const cell = at + entry * 0.08 + scale * (metres - (entry + 0.5) * 0.02);
        assert.ok(Math.abs(cell - i - 0.5) < 0.02, `cell ${i} on axis ${axis} reads ${cell}`);
      }
    }
    dispose();
  }
});
test("a deep house is as near as its closest wall", () => {
  const ring: [number, number][] = [
    [0, 0],
    [8, 0],
    [8, 20],
    [0, 20],
  ];
  assert.equal(distanceTo(4, 10, ring), 0);
  assert.equal(distanceTo(4, -6, ring), 6);
  assert.equal(distanceTo(11, 24, ring), 5);
});
test("a house without drawn rooms keeps its outer doors shut", () => {
  for (const [, plan] of visited) {
    const { shell } = plan;
    const [x, z] = shell.point([shell.entry, -0.6]);
    const reached = () => {
      const { advance, arrive, body } = motion(map);
      const [X, Z] = shell.point([shell.entry, 1]);
      arrive(x, z, map.floor(x, z, shell.datum - grade(x, z))!);
      for (let i = 0; i < 120; i++) advance(1 / 60, X - x, Z - z, false);
      return shell.local(body.x, body.z)[1];
    };
    assert.ok(reached() > 0.5);
    plan.shut = true;
    assert.ok(reached() < 0);
    plan.shut = undefined;
  }
});
test("opening a house changes nothing that shows from the street", () => {
  const siding = [finish.clapboard, finish.shakes, finish.vinyl, finish.panel];
  // Every face with its place, texture and color.
  const faces = (batch: Batch) => {
    const found = new Map<string, { kind: number; y: number }>();
    for (let i = 0; i < batch.indices.length; i += 6) {
      const v = batch.indices[i] * 3;
      const key = [batch.positions, batch.courses, batch.colors]
        .flatMap((list) => list.slice(v, v + 12))
        .map((n) => n.toFixed(3))
        .join();
      found.set(key, { kind: batch.courses[v + 2] % 64, y: batch.positions[v + 1] });
    }
    return found;
  };
  const looks = new Set<string>();
  for (const [lot, plan] of visited) {
    const { shell, sealed } = plan,
      house = map.houses.get(lot)!,
      closed = new Batch(),
      open = new Batch(),
      glass = new Batch();
    house.glow(windowLamps(plan));
    house.draw(closed, false);
    house.draw(open, false, undefined, { glass, painted: open }, sealed);
    for (const [i, { door, ...place }] of shell.openings.entries()) {
      if (!door) continue;
      doorStreet(open, { ...place, door }, shell.datum, shell.accent);
      const [before, clear] = [open.indices.length, new Batch()];
      doorPaint(open, { ...place, door }, shell.datum, windowLamps(plan)[i]);
      doorGlass(clear, { ...place, door }, shell.datum);
      // Paint covers every real pane, and only those.
      assert.equal(clear.indices.length, open.indices.length - before);
      assert.equal(clear.indices.length > 0, door.glass !== "none");
      looks.add(door.glass);
    }
    const after = faces(open);
    for (const [key, { kind, y }] of faces(closed)) {
      // Siding and the base board split around the gaps.
      if (after.has(key) || siding.includes(kind)) continue;
      assert.ok(Math.abs(y - shell.datum) < 0.12, `${lot.id} loses finish ${kind} at ${y}`);
    }
  }
  assert.ok(looks.size > 1);
});
test("distant windows glow at night only where the room behind has a lamp on", () => {
  let lit = 0,
    dark = 0;
  for (const [lot, plan] of plans) {
    const { shell, levels } = plan,
      lamps = ceilingLamps(plan),
      glows = windowLamps(plan);
    shell.openings.forEach(({ a, b, low }, i) => {
      if (low < 0) return assert.equal(glows[i], undefined);
      // Step inside, and look up at the lamp of that room.
      const floor = Math.floor(low / shell.storey + 0.01),
        length = Math.hypot(b[0] - a[0], b[1] - a[1]),
        [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [s, t] = shell.local(
        x - ((b[1] - a[1]) / length) * 0.25,
        z + ((b[0] - a[0]) / length) * 0.25,
      );
      const room = levels[floor].rooms.find(
        (r) => s > r.left && s < r.right && t > r.front && t < r.back,
      );
      if (!room) return;
      const { clear } = room,
        lamp = lamps.find(
          ({ spot, y }) =>
            Math.floor(y / shell.storey) === floor &&
            spot[0] > clear.left &&
            spot[0] < clear.right &&
            spot[1] > clear.front &&
            spot[1] < clear.back,
        );
      assert.equal(glows[i], !!lamp?.lit, `${lot.id} opening ${i}`);
      if (glows[i]) lit++;
      else dark++;
    });
  }
  assert.ok(lit > dark && dark > 100, `${lit} lit, ${dark} dark`);
  // The tiles repaint a closed house in place, so nothing else may change.
  const [lot, plan] = visited[0],
    house = map.houses.get(lot)!;
  const [before, after] = [[], windowLamps(plan)].map((glows) => {
    house.glow(glows);
    const batch = new Batch();
    house.draw(batch, false);
    return batch;
  });
  assert.deepEqual(after.positions, before.positions);
  assert.deepEqual(after.indices, before.indices);
  assert.notDeepEqual(after.courses, before.courses);
});
test("side windows give way only where a neighbor covers them", () => {
  let kept = 0,
    removed = 0;
  for (const house of map.houses.values()) {
    const count = (covered: Parameters<typeof house.adjoin>[0]) => {
      house.adjoin(covered, false);
      const batch = new Batch();
      house.draw(batch, false);
      return batch.positions.length;
    };
    const all = count(() => false),
      none = count(() => true),
      here = count(map.blocked);
    assert.ok(here <= all && here >= none);
    kept += +(here > none);
    removed += +(here < all);
  }
  assert.ok(kept > 0 && removed > 0 && kept > removed, `${kept} kept, ${removed} removed`);
});

test("houses differ in their finishes while each one stays consistent", () => {
  const looks = new Set<string>(),
    heads = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const house = decoration(sample(`house-${i}`));
    assert.deepEqual(house, decoration(sample(`house-${i}`)));
    const trims = [house.stair, house.rail, ...house.flats.map(({ trim }) => trim)];
    for (const surface of [roomFinish.stain, roomFinish.trim])
      assert.ok(
        new Set(trims.filter((t) => t.surface === surface).map((t) => t.color)).size <= 1,
        "one stain and one white run through a house",
      );
    assert.equal(new Set(house.flats.map(({ kitchen }) => kitchen)).size, 3);
    if (house.heads === "plain")
      assert.ok(house.flats.every(({ trim }) => trim.surface === roomFinish.trim));
    heads.add(house.heads);
    looks.add(JSON.stringify(house));
  }
  assert.equal(heads.size, 3);
  assert.ok(looks.size > 180, `${looks.size} different houses out of 200`);
});

test("recorded kitchens, baths and heat reach the flats they describe", () => {
  // Three flats in one record, then condo units listed on their own.
  const whole = { households: 3, kitchen: "NSL", bath: "NSM", condition: "A", heat: "F" };
  assert.deepEqual(
    upkeepOf(sample("whole", whole)).map(({ kitchen, bath }) => `${kitchen}${bath}`),
    ["NN", "SS", "LM"],
  );
  const unit = { storeys: 1, bedrooms: 2, baths: 1, rooms: 5 };
  const units = [
    { ...unit, floor: 1, kitchen: "N", heat: "W" },
    { ...unit, floor: 2, storeys: 2, kitchen: "M", heat: "E" },
  ];
  assert.deepEqual(
    upkeepOf(sample("condos", { households: 2, units })).map(({ kitchen }) => kitchen),
    ["N", "M", "M"],
  );
  const share = (assessed: Assessed, test: (house: ReturnType<typeof decoration>) => boolean) =>
    Array.from({ length: 200 }, (_, i) => decoration(sample(`share-${i}`, assessed))).filter(test)
      .length / 200;
  for (const [heat, kind] of [
    ["F", "grille"],
    ["P", "grille"],
    ["E", "cover"],
  ])
    assert.equal(
      share({ households: 3, heat }, ({ flats }) => flats.every((f) => f.heat === kind)),
      1,
    );
  assert.equal(
    share({ households: 3, heat: "W" }, ({ flats }) => flats.some((f) => f.heat === "grille")),
    0,
  );
  const gutted = ({ heads }: { heads: string }) => heads === "plain";
  assert.equal(share({ households: 3, kitchen: "NNN" }, gutted), 0);
  assert.equal(share({ households: 3, kitchen: "LLL" }, gutted), 1);
  const [good, average] = ["G", "A"].map((condition) =>
    share({ households: 3, kitchen: "MMM", condition }, gutted),
  );
  assert.ok(good > 0.5 && average < 0.3, `${good} and ${average} renovated`);
  // A footed tub never stands in a modern bath.
  const footed = (house: ReturnType<typeof decoration>) => house.flats.some((f) => f.footed);
  assert.equal(share({ households: 3, kitchen: "NNN", bath: "MMM" }, footed), 0);
  assert.ok(share({ households: 3, bath: "NNN" }, footed) > 0.5);
});

test("a molding turns back to the wall at both ends", () => {
  const paint = { color: 0, surface: roomFinish.trim },
    face: Face = (u, v, d) => [u, v, d];
  const profile = entablature(0.13);
  const [plain, returned] = [new Batch(), new Batch()];
  sweep(
    plain,
    profile,
    (w, d) => face(0, w, d),
    (w, d) => face(1, w, d),
    paint,
  );
  ledge(returned, face, profile, 0, 1, 0, 0.022, paint);
  assert.equal(returned.indices.length, plain.indices.length * 3);
});

test("doors hang only where a room needs one and open for someone headed through", () => {
  for (const [, plan] of visited) {
    const doors = roomDoors(plan);
    assert.deepEqual(doors, roomDoors(plan));
    const kindAt = (floor: number, s: number, t: number) =>
      plan.levels[floor].rooms.find(
        (r) => s >= r.left && s <= r.right && t >= r.front && t <= r.back,
      )?.kind;
    const open = ["hall", "living", "dining", "kitchen"];
    for (const door of doors) {
      const { floor, middle, into, across, stand } = door;
      for (const other of doors)
        if (other !== door && other.floor === floor)
          for (const [s, t] of stand)
            assert.ok(
              Math.hypot(s - other.middle[0], t - other.middle[1]) > 0.45,
              "an open leaf leaves the other doorways free",
            );
      const beside = (d: number) =>
        kindAt(floor, middle[0] + into[0] * d, middle[1] + into[1] * d)!;
      assert.ok(!open.includes(beside(0.3)) || !open.includes(beside(-0.3)));
      for (const way of [-1, 1]) {
        const at = (d: number): Spot => [
          middle[0] + into[0] * d * way,
          middle[1] + into[1] * d * way,
        ];
        const toward: Spot = [-into[0] * way, -into[1] * way];
        assert.ok(headedThrough(door, at(1.4), toward, 1.6), "opens on the way in");
        assert.ok(!headedThrough(door, at(0.65), across, 1.6), "stays put for someone passing by");
        assert.ok(!headedThrough(door, at(1), [-toward[0], -toward[1]], 1.6), "or walking away");
        assert.ok(!headedThrough(door, at(4), toward, 1.6), "or across the room");
      }
    }
    // Every private room has a door, and baths and flats can be shut.
    for (const [floor, { rooms }] of plan.levels.entries())
      for (const room of rooms) {
        if (open.includes(room.kind) || room.kind === "stair" || room.kind === "vestibule")
          continue;
        assert.ok(
          doors.some(
            ({ floor: f, middle: [s, t] }) =>
              f === floor &&
              s > room.left - 0.1 &&
              s < room.right + 0.1 &&
              t > room.front - 0.1 &&
              t < room.back + 0.1,
          ),
          `${room.kind} on floor ${floor}`,
        );
      }
  }
});
test("heaters stand under windows and clear of the doorways", () => {
  for (const [, plan] of plans) {
    const all = heaters(plan);
    // The windows of a shut wing have no heaters.
    assert.ok(all.length >= plan.shell.floors * (plan.wingShut ? 1.5 : 2.5), plan.shell.id);
    // Low covers carry on around the bay of every floor.
    for (let floor = 0; floor < plan.shell.floors; floor++) {
      const here = all.filter((heater) => heater.floor === floor);
      if (here[0].kind === "cover" && plan.shell.bay.length)
        assert.ok(here.some(({ a, b }) => Math.min(a[1], b[1]) < 0));
    }
    for (const { floor, a, b } of all)
      for (const { floor: f, middle } of roomDoors(plan)) {
        const clear = distanceTo(...middle, [a, b]);
        assert.ok(f !== floor || clear > radiator.far + 0.6, `${plan.shell.id} ${clear}`);
      }
  }
});

test("every flat gets a working kitchen and bath, clear of doors and windows", () => {
  for (const [, plan] of plans) {
    const { shell } = plan;
    const all = fittings(plan);
    for (let floor = 0; floor < shell.floors; floor++) {
      const here = all.filter((item) => item.floor === floor);
      const kinds = here.flatMap((item) =>
        item.kind === "counter" ? item.modules.map(({ kind }) => kind) : [item.kind],
      );
      const bath = ["tub", "toilet", "basin"] as const,
        kitchen = plan.levels[floor].upper ? [] : (["sink", "range", "fridge"] as const);
      for (const kind of [...bath, ...kitchen])
        assert.ok(kinds.includes(kind), `${shell.id} floor ${floor} lacks a ${kind}`);
      const zones = reserved(plan, floor),
        floors = here.map((item) => footprint(item, 0, item.width, item.depth));
      here.forEach((item, i) => {
        if (item.kind === "counter") {
          const sum = item.modules.reduce((total, { width }) => total + width, 0);
          assert.ok(Math.abs(sum - item.width) < 0.02, "modules fill the counter");
        }
        if (item.kind === "counter" || item.kind === "fridge")
          assert.ok(!zones.some((zone) => overlaps(zone, floors[i])), `${item.kind} is in the way`);
        for (let j = 0; j < i; j++) assert.ok(!overlaps(floors[i], floors[j]));
      });
    }
  }
});

test("homes on the hill open with different layouts", () => {
  assert.ok(plans.length > 210, `${plans.length} houses open`);
  const layouts = new Map<string, number>(),
    kinds = new Set<string>();
  for (const [, { levels }] of plans) {
    const key = JSON.stringify(
      levels.map(({ rooms }) =>
        rooms.map((r) => [r.kind, ...[r.left, r.right, r.front, r.back].map((v) => v.toFixed(1))]),
      ),
    );
    layouts.set(key, (layouts.get(key) ?? 0) + 1);
    kinds.add(levels[0].rooms.map((r) => r.kind).join());
  }
  assert.ok(layouts.size > plans.length * 0.8, `${layouts.size} different plans`);
  assert.ok(kinds.size > 12, `${kinds.size} arrangements`);
  assert.ok(Math.max(...layouts.values()) < 5);
});
test("a single household has one kitchen and an open stair", () => {
  let single = 0;
  for (const [, plan] of plans) {
    const { shell, levels } = plan;
    if (shell.assessed?.households !== 1) continue;
    single++;
    const kitchens = levels.flatMap(({ rooms }) => rooms.filter((r) => r.kind === "kitchen"));
    assert.equal(kitchens.length, 1);
    const [stair] = levels[0].rooms.filter((r) => r.kind === "stair");
    const middle = (stair.front + stair.back) / 2;
    assert.ok(
      !roomDoors(plan).some(
        ({ middle: [s, t] }) =>
          Math.abs(s - stair.right) < 0.1 && Math.abs(t - middle) < stair.back - middle,
      ),
    );
  }
  assert.ok(single > 0);
});

test("no wall stands inside a window bay", () => {
  let bays = 0;
  for (const [{ id }, { shell, levels, sealed }] of plans) {
    for (const side of [0, 1]) {
      // How far each corner of the siding stands out, from front to back.
      const edge = shell.sides[side].map(([s, t]) => ({ t, out: side ? s - shell.width : -s }));
      shell.openings.forEach(({ a, b, door }, index) => {
        const [p, q] = [shell.local(...a), shell.local(...b)],
          t = (p[1] + q[1]) / 2;
        const near = (p[0] + q[0]) / 2 > shell.width / 2 === !!side;
        if (door || !near || t < 0.1 || t > shell.depth - 0.1 || sealed.includes(index)) return;
        const out = side ? (p[0] + q[0]) / 2 - shell.width : -(p[0] + q[0]) / 2;
        const front = edge.findLast((c) => c.t < t && c.out < out - 0.5),
          back = edge.find((c) => c.t > t && c.out < out - 0.5);
        if (!front || !back || back.t - front.t > 4.8) return;
        bays++;
        for (const { partitions } of levels)
          for (const { a, b } of partitions) {
            if (a[1] !== b[1] || a[1] < front.t + 0.3 || a[1] > back.t - 0.3) continue;
            const end = side ? b[0] - shell.width : -a[0];
            assert.ok(end < front.out - 0.1, `${id} has a wall in a bay at ${a[1].toFixed(1)}`);
          }
      });
    }
  }
  assert.ok(bays > 50, `${bays} windows stand in bays`);
});

test("wires and branches stay outside the rooms", () => {
  let drops = 0;
  for (const { a, b, drop } of map.cables) {
    const lot = drop && plans.find(([lot]) => inside(...b, map.houses.get(lot)!.body));
    if (!lot) continue;
    drops++;
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const back = 0.1 / length;
    const [x, z] = [b[0] + (a[0] - b[0]) * back, b[1] + (a[1] - b[1]) * back];
    assert.ok(!inside(x, z, map.houses.get(lot[0])!.body), `a wire enters ${lot[0].id}`);
  }
  assert.ok(drops > 20, `${drops} drops reach open houses`);
  let trees = 0;
  for (const site of map.sites) {
    if (site.kind !== "tree" || !site.crownSpace?.some((d) => d < 3)) continue;
    trees++;
    const { inset } = pruning(site, map.blocked);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const twig = new T.Vector3(site.x + 5 * Math.cos(a), 5, -site.z + 5 * Math.sin(a));
      inset(twig, 0.35);
      assert.ok(!map.blocked(twig.x, -twig.z), `a twig of the tree at ${site.x},${site.z}`);
    }
  }
  assert.ok(trees > 100, `${trees} trees stand near walls`);
});

test("a rear porch leaves the sky to the windows behind it", () => {
  let behind = 0;
  for (const [, { shell }] of plans) {
    if (!shell.rear) continue;
    const { skylines } = houseJob(shell, map.blocked);
    shell.openings.forEach(({ a, b, door }, i) => {
      const [s, t] = shell.local((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      if (door || t < shell.depth - 0.05 || s < shell.rear!.left || s > shell.rear!.right) return;
      behind++;
      assert.ok(Math.min(...skylines[i]) < 1.5, `${shell.id} has a dark rear window`);
    });
  }
  assert.ok(behind > 20, `${behind} windows open onto porches`);
});

test("homes follow the assessed units and share out a whole house", () => {
  const unit = (floor: number, storeys: number, bedrooms = 2, rooms = 5) => ({
    floor,
    storeys,
    bedrooms,
    rooms,
    baths: 1,
  });
  const house = (floors: number, assessed: object) =>
    homesOf({ floors, depth: 16, assessed: { households: 3, ...assessed } });
  // The top unit of 124 Calumet Street climbs into the attic.
  const calumet = house(3, { units: [unit(1, 1), unit(2, 1, 3), unit(3, 2, 4, 7)] });
  assert.deepEqual(
    calumet.map(({ floors, attic }) => [floors, attic]),
    [
      [[0], false],
      [[1], false],
      [[2], true],
    ],
  );
  assert.ok(calumet[2].target!.bedrooms < 4);
  // A garden unit keeps some of its rooms in the basement.
  const garden = house(3, { units: [unit(0, 2, 3, 6), unit(2, 1), unit(3, 1)] });
  assert.deepEqual(garden[0].floors, [0]);
  assert.ok(garden[0].target!.rooms < 6);
  // Units side by side do not fill floors in turn.
  const beside = house(3, { households: 2, units: [unit(1, 3), unit(1, 3)] });
  assert.ok(beside.every(({ target }) => !target));
  const split = house(3, { storeys: 3, bedrooms: 8, baths: 3, rooms: 16 });
  assert.deepEqual(
    split.map(({ target }) => target!.bedrooms),
    [2, 3, 3],
  );
});
test("most homes have the bedrooms on record", () => {
  let known = 0,
    exact = 0;
  for (const [, { shell, levels, wingShut }] of plans)
    for (const { floors, target } of homesOf(shell)) {
      // The records count the rooms of a wing that stays shut.
      if (!target || wingShut) continue;
      known++;
      const rooms = floors.flatMap((floor) => levels[floor].rooms);
      exact += +(rooms.filter(({ kind }) => kind === "bedroom").length === target.bedrooms);
    }
  assert.ok(known > 500, `${known} homes on record`);
  assert.ok(exact > known * 0.8, `${exact} of ${known} match`);
});
test("second baths go where the records have more baths than floors", () => {
  const extras = (assessed: object, floors = 3) =>
    homesOf({ floors, depth: 16, assessed: { households: 3, storeys: 3, ...assessed } }).map(
      ({ target }) => target!.extra,
    );
  const rooms = { bedrooms: 9, rooms: 18 };
  assert.deepEqual(
    extras({ ...rooms, baths: 3 }).map(({ baths }) => baths),
    [0, 0, 0],
  );
  // One of the five is a half bath. No flat gets more than one extra.
  const five = extras({ ...rooms, baths: 5, half: 1 });
  assert.equal(
    five.reduce((sum, { baths }) => sum + baths, 0),
    2,
  );
  assert.equal(
    five.reduce((sum, { half }) => sum + half, 0),
    1,
  );
  assert.ok(extras({ ...rooms, baths: 12 }).every(({ baths }) => baths === 1));

  let wanted = 0,
    built = 0,
    halves = 0;
  for (const [, plan] of plans) {
    const { shell, levels } = plan,
      all = fittings(plan);
    for (const { floors, target } of homesOf(shell)) {
      const second = floors.filter(
        (floor) => levels[floor].rooms.filter(({ kind }) => kind === "bath").length > 1,
      );
      assert.ok(second.length <= (target?.extra.baths ?? 0), `${shell.id} has a bath to spare`);
      wanted += target?.extra.baths ?? 0;
      built += second.length;
      for (const floor of second) {
        const count = (kind: string) =>
          all.filter((item) => item.floor === floor && item.kind === kind).length;
        const half = levels[floor].rooms.filter((room) => room.half).length;
        halves += half;
        assert.deepEqual([count("toilet"), count("basin"), count("tub")], [2, 2, 2 - half]);
      }
    }
  }
  assert.ok(built > wanted * 0.5, `${built} of ${wanted} second baths`);
  assert.ok(halves > 10, `${halves} half baths`);
});
test("rooms that cannot reach into a rear wing stop at the wall in front of it", () => {
  const shut = plans.filter(([, { wingShut }]) => wingShut);
  assert.ok(shut.length > 20, `${shut.length} houses with a shut wing`);
  for (const [lot, { shell, levels, sealed }] of shut) {
    const whole = map.houses.get(lot)!.shell()!;
    // The page asks for the same rooms without another search.
    assert.deepEqual(deckerPlan(whole, true)?.levels, levels, lot.id);
    assert.ok(shell.depth < whole.depth && !shell.rear, lot.id);
    for (const { envelope } of levels)
      assert.ok(
        envelope.every(([, t]) => t < shell.depth),
        lot.id,
      );
    // Doors and windows on the wing stay painted.
    shell.openings.forEach(({ a, b }, i) => {
      const t = (shell.local(...a)[1] + shell.local(...b)[1]) / 2;
      assert.ok(t < shell.depth + 0.05 || sealed.includes(i), `${lot.id} opening ${i}`);
    });
  }
});
test("a step at the back of a house does not close it", () => {
  // These match open neighbors except for a notch behind the last room.
  const open = new Set(plans.map(([{ id }]) => id));
  for (const id of ["B030827", "B030875", "B031041"]) assert.ok(open.has(id), id);
  assert.ok(plans.length > 325, `${plans.length} open houses`);
});
test("rear doors open into the house, clear of a stepped side wall", () => {
  for (const [{ id }, { shell }] of plans) {
    if (!shell.rear) continue;
    const t = shell.depth - 0.6;
    const [left, right] = shell.sides.map((side) => {
      const i = side.findIndex((p) => p[1] >= t),
        [[s, from], [S, to]] = [side[i - 1], side[i]];
      return s + ((S - s) * (t - from)) / (to - from);
    });
    const { door } = shell.rear;
    assert.ok(door > left + 0.47 && door < right - 0.47, id);
  }
});
test("a low rear deck has steps that walk down to the yard and back", () => {
  let low = 0,
    stepped = 0;
  for (const [{ id }, { shell }] of plans) {
    const { rear } = shell;
    if (!rear || rear.first) continue;
    // Decks high over a falling yard keep to their doors.
    const drop = shell.datum - grade(...shell.point([rear.door, rear.back + 1]));
    if (drop < 1.6) low++;
    if (!rear.steps) continue;
    stepped++;
    const { left, right, count, rise, tread } = rear.steps;
    assert.ok(rise > 0.09 && rise < 0.19, `${id} rises ${rise}`);
    assert.ok(right - left > 0.8 && left >= rear.left - 0.2 && right <= rear.right + 0.2, id);
    const foot = rear.back + (count - 1) * tread + 0.7;
    const path = Array.from(
      { length: Math.ceil((foot - rear.back + 0.4) / 0.05) },
      (_, i): Spot => [(left + right) / 2, foot - i * 0.05],
    );
    let level = 0;
    for (const spots of [path, [...path].reverse()]) {
      for (const [s, t] of spots) {
        const [x, z] = shell.point([s, t]);
        const next = map.walkFloor(x, z, level);
        assert.ok(next !== undefined && Math.abs(next - level) < 0.55, `${id} stops at ${t}`);
        assert.ok(!map.contact(x, z, next, bodyRadius), `${id} is blocked at ${t}`);
        level = next;
      }
      const [x, z] = shell.point(spots.at(-1)!);
      const height = level + grade(x, z) - shell.datum;
      if (spots === path) assert.ok(Math.abs(height) < 0.05, `${id} reaches ${height}`);
      else assert.ok(Math.abs(level - map.floor(x, z)!) < 0.02, `${id} ends above the yard`);
    }
  }
  assert.ok(stepped > low * 0.6, `${stepped} of ${low} low decks have steps`);
});
test("a raised level leads from its own stair to the lower roof", () => {
  const raised = plans.filter(([, { shell }]) => shell.raised !== undefined);
  assert.ok(raised.some(([{ id }]) => id === "B031542"));
  for (const [{ id }, plan] of raised) {
    const { shell, levels, stairs } = plan,
      [shared, { well, gap, turn, own }] = stairs,
      front = shell.raised!,
      floor = shell.floors - 1;
    // The front stair ends below, and the flight up starts inside the home. The
    // shared rear stair comes up behind a door beside it.
    assert.equal(shared.top, floor);
    assert.deepEqual(own, [floor]);
    assert.ok(well.back > shell.depth - 0.5, `${id} climbs at the very back`);
    const entries = roomDoors(plan).filter((door) => door.floor === floor && door.entry);
    const rear = entries.find(({ middle: [s, t] }) => s > gap[0] && Math.abs(t - well.front) < 0.1);
    assert.ok(rear, `${id} has a door to the rear stairs`);
    assert.ok(
      rear.stand.every(([s, t]) => s > gap[1] && t > well.front - partitionThickness),
      `${id} opens it clear of its own stair`,
    );
    const home = { left: well.left, right: gap[0], front: well.front - 0.5, back: well.front };
    assert.ok(
      commonRooms(plan, floor).every((r) => r.left >= home.right || r.back <= home.front),
      `${id} keeps the foot of its stair to itself`,
    );
    assert.equal(levels.length, shell.floors + 1);
    assert.ok(homesOf(shell).at(-1)!.floors.includes(shell.floors), `${id} keeps it with a home`);
    const [up, down] = [(well.left + gap[0]) / 2, (gap[1] + well.right) / 2];
    // Up both flights, out through the door, over the landing and onto the roof.
    const corners: Spot[] = [
      [up, well.front - 0.6],
      [up, turn + 0.5],
      [down, turn + 0.5],
      [down, well.front - 0.55],
      [roofDoor, well.front - 0.55],
      [roofDoor, front - 0.8],
      [3.2, front - 0.8],
      [3.6, front - 2.5],
    ];
    let height = (shell.floors - 1) * shell.storey;
    const step = (s: number, t: number) => {
      const [x, z] = shell.point([s, t]),
        lift = shell.datum - grade(x, z);
      const next = map.walkFloor(x, z, height + lift);
      return next === undefined || map.contact(x, z, next, bodyRadius) ? undefined : next - lift;
    };
    for (let i = 1; i < corners.length; i++) {
      const [[s, t], [S, T]] = [corners[i - 1], corners[i]],
        count = Math.ceil(Math.hypot(S - s, T - t) / 0.05);
      for (let k = 0; k <= count; k++) {
        const spot: Spot = [s + ((S - s) * k) / count, t + ((T - t) * k) / count];
        const next = step(...spot);
        assert.ok(next !== undefined, `${id} stops at ${spot}`);
        assert.ok(Math.abs(next - height) < 0.55, `${id} jumps at ${spot}`);
        height = next;
      }
    }
    assert.ok(Math.abs(height - lowerRoof(shell)) < 0.01, `${id} ends at ${height}`);
    // Nobody walks off any edge.
    for (const [s, t] of [
      [0, 2],
      [shell.width, 2],
      [3.6, 0],
    ])
      assert.equal(step(s, t), undefined, `${id} has an open edge at ${[s, t]}`);
  }
});
test("a side wall that steps in near the back stays in to the rear corner", () => {
  let stepped = 0;
  for (const [{ id, ring }, { body }] of map.houses) {
    const { leftWall, rightWall } = map.profile.homes![id];
    const [left, right] = [leftWall, rightWall].map((wall) => wall?.at(-1) ?? 0);
    if (left + right > 0.2) stepped++;
    const corner = ([x, z]: Spot, inset: number) =>
      body.some(([u, v]) => Math.abs(Math.hypot(u - x, v - z) - inset) < 0.05);
    assert.ok(corner(ring[2], right) && corner(ring[3], left), id);
  }
  assert.ok(stepped > 300, `${stepped} houses step in`);
});
test("front steps leave a way past the house next door", () => {
  const all = [...map.houses];
  for (const [{ id, ring }, { support }] of all) {
    const [[x, z], [X, Z]] = ring,
      width = Math.hypot(X - x, Z - z),
      [dx, dz] = [(X - x) / width, (Z - z) / width];
    const near = all.filter(
      ([other]) => other.id !== id && Math.hypot(other.ring[0][0] - x, other.ring[0][1] - z) < 50,
    );
    for (let u = 0; u < width; u += 0.15)
      for (let d = 0; d < 2.4; d += 0.1) {
        const p: Spot = [x + dx * u + dz * d, z + dz * u - dx * d];
        if (support(...p) === undefined) continue;
        // Someone can pass between the last step and a wall in front of it.
        for (const ahead of [0, 0.3, 0.55]) {
          const q: Spot = [p[0] + dz * ahead, p[1] - dx * ahead];
          const hit = near.find(([, { body }]) => inside(...q, body));
          assert.ok(!hit, `${hit?.[0].id} blocks the steps of ${id}`);
        }
      }
  }
});
