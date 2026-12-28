import { test } from "node:test";
import * as T from "three";
import assert from "node:assert/strict";
import { map } from "./city.ts";
import { bodyRadius } from "../src/generation/contacts.ts";
import { grade, inside } from "../src/generation/geography.ts";
import { hasClearance, motion } from "../src/viewer/motion.ts";
import { Batch } from "../src/render/geometry.ts";
import { Instances } from "../src/render/model.ts";
import { drawInterior } from "../src/interiors/draw.ts";
import { decoration, roomFinish } from "../src/interiors/finishes.ts";
import { entablature, ledge, sweep, type Face } from "../src/interiors/molding.ts";
import { headedThrough, roomDoors } from "../src/interiors/doors.ts";
import { fittings, footprint, overlaps, reserved } from "../src/interiors/fittings.ts";
import { heaters, radiator } from "../src/interiors/heating.ts";
import { bakeLight, channels, lightJob, outside } from "../src/interiors/light.ts";
import { roomLight } from "../src/render/roomLight.ts";
import { deckerPlan } from "../src/interiors/decker.ts";
import { partitionThickness, slabThickness, type Plan, type Spot } from "../src/interiors/plan.ts";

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
  assert.equal(map.interiors.size, map.profile.interiors!.length);
  for (const [lot, plan] of map.interiors) {
    const { shell, levels } = plan;
    const visited = explore(plan);
    levels.forEach(({ rooms }, floor) => {
      const here = visited.filter((p) => Math.abs(p.y - floor * shell.storey) < 0.05);
      for (const r of rooms)
        assert.ok(
          here.some(
            ({ s, t }) =>
              s > r.left + 0.3 && s < r.right - 0.3 && t > r.front + 0.3 && t < r.back - 0.3,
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
    // Nobody falls through the well or leaves through a wall.
    for (const { s, t, y } of visited) {
      if (t < 0.1 || t > shell.depth - 0.1) continue;
      assert.ok(s > 0.1 && s < shell.width - 0.1);
      assert.ok(y > -0.05 && y < (shell.floors - 1) * shell.storey + 0.05);
    }
  }
});
test("partitions avoid the glass and a floor plan is stable across reloads", () => {
  assert.ok(map.interiors.size);
  for (const [lot, plan] of map.interiors) {
    const { shell, levels } = plan;
    for (const { partitions } of levels)
      for (const { a, b } of partitions)
        for (const [s, t] of [a, b])
          for (const o of shell.openings) {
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
  for (const [lot, plan] of map.interiors) {
    const { shell, envelope, levels } = plan;
    assert.ok(levels.every(({ rooms }) => rooms.some((r) => r.kind === "bedroom")));
    const [x, z] = shell.point([shell.width / 2, shell.depth / 2]);
    for (const [other, house] of map.houses) {
      if (other === lot || Math.hypot(other.ring[0][0] - x, other.ring[0][1] - z) > 45) continue;
      const batch = new Batch();
      house.draw(batch, false);
      house.draw(batch, true, new Instances());
      for (let i = 0; i < batch.positions.length; i += 3) {
        const [s, t] = shell.local(batch.positions[i], -batch.positions[i + 2]);
        const y = batch.positions[i + 1] - shell.datum;
        if (y < 0 || y > shell.floors * shell.storey - 0.3) continue;
        assert.ok(!inside(s, t, envelope), `${other.id} reaches ${s.toFixed(2)}, ${t.toFixed(2)}`);
      }
    }
  }
});
test("walls keep the camera clear while the walker slides along them at an indoor pace", () => {
  for (const plan of map.interiors.values()) {
    const { shell, levels } = plan;
    const living = levels[0].rooms.find((r) => r.kind === "living")!;
    const s = (living.left + living.right) / 2,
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
    const [a, b] = [shell.point([living.right - 0.5, t]), shell.point([living.right, t + 1])];
    arrive(...a, map.floor(...a, shell.datum - grade(...a))!);
    for (let i = 0; i < 30; i++) advance(1 / 60, b[0] - a[0], b[1] - a[1], false);
    assert.ok(shell.local(body.x, body.z)[1] > t + 0.3, "the walker slides along the side wall");
  }
});
test("the stairwell stays open through every floor and ceiling", () => {
  for (const plan of map.interiors.values()) {
    const { shell, stair } = plan;
    const batch = new Batch();
    drawInterior(batch, plan);
    const { well, tread } = stair;
    const { positions, indices } = batch;
    const corner = (k: number) => {
      const i = indices[k] * 3;
      const [s, t] = shell.local(positions[i], -positions[i + 2]);
      return [s, t, positions[i + 1] - shell.datum];
    };
    // Look down through the first three treads, which lie clear of each slab.
    for (const s of [well.left + 0.4, well.right - 0.4]) {
      const t = well.front + tread * 1.5;
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
        if (Math.abs(a[2] - b[2]) > 0.001 || Math.abs(a[2] - c[2]) > 0.001) continue;
        const side = (p: number[], q: number[]) =>
          Math.sign((q[0] - p[0]) * (t - p[1]) - (q[1] - p[1]) * (s - p[0]));
        if (side(a, b) !== side(b, c) || side(b, c) !== side(c, a)) continue;
        // Only the slabs repeat at whole storeys, and the lowest floor stays solid.
        for (let floor = 1; floor < shell.floors; floor++) {
          const y = floor * shell.storey;
          for (const slab of [y, y - slabThickness])
            assert.ok(Math.abs(a[2] - slab) > 0.01, `slab at ${a[2]}`);
        }
      }
    }
  }
});
test("the walker climbs and descends every flight without stalling or jolting", () => {
  for (const { shell, stair } of map.interiors.values()) {
    const { well, gap, steps, tread } = stair;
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
    const route = Array.from({ length: shell.floors - 1 }, () => climb).flat();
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
        const goal = path === route ? (shell.floors - 1) * shell.storey : 0;
        assert.ok(Math.abs(height() - goal) < 0.01, `${height()}`);
      }
    }
  }
});
test("daylight enters through the windows and lamps light the inner halls", () => {
  for (const plan of map.interiors.values()) {
    const { shell, levels, stair } = plan;
    // A worker receives the job, so it must survive a structured clone.
    const field = bakeLight(structuredClone(lightJob(plan, map.blocked)));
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
      const living = rooms.find((r) => r.kind === "living")!,
        hall = rooms.find((r) => r.kind === "hall")!;
      const middle = (living.left + living.right) / 2;
      const [window, center, inner] = [
        daylight([middle, living.front - 0.3], y),
        daylight([middle, (living.front + living.back) / 2], y),
        daylight([(hall.left + hall.right) / 2, stair.well.back], y),
      ];
      assert.ok(window < 0.5 && window > 1.5 * center && center > 3 * inner, `floor ${floor}`);
      const lamp = fluence([(hall.left + hall.right) / 2, stair.well.back], y, 5, 6);
      assert.ok(lamp > 0.02, `hall lamp ${lamp}`);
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
    const { uniforms, dispose } = roomLight(field, shell, light);
    const { data } = uniforms.indoorLight.value.image as { data: Uint16Array };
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
test("a house without drawn rooms keeps its outer doors shut", () => {
  for (const plan of map.interiors.values()) {
    const { shell } = plan;
    const [x, z] = shell.point([shell.entry, shell.bay[0][1] - 0.6]);
    const reached = () => {
      const { advance, arrive, body } = motion(map);
      const [X, Z] = shell.point([shell.entry, shell.bay[0][1] + 1]);
      arrive(x, z, map.floor(x, z, shell.datum - grade(x, z))!);
      for (let i = 0; i < 120; i++) advance(1 / 60, X - x, Z - z, false);
      return shell.local(body.x, body.z)[1];
    };
    assert.ok(reached() > shell.bay[0][1] + 0.5);
    plan.shut = true;
    assert.ok(reached() < shell.bay[0][1]);
    plan.shut = undefined;
  }
});
test("side windows give way only where a neighbor covers them", () => {
  let kept = 0,
    removed = 0;
  for (const house of map.houses.values()) {
    const count = (covered: Parameters<typeof house.adjoin>[0]) => {
      house.adjoin(covered);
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
    const house = decoration(`house-${i}`, 3);
    assert.deepEqual(house, decoration(`house-${i}`, 3));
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
  for (const plan of map.interiors.values()) {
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
  for (const plan of map.interiors.values()) {
    const all = heaters(plan);
    assert.ok(all.length >= plan.shell.floors * 4);
    for (const { floor, a, b } of all)
      for (const { floor: f, middle } of roomDoors(plan)) {
        const [s, t] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const clear = Math.hypot(s - middle[0], t - middle[1]);
        assert.ok(
          f !== floor || clear > Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + radiator.far + 0.6,
        );
      }
  }
});

test("every flat gets a working kitchen and bath, clear of doors and windows", () => {
  let plans = 0;
  for (const house of map.houses.values()) {
    const shell = house.shell(),
      plan = shell && deckerPlan(shell);
    if (!plan) continue;
    plans++;
    const all = fittings(plan);
    for (let floor = 0; floor < shell.floors; floor++) {
      const here = all.filter((item) => item.floor === floor);
      const kinds = here.flatMap((item) =>
        item.kind === "counter" ? item.modules.map(({ kind }) => kind) : [item.kind],
      );
      for (const kind of ["sink", "range", "fridge", "tub", "toilet", "basin"] as const)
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
  assert.ok(plans > 1);
});
