import * as T from "three";
import { Batch, assemble, type Packed } from "./geometry.ts";
import { doorGlass, doorPaint, doorRoom, doorStreet } from "../buildings/outerDoor.ts";
import type { District } from "../generation/district.ts";
import { distanceTo, grade, type Lot } from "../generation/geography.ts";
import type { HouseResult } from "../interiors/house.worker.ts";
import type { LampResult } from "../interiors/lamps.worker.ts";
import { houseJob, sendShell, type HouseJob } from "../interiors/light.ts";
import { windowLamps } from "../interiors/lamps.ts";
import { roomLight } from "./roomLight.ts";
import { decoration } from "../interiors/finishes.ts";
import { doorLeaf, headedThrough, pin, roomDoors, type Door } from "../interiors/doors.ts";
import { doorHead, mainBlock, type Plan, type Shell, type Spot } from "../interiors/plan.ts";
import { loadRooms } from "./textures.ts";
import type { Daylight } from "./daylight.ts";
import type { streetscape } from "./material.ts";

// Meters to the nearest wall, so a deep house opens as early as a shallow one.
// Rooms open well before the door is in reach. The gap between the distances
// stops a house at the edge from switching back and forth.
const openAt = 20,
  closeAt = 26,
  // Rooms are planned, lit and built over this approach, nearest first.
  readyAt = 58,
  dropAt = 78,
  // Painted windows learn which lamps are on from this far.
  glowAt = 240,
  // The room scans download from this far, well before the first door.
  fetchFrom = 160,
  // Painted windows cover the rooms at the far distance and are gone at the near
  // one. A house that opens late takes this many seconds instead.
  clearAt = 9,
  coverAt = 17,
  dissolveSeconds = 1.4,
  // Rows stand close together, so only the nearest houses keep their rooms.
  mostOpen = 6,
  mostReady = 14,
  // Milliseconds of each frame for getting rooms ready, one small step at a time.
  budget = 2;

// Every house stands closed in its tile. Near the walker it gives way to a cut
// shell with rooms behind it. Only nearby houses keep their rooms in memory.
export function interiors(
  map: Pick<District, "interiors" | "houses" | "blocked">,
  scene: T.Scene,
  light: Daylight,
  { material, glazing, indoors, dissolving }: ReturnType<typeof streetscape>,
  renderer: T.WebGLRenderer,
  veil: (lot: Lot, hidden: boolean) => void,
  relight: (lot: Lot) => void,
) {
  // A door between rooms. Once someone heads through, it stays open behind them.
  type RoomLeaf = {
    door: Door;
    pivot: T.Object3D;
    yaw: number;
    turn: number;
    swing: number;
    used: boolean;
  };
  type Leaf = { mesh: T.Mesh; x: number; z: number; y: number; swing: number };
  const houses = [...map.interiors].map(([lot, home]) => {
    return {
      lot,
      home,
      house: map.houses.get(lot)!,
      distance: Infinity,
      // The same from where the walker will be once another house is done.
      ahead: Infinity,
      // Surveyed once. A house without one stays closed.
      shell: undefined as Shell | undefined,
      // Steps under way for this house.
      work: undefined as Generator<"frame" | undefined, void> | undefined,
      // Its painted windows match the lamps in its rooms, or it has none.
      glows: false,
      // Planning found no rooms for its rear wing.
      wingShut: undefined as boolean | undefined,
      // Solving stops for good when no layout fits the house.
      state: "idle" as "idle" | "solving" | "ready" | "closed",
      plan: undefined as Plan | undefined,
      packed: undefined as Packed | undefined,
      // The sky changed since the last mix, or none happened yet.
      stale: true,
      field: undefined as ReturnType<typeof roomLight> | undefined,
      lining: undefined as T.Material | undefined,
      // The rooms stay in memory while the walker is around the house.
      rooms: undefined as T.Mesh | undefined,
      doors: [] as RoomLeaf[],
      last: [0, 0] as Spot,
      open: undefined as
        { group: T.Group; leaves: Leaf[]; fades: T.Mesh[]; cover: T.Material } | undefined,
    };
  });
  type House = (typeof houses)[number];
  type Ready = House & { plan: Plan; rooms: T.Mesh };
  const cores = navigator.hardwareConcurrency,
    mostWorkers = cores >= 8 ? 3 : cores >= 6 ? 2 : 1;
  // Workers pick a house only when they are free, so a fast walk never queues
  // up rooms that are already behind.
  const workers: { worker: Worker; item?: House; since: number }[] = [];
  // Seconds a recent house took. Someone walking is that much farther along
  // when the next one is done.
  let lag = 2;
  function shellOf(item: House) {
    item.shell ??= item.house.shell();
    if (!item.shell) item.state = "closed";
    return item.shell;
  }
  function solve(item: House) {
    let free = workers.find((w) => !w.item);
    if (!free) {
      if (workers.length >= mostWorkers) return;
      const entry: (typeof workers)[number] = {
        since: 0,
        worker: new Worker(new URL("../interiors/house.worker.ts", import.meta.url), {
          type: "module",
        }),
      };
      entry.worker.onmessage = ({ data }: MessageEvent<HouseResult | undefined>) => {
        const item = entry.item!;
        lag += 0.3 * ((performance.now() - entry.since) / 1000 - lag);
        entry.item = undefined;
        // Someone who already walked away has no use for the rooms.
        const passed = !kept.has(item);
        item.state = !data ? "closed" : passed ? "idle" : "ready";
        if (!data || passed) return;
        const shell = data.layout.wingShut ? mainBlock(item.shell!)! : item.shell!;
        const plan: Plan = { shell, ...data.layout, shut: true };
        if (!item.glows) glow(item, windowLamps(plan));
        item.plan = plan;
        item.packed = data.rooms;
        item.field = roomLight(data.field, plan.shell, light);
        item.stale = true;
      };
      // A house without rooms stays closed. The rest must not wait for it.
      const skip = (event: Event) => {
        console.error(`No rooms for ${entry.item?.lot.id}`, event);
        if (entry.item) entry.item.state = "closed";
        entry.item = undefined;
      };
      entry.worker.onerror = skip;
      entry.worker.onmessageerror = skip;
      workers.push((free = entry));
    }
    const shell = shellOf(item);
    if (!shell) return;
    item.state = "solving";
    free.item = item;
    free.since = performance.now();
    const job: HouseJob = { ...houseJob(shell, map.blocked), wingShut: item.wingShut };
    free.worker.postMessage(job);
  }
  function glow(item: House, lamps: (boolean | undefined)[] | undefined) {
    item.glows = true;
    if (!lamps) return;
    item.house.glow(lamps);
    relight(item.lot);
  }
  // Learn which windows are lit well before anyone is near, nearest house first.
  let planner: Worker | undefined,
    planning: House | undefined,
    settled = false;
  function survey(x: number, z: number) {
    if (planning || settled) return;
    let next: House | undefined,
      least = glowAt;
    for (const item of houses) {
      const away = item.glows ? Infinity : distanceTo(x, z, item.lot.ring);
      if (away < least) {
        least = away;
        next = item;
      }
    }
    // Look again after the next few steps.
    if (!next) {
      settled = true;
      return;
    }
    const shell = shellOf(next);
    if (!shell) {
      next.glows = true;
      return;
    }
    if (!planner) {
      planner = new Worker(new URL("../interiors/lamps.worker.ts", import.meta.url), {
        type: "module",
      });
      const done = (lamps?: (boolean | undefined)[]) => {
        const item = planning;
        planning = undefined;
        if (item && !item.glows) glow(item, lamps);
      };
      planner.onmessage = ({ data }: MessageEvent<LampResult | undefined>) => {
        // No layout fits, so the house needs neither a worker nor a place in line.
        if (!data && planning?.state === "idle") planning.state = "closed";
        if (planning) planning.wingShut = data?.wingShut;
        done(data?.lamps);
      };
      const skip = (event: Event) => {
        console.error(`No lamps for ${planning?.lot.id}`, event);
        done();
      };
      planner.onerror = skip;
      planner.onmessageerror = skip;
    }
    planning = next;
    planner.postMessage(sendShell(shell));
  }
  // A program compiles on its first draw and goes away with its last material. Empty
  // windows that draw once keep both of ours, so no door ever waits for one. Street
  // lamps switch off by day, which takes other programs, so a new sky draws them again.
  const samples = [
    indoors({
      indoorLight: { value: new T.Data3DTexture(new Uint8Array(4), 1, 1, 1) },
      indoorPlace: { value: new T.Matrix4() },
      indoorSize: { value: new T.Vector3(1, 1, 1) },
      indoorWindows: { value: 0 },
    }),
    dissolving(),
  ].map((sample) => {
    const empty = new Batch();
    empty.quad([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], 0);
    const mesh = empty.mesh(sample);
    mesh.castShadow = false;
    mesh.intersectsFrustum = () => true;
    mesh.onAfterRender = () => {
      mesh.visible = false;
    };
    if (houses.length) scene.add(mesh);
    return mesh;
  });
  let mixAt = 0;
  let scans: Awaited<ReturnType<typeof loadRooms>> | undefined,
    fetchAt = 0;
  function dispose(root: T.Object3D) {
    root.removeFromParent();
    root.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
  }
  // The authored bounds of a leaf stop matching once it turns.
  function cullAround(
    leaf: T.Mesh,
    [x, y, z]: [number, number, number],
    width: number,
    height: number,
  ) {
    const reach = new T.Sphere(
      new T.Vector3(x, y + height / 2, z),
      Math.hypot(width + 0.1, height / 2),
    );
    leaf.intersectsFrustum = (frustum) => frustum.intersectsSphere(reach);
  }
  // Doors between rooms share one leaf for each paint and hang from the rooms.
  function hang(plan: Plan, rooms: T.Mesh, lining: T.Material): RoomLeaf[] {
    const { shell } = plan,
      { flats, common } = decoration(shell);
    const shapes = new Map<string, T.BufferGeometry>();
    return roomDoors(plan).map((door) => {
      const { floor, width, hinge, across, into } = door,
        paint = door.common ? common.door : flats[floor].trim;
      const key = `${width}:${paint.color}:${paint.surface}:${door.entry}`;
      let shape = shapes.get(key);
      if (!shape) {
        const batch = new Batch();
        doorLeaf(batch, width, paint, door.entry);
        shapes.set(key, (shape = batch.mesh(lining).geometry));
      }
      const [x, z] = shell.point([hinge[0] + into[0] * pin.out, hinge[1] + into[1] * pin.out]);
      const from = shell.point([0, 0]);
      const [ax, az] = shell.point(across).map((v, i) => v - from[i]),
        [ix, iz] = shell.point(into).map((v, i) => v - from[i]);
      // Houses can be mirrored, so take the side from the map directions.
      const side = ix * az - iz * ax > 0 ? 1 : -1;
      const pivot = new T.Object3D(),
        leaf = new T.Mesh(shape, lining),
        y = shell.datum + floor * shell.storey;
      leaf.position.z = -side * pin.back;
      leaf.receiveShadow = true;
      cullAround(leaf, [x, y, -z], width, doorHead);
      pivot.add(leaf);
      pivot.position.set(x, y, -z);
      rooms.add(pivot);
      const turn = -side * door.swing,
        yaw = Math.atan2(az, ax);
      pivot.rotation.y = yaw + turn * door.rest;
      return { door, pivot, yaw, turn, swing: door.rest, used: false };
    });
  }
  // Open the doors someone is about to use, by where they look and move.
  function attend(item: Ready, x: number, z: number, feet: number, gaze: Spot, dt: number) {
    const { shell } = item.plan,
      spot = shell.local(x, z),
      [ox, oz] = shell.local(0, 0);
    const [gs, gt] = shell.local(...gaze),
      look: Spot = [gs - ox, gt - oz];
    const step: Spot = [spot[0] - item.last[0], spot[1] - item.last[1]],
      moved = Math.hypot(...step);
    item.last = spot;
    const pace = dt > 0 ? moved / dt : 0,
      way: Spot = moved > 1e-5 ? [step[0] / moved, step[1] / moved] : look;
    for (const leaf of item.doors) {
      const { door } = leaf;
      if (!leaf.used) {
        if (Math.abs(feet - shell.datum - door.floor * shell.storey) > 1) continue;
        leaf.used =
          headedThrough(door, spot, look, 1.6) ||
          headedThrough(door, spot, way, Math.max(1.6, pace * 0.9));
        if (!leaf.used) continue;
      }
      if (leaf.swing === 1) continue;
      leaf.swing = Math.min(1, leaf.swing + dt * 2.2);
      const { rest } = door,
        share = T.MathUtils.smoothstep(leaf.swing, rest, 1);
      leaf.pivot.rotation.y = leaf.yaw + leaf.turn * (rest + (1 - rest) * share);
    }
  }
  // Draw the cut shell and its doors, then swap them for the closed house.
  function* build(item: Ready) {
    const { house, plan, lining, rooms } = item,
      { shell } = plan;
    const solid = new Batch(),
      panes = { glass: new Batch(), painted: new Batch() };
    house.draw(solid, false, undefined, panes, plan.sealed);
    yield;
    const group = new T.Group();
    const cover = dissolving();
    const glass = panes.glass.mesh(glazing),
      painted = panes.painted.mesh(cover);
    glass.castShadow = painted.castShadow = false;
    // The paint lies just outside the glass.
    painted.renderOrder = glass.renderOrder + 1;
    group.add(solid.mesh(material), glass, painted);
    const fades = [painted],
      leaves: Leaf[] = [],
      lamps = windowLamps(plan);
    for (const [index, opening] of shell.openings.entries()) {
      const { a, b, low, high, door } = opening;
      if (!door || plan.sealed.includes(index)) continue;
      yield;
      const place = { ...opening, door };
      const [street, room, pane, paint] = Array.from({ length: 4 }, () => new Batch());
      // The street lights the outer half and the rooms light the inner one.
      doorStreet(street, place, shell.datum, shell.accent);
      doorRoom(room, place, shell.datum, shell.accent);
      doorGlass(pane, place, shell.datum);
      doorPaint(paint, place, shell.datum, lamps[index]);
      const hinge: [number, number, number] = [a[0], shell.datum + low, -a[1]],
        width = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // Drawn in place, so every surface matches the closed house, then moved to the hinge.
      const half = (batch: Batch, finish: T.Material) => {
        const mesh = batch.mesh(finish);
        mesh.geometry.translate(-hinge[0], -hinge[1], -hinge[2]);
        cullAround(mesh, hinge, width, high - low);
        return mesh;
      };
      const mesh = half(street, material),
        back = half(room, lining!);
      back.castShadow = false;
      mesh.add(back);
      if (pane.indices.length) {
        const clear = half(pane, glazing),
          cloudy = half(paint, cover);
        clear.castShadow = cloudy.castShadow = false;
        cloudy.renderOrder = painted.renderOrder;
        fades.push(cloudy);
        mesh.add(clear, cloudy);
      }
      mesh.position.set(...hinge);
      group.add(mesh);
      leaves.push({
        mesh,
        x: (a[0] + b[0]) / 2,
        z: (a[1] + b[1]) / 2,
        y: shell.datum + low,
        swing: 0,
      });
    }
    yield;
    group.add(rooms);
    scene.add(group);
    item.open = { group, leaves, fades, cover };
    plan.shut = false;
    veil(item.lot, true);
    changed = true;
  }
  function fetchScans() {
    fetchAt = Infinity;
    loadRooms(renderer).then(
      (textures) => (scans = textures),
      (error) => {
        console.error("Room materials did not load. Houses stay closed for now.", error);
        fetchAt = performance.now() + 15_000;
      },
    );
  }
  function close(item: House) {
    if (!item.open) return;
    item.open.group.remove(item.rooms!);
    for (const leaf of item.doors) {
      leaf.used = false;
      leaf.swing = leaf.door.rest;
      leaf.pivot.rotation.y = leaf.yaw + leaf.turn * leaf.swing;
    }
    dispose(item.open.group);
    item.open.cover.dispose();
    item.open = undefined;
    item.plan!.shut = true;
    veil(item.lot, false);
  }
  function release(item: House) {
    close(item);
    item.home.adopt(undefined);
    item.field?.dispose();
    item.lining?.dispose();
    if (item.rooms) dispose(item.rooms);
    item.doors = [];
    // Unfinished work was never drawn, so it holds nothing on the GPU.
    item.work = undefined;
    item.plan = item.packed = item.field = item.lining = item.rooms = undefined;
    item.state = "idle";
  }
  function* mix(item: House) {
    // The sky can change again before this ends.
    item.stale = false;
    yield* item.field!.mix();
    renderer.initTexture(item.field!.uniforms.indoorLight.value);
  }
  function* furnish(item: House, [earth, earthNR]: NonNullable<typeof scans>) {
    const lining = indoors({
      ...item.field!.uniforms,
      earth: { value: earth },
      earthNR: { value: earthNR },
    });
    const rooms = assemble(item.packed!, lining);
    Object.assign(item, { lining, rooms });
    // Draw nothing of it for one frame, so its buffers reach the GPU before the
    // frame that opens the house.
    const { intersectsFrustum } = rooms;
    rooms.geometry.setDrawRange(0, 0);
    rooms.castShadow = false;
    rooms.intersectsFrustum = () => true;
    scene.add(rooms);
    yield "frame";
    rooms.removeFromParent();
    rooms.geometry.setDrawRange(0, Infinity);
    rooms.castShadow = true;
    rooms.intersectsFrustum = intersectsFrustum;
    item.doors = hang(item.plan!, rooms, lining);
    yield;
    // Walls and floors take hold now. The outer doors stay shut until it opens.
    item.home.adopt(item.plan);
    item.packed = undefined;
  }
  // What a solved house needs next. Its rank counts the nearest open ones.
  function task(item: House, rank: number) {
    if (item.stale) return mix(item);
    if (item.packed) return scans && furnish(item, scans);
    if (!item.open && rank < mostOpen && item.distance < openAt) return build(item as Ready);
  }
  const pace: Spot = [0, 0];
  let lastX = NaN,
    lastZ = NaN;
  let near: House[] = [],
    line: House[] = [],
    kept = new Set<House>(),
    changed = false,
    sortedX = Infinity,
    sortedZ = Infinity;
  return (x: number, z: number, level: number, gaze: Spot, dt: number, relit: boolean) => {
    changed = false;
    // A jump across the map is not a pace.
    const [dx, dz] = [x - lastX, z - lastZ];
    if (dt > 0) {
      const steady = Math.hypot(dx, dz) < 1.5,
        blend = Math.min(1, dt * 3);
      pace[0] = steady ? pace[0] + (dx / dt - pace[0]) * blend : 0;
      pace[1] = steady ? pace[1] + (dz / dt - pace[1]) * blend : 0;
    }
    lastX = x;
    lastZ = z;
    // Dragging the clock changes the sky every frame. Mix a few times a second.
    if (relit) mixAt ||= performance.now() + 120;
    const mix = mixAt > 0 && performance.now() >= mixAt;
    if (mix) mixAt = 0;
    if (Math.hypot(x - sortedX, z - sortedZ) > 1) {
      settled = false;
      sortedX = x;
      sortedZ = z;
      const before = near;
      const lead = Math.min(lag, 40 / Math.max(0.1, Math.hypot(...pace))),
        [u, v] = [x + pace[0] * lead, z + pace[1] * lead];
      let first = Infinity;
      near = houses.filter((item) => {
        item.distance = distanceTo(x, z, item.lot.ring);
        item.ahead = distanceTo(u, v, item.lot.ring);
        first = Math.min(first, item.distance);
        return item.distance < dropAt;
      });
      if (first < fetchFrom && !scans && performance.now() >= fetchAt) fetchScans();
      near.sort((a, b) => a.distance - b.distance);
      const due = (h: House) => Math.min(h.distance, h.ahead);
      line = near.toSorted((a, b) => due(a) - due(b));
      // Keep a few spare houses, or two at the limit would trade places.
      kept = new Set(line.filter((h) => h.state !== "closed").slice(0, mostReady + 3));
      for (const item of [...before, ...near])
        if (item.state === "ready" && !kept.has(item)) {
          changed ||= !!item.open;
          release(item);
        }
    }
    if (mix) {
      for (const item of near) item.stale = true;
      for (const mesh of samples) mesh.visible = true;
    }
    if (workers.length < mostWorkers || workers.some((w) => !w.item)) {
      // Rooms the walker is about to leave behind come last.
      const [next] = line
        .filter((h) => h.state !== "closed")
        .slice(0, mostReady)
        .filter((h) => h.state === "idle" && h.distance < readyAt)
        .sort((a, b) => a.ahead - b.ahead);
      if (next) solve(next);
      else survey(x, z);
    } else survey(x, z);
    const deadline = performance.now() + budget;
    let rank = 0;
    for (const item of near) {
      if (item.state === "closed") continue;
      const place = rank++;
      if (item.state !== "ready") continue;
      while (performance.now() < deadline && (item.work ??= task(item, place))) {
        const { done, value } = item.work.next();
        if (done) item.work = undefined;
        // The rest waits until this frame is drawn.
        else if (value === "frame") break;
      }
      if (!item.open) continue;
      const leaving = item.distance > closeAt || place >= mostOpen + 2;
      const { fades, cover } = item.open;
      const away = distanceTo(x, z, item.lot.ring);
      const goal = leaving ? 1 : T.MathUtils.smoothstep(away, clearAt, coverAt);
      cover.opacity += T.MathUtils.clamp(
        goal - cover.opacity,
        -dt / dissolveSeconds,
        dt / dissolveSeconds,
      );
      for (const mesh of fades) mesh.visible = cover.opacity > 0;
      if (leaving && cover.opacity === 1) {
        close(item);
        changed = true;
        continue;
      }
      const feet = level + grade(x, z);
      attend(item as Ready, x, z, feet, gaze, dt);
      for (const leaf of item.open.leaves) {
        const near = Math.hypot(x - leaf.x, z - leaf.z) < 2.1 && Math.abs(feet - leaf.y) < 1.2;
        const target = near ? 1 : 0;
        if (leaf.swing === target) continue;
        leaf.swing = T.MathUtils.clamp(
          leaf.swing + Math.sign(target - leaf.swing) * dt * 2.6,
          0,
          1,
        );
        // Doors open into the building, clear of the porch.
        leaf.mesh.rotation.y = T.MathUtils.smoothstep(leaf.swing, 0, 1) * 1.62;
        changed = true;
      }
    }
    return changed;
  };
}
