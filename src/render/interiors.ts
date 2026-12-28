import * as T from "three";
import { Batch, finish, frame } from "./geometry.ts";
import type { District } from "../generation/district.ts";
import { grade } from "../generation/geography.ts";
import { drawInterior } from "../interiors/draw.ts";
import { lightJob, type LightField, type LightJob } from "../interiors/light.ts";
import { roomLight } from "./roomLight.ts";
import { decoration, roomFinish } from "../interiors/finishes.ts";
import {
  doorFace,
  doorLeaf,
  headedThrough,
  pin,
  roomDoors,
  type Door,
} from "../interiors/doors.ts";
import type { Face } from "../interiors/molding.ts";
import { doorHead, type Plan, type Spot } from "../interiors/plan.ts";
import { loadRooms } from "./textures.ts";
import type { Daylight } from "./daylight.ts";
import type { streetscape } from "./material.ts";

// Rooms open well before the door is in reach. The gap between the distances
// stops a house at the edge from switching back and forth.
const openAt = 34,
  closeAt = 42,
  // Scans load and rooms take shape over this approach, clear of the door.
  readyAt = 150,
  // Closed shells appear with the detailed tiles around them. See tiles.ts.
  resident = 540;

// Each open house owns a closed shell for the street view and a cut shell with
// rooms up close. Only nearby houses keep their rooms in memory.
export function interiors(
  map: Pick<District, "interiors" | "houses" | "blocked">,
  scene: T.Scene,
  light: Daylight,
  { material, glazing, indoors }: ReturnType<typeof streetscape>,
  renderer: T.WebGLRenderer,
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
  type Leaf = { mesh: T.Mesh; x: number; z: number; y: number; yaw: number; swing: number };
  const houses = [...map.interiors].map(([lot, plan]) => {
    const { shell } = plan;
    const [x, z] = shell.point([shell.width / 2, shell.depth / 2]);
    plan.shut = true;
    return {
      house: map.houses.get(lot)!,
      plan,
      x,
      z,
      closed: undefined as T.Mesh | undefined,
      solving: false,
      // The sky changed since the last mix, or none happened yet.
      stale: true,
      field: undefined as ReturnType<typeof roomLight> | undefined,
      lining: undefined as T.Material | undefined,
      // The rooms stay in memory while the walker is around the house.
      rooms: undefined as T.Mesh | undefined,
      doors: [] as RoomLeaf[],
      last: [0, 0] as Spot,
      open: undefined as { group: T.Group; leaves: Leaf[] } | undefined,
    };
  });
  type House = (typeof houses)[number];
  // One worker solves houses in turn, well before the walker reaches them.
  const queue: House[] = [];
  let worker: Worker | undefined;
  function solve(item: House) {
    item.solving = true;
    queue.push(item);
    if (!worker) {
      worker = new Worker(new URL("../interiors/light.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }: MessageEvent<LightField>) => {
        const item = queue.shift()!;
        item.field = roomLight(data, item.plan.shell, light);
        send();
      };
      // A house without light stays closed. The rest must not wait for it.
      const skip = (event: Event) => {
        const item = queue.shift();
        console.error(`No indoor light for ${item?.plan.shell.id}`, event);
        send();
      };
      worker.onerror = skip;
      worker.onmessageerror = skip;
    }
    if (queue.length === 1) send();
  }
  function send() {
    if (queue.length) worker!.postMessage(lightJob(queue[0].plan, map.blocked) satisfies LightJob);
  }
  // Compile the indoor shader with the rest of the street, not at the door.
  if (houses.length) {
    const sample = new Batch();
    sample.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], 0);
    const mesh = sample.mesh(indoors({}));
    mesh.visible = false;
    scene.add(mesh);
  }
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
      { flats } = decoration(shell.id, shell.floors);
    const shapes = new Map<string, T.BufferGeometry>();
    return roomDoors(plan).map((door) => {
      const { floor, width, hinge, across, into } = door,
        paint = flats[floor].trim;
      const key = `${width}:${paint.color}:${paint.surface}`;
      let shape = shapes.get(key);
      if (!shape) {
        const batch = new Batch();
        doorLeaf(batch, width, paint);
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
  function attend(item: House, x: number, z: number, feet: number, gaze: Spot, dt: number) {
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
  function build({ house, plan, lining, rooms }: House) {
    const { shell } = plan;
    const solid = new Batch(),
      panes = new Batch();
    house.draw(solid, false, undefined, panes);
    const group = new T.Group();
    const glass = panes.mesh(glazing);
    glass.castShadow = false;
    group.add(solid.mesh(material), rooms!, glass);
    const leaves = shell.openings
      .filter((o) => o.door)
      .map(({ a, b, low, high }): Leaf => {
        const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // The street lights the outer half and the rooms light the inner one.
        const [outside, inside] = [new Batch(), new Batch()];
        const [street, room] = [outside, inside].map((b) => frame(b, [0, 0], [1, 0], false, 0));
        const color = shell.accent;
        street.box(0, width, 0, high - low, -0.022, 0, color, finish.paintedWood);
        room.box(0, width, 0, high - low, -0.045, -0.022, color, roomFinish.trim);
        for (const [y, Y] of [
          [0.2, 0.85],
          [1.02, 1.95],
        ])
          for (const u of [0.1, width / 2 + 0.04])
            street.box(u, u + width / 2 - 0.14, y, Y, 0, 0.012, color, finish.wood);
        street.box(width - 0.1, width - 0.05, 0.94, 1, 0, 0.06, 0xc19d65, finish.metal);
        // Five flat panels inside, the usual door of these houses.
        const face: Face = (u, v, d) => room.at(u, v, -0.045 - d);
        doorFace(inside, face, width, high - low, { color, surface: roomFinish.trim });
        const mesh = outside.mesh(material);
        const back = inside.mesh(lining!);
        back.castShadow = false;
        mesh.add(back);
        for (const half of [mesh, back])
          cullAround(half, [a[0], shell.datum + low, -a[1]], width, high - low);
        const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
        mesh.position.set(a[0], shell.datum + low, -a[1]);
        mesh.rotation.y = yaw;
        group.add(mesh);
        return {
          mesh,
          x: (a[0] + b[0]) / 2,
          z: (a[1] + b[1]) / 2,
          y: shell.datum + low,
          yaw,
          swing: 0,
        };
      });
    scene.add(group);
    return { group, leaves };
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
  return (x: number, z: number, level: number, gaze: Spot, dt: number, relit: boolean) => {
    let changed = false,
      mixed = false;
    // Dragging the clock changes the sky every frame. Mix a few times a second.
    if (relit) mixAt ||= performance.now() + 120;
    const mix = mixAt > 0 && performance.now() >= mixAt;
    if (mix) mixAt = 0;
    for (const item of houses) {
      const distance = Math.hypot(x - item.x, z - item.z);
      item.stale ||= mix;
      // Mix only what someone can see. A house mixes just before it opens.
      if (item.stale && item.field && distance < closeAt && !mixed) {
        item.field.mix();
        item.stale = false;
        mixed = true;
        continue;
      }
      if (distance < resident && !item.solving) solve(item);
      if (distance < readyAt && !scans && performance.now() >= fetchAt) fetchScans();
      if (distance < resident && !item.closed) {
        const batch = new Batch();
        item.house.draw(batch, false);
        item.closed = batch.mesh(material);
        scene.add(item.closed);
        changed = true;
      } else if (distance > resident + 40 && item.closed) {
        dispose(item.closed);
        item.closed = undefined;
      }
      if (distance > resident + 40 && item.field) {
        item.field.dispose();
        item.lining?.dispose();
        if (item.rooms) dispose(item.rooms);
        item.doors = [];
        item.field = item.lining = item.rooms = undefined;
        item.solving = false;
        item.stale = true;
      }
      if (distance < readyAt && item.field && scans && !item.rooms) {
        item.lining = indoors({
          ...item.field.uniforms,
          earth: { value: scans[0] },
          earthNR: { value: scans[1] },
        });
        const batch = new Batch();
        drawInterior(batch, item.plan);
        item.rooms = batch.mesh(item.lining);
        item.doors = hang(item.plan, item.rooms, item.lining);
        continue;
      }
      if (distance < openAt && item.rooms && !item.stale && !item.open) {
        item.open = build(item);
        item.plan.shut = false;
        item.closed!.visible = false;
        changed = true;
      } else if (distance > closeAt && item.open) {
        item.open.group.remove(item.rooms!);
        for (const leaf of item.doors) {
          leaf.used = false;
          leaf.swing = leaf.door.rest;
          leaf.pivot.rotation.y = leaf.yaw + leaf.turn * leaf.swing;
        }
        dispose(item.open.group);
        item.open = undefined;
        item.plan.shut = true;
        if (item.closed) item.closed.visible = true;
        changed = true;
      }
      if (!item.open) continue;
      const feet = level + grade(x, z);
      attend(item, x, z, feet, gaze, dt);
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
        leaf.mesh.rotation.y = leaf.yaw + T.MathUtils.smoothstep(leaf.swing, 0, 1) * 1.62;
        changed = true;
      }
    }
    return changed;
  };
}
