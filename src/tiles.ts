import { parkedCar } from "./parking.ts";
import { planting } from "./trees.ts";
import type { lampKit } from "./lamps.ts";
import * as T from "three";
import type { District } from "./district.ts";
import { Batch } from "./geometry.ts";
import { tileKey, tileSize, type Wall, type Lot, type Site } from "./geography.ts";
import { frontage } from "./frontage.ts";
type Tile = {
  x: number;
  z: number;
  walls: Wall[];
  roofs: Lot[];
  sites: Site[];
  mesh?: T.Mesh;
  near?: boolean;
  trees?: ReturnType<typeof planting>;
  posts?: T.Group;
};
export function tiles(
  map: District,
  start: { x: number; z: number },
  scene: T.Scene,
  material: T.Material,
  sun: T.Vector3,
  lamps: Awaited<ReturnType<typeof lampKit>>,
) {
  const grid = new Map<string, Tile>();
  function tile(x: number, z: number) {
    const key = tileKey(x, z);
    if (!grid.has(key))
      grid.set(key, {
        x: (Math.floor(x / tileSize) + 0.5) * tileSize,
        z: (Math.floor(z / tileSize) + 0.5) * tileSize,
        walls: [],
        roofs: [],
        sites: [],
      });
    return grid.get(key)!;
  }
  for (const w of map.walls) tile((w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2).walls.push(w);
  for (const lot of map.roofs) {
    const center = lot.ring.reduce(([x, z], [a, b]) => [x + a, z + b], [0, 0]);
    tile(center[0] / lot.ring.length, center[1] / lot.ring.length).roofs.push(lot);
  }
  for (const site of map.sites) tile(site.x, site.z).sites.push(site);
  const active = new Set<ReturnType<typeof planting>>();
  let last = tileKey(start.x, start.z),
    changed = false;
  function populate(x: number, z: number) {
    changed = true;
    for (const t of grid.values()) {
      const d = Math.hypot(t.x - x, t.z - z);
      const near = d < (t.near ? 122 : 92);
      const resident = d < (t.mesh ? 540 : 490);
      if (d < 108 && !t.posts) {
        t.posts = lamps(t.sites);
        scene.add(t.posts);
        const trees = t.sites.filter((s) => s.kind === "tree");
        if (trees.length) {
          t.trees = planting(trees, material, sun);
          scene.add(t.trees.group);
          active.add(t.trees);
        }
      } else if (d > 142 && t.posts) {
        t.posts.traverse((o) => {
          if (o instanceof T.InstancedMesh) o.dispose();
        });
        t.posts.removeFromParent();
        t.posts = undefined;
        if (t.trees) {
          active.delete(t.trees);
          t.trees.dispose();
          t.trees = undefined;
        }
      }
      if (t.mesh && (!resident || near !== t.near)) {
        scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        t.mesh = undefined;
      }
      if (
        !t.mesh &&
        resident &&
        (t.walls.length || t.roofs.length || t.sites.some((s) => s.kind === "car"))
      ) {
        const batch = new Batch();
        for (const { ring, top } of t.roofs) batch.cap([ring], top, 0x665e56);
        for (const w of t.walls) frontage(batch, w, near);
        for (const site of t.sites) if (site.kind === "car") parkedCar(batch, site);
        t.mesh = batch.mesh(material);
        t.near = near;
        scene.add(t.mesh);
      }
    }
  }

  function prepare(x: number, z: number) {
    last = tileKey(x, z);
    populate(x, z);
  }
  populate(start.x, start.z);
  return {
    prepare,
    update(x: number, z: number, time: number) {
      for (const tree of active) tree.animate(time);
      const key = tileKey(x, z);
      if (last !== key) {
        last = key;
        setTimeout(() => {
          if (last === key) populate(x, z);
        }, 0);
      }
      const refresh = changed;
      changed = false;
      return refresh;
    },
  };
}
