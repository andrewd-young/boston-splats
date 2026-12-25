import * as T from "three";
import { Batch, finish, frame } from "./geometry.ts";
import type { District } from "../generation/district.ts";
import { grade } from "../generation/geography.ts";
import { drawInterior } from "../interiors/draw.ts";
import { lightJob, type LightField, type LightJob } from "../interiors/light.ts";
import { roomLight } from "./roomLight.ts";
import { brass, roomFinish } from "../interiors/finishes.ts";
import { border, knob, lathe, panelMold, round, type Face } from "../interiors/molding.ts";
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
        const rail = 0.11,
          panel = (high - low - rail * 6.6) / 5;
        for (let i = 0; i < 5; i++) {
          const y = rail * 1.6 + i * (panel + rail);
          border(inside, face, panelMold, [rail, width - rail, y, y + panel], {
            color,
            surface: roomFinish.trim,
          });
        }
        lathe(inside, round, knob, (a, b, d) => face(width - 0.06 + a, 0.97 + b, d), brass);
        const mesh = outside.mesh(material);
        const back = inside.mesh(lining!);
        back.castShadow = false;
        mesh.add(back);
        // Their authored bounds stop matching once they turn.
        const reach = new T.Sphere(
          new T.Vector3(a[0], shell.datum + (low + high) / 2, -a[1]),
          Math.hypot(width + 0.1, (high - low) / 2),
        );
        for (const half of [mesh, back])
          half.intersectsFrustum = (frustum) => frustum.intersectsSphere(reach);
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
  return (x: number, z: number, level: number, dt: number, relit: boolean) => {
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
        item.rooms?.geometry.dispose();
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
        continue;
      }
      if (distance < openAt && item.rooms && !item.stale && !item.open) {
        item.open = build(item);
        item.plan.shut = false;
        item.closed!.visible = false;
        changed = true;
      } else if (distance > closeAt && item.open) {
        item.open.group.remove(item.rooms!);
        dispose(item.open.group);
        item.open = undefined;
        item.plan.shut = true;
        if (item.closed) item.closed.visible = true;
        changed = true;
      }
      if (!item.open) continue;
      const feet = level + grade(x, z);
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
