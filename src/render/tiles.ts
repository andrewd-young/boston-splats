import { lotRoof } from "../buildings/roof.ts";
import { outcrop } from "../terrain/outcrop.ts";
import { tactile } from "../streets/tactile.ts";
import { assembly, pushButton, permit } from "../streets/amenities.ts";
import { spray } from "../terrain/spray.ts";
import { utilityPole } from "../streets/service.ts";
import { Instances, updateModel, shadowLayer } from "./model.ts";
import { meter, rack, signpost, hydrant, bench, ironBench, bin } from "../streets/hardware.ts";
import { transition, viewer, detailRange } from "./lod.ts";
import { plantBed } from "../vegetation/planting.ts";
import { distantFoliage, shadeFoliage } from "../vegetation/leaves.ts";
import { furniture } from "../streets/furniture.ts";
import { parkedCar } from "../streets/parking.ts";
import { planting, treeFoliage, distantTree, type Planting } from "../vegetation/trees.ts";
import type { lampKit } from "../streets/lamps.ts";
import type { Daylight } from "./daylight.ts";
import * as T from "three";
import type { District } from "../generation/district.ts";
import { understory, garden, plantSite } from "../vegetation/garden.ts";
import { Batch, finish, frame } from "./geometry.ts";
import { xyz, tileKey, tileSize, type Wall, type Lot, type Site } from "../generation/geography.ts";
import { frontage } from "../buildings/frontage.ts";
const hardware = new Map([
  ["post", signpost],
  ["hydrant", hydrant],
  ["rack", rack],
  ["meter", meter],
  ["pole", utilityPole],
  ["bench", bench],
  ["bin", bin],
]);
type Tile = {
  x: number;
  z: number;
  walls: Wall[];
  roofs: Lot[];
  landmarks: District["landmarks"];
  sites: Site[];
  loaded?: boolean;
  base?: T.Mesh;
  // Where each closed house lies in the index of the base.
  houses?: Map<Lot, { start: number; count: number; vertex: number; kept?: ArrayLike<number> }>;
  landmarkGlass?: T.Mesh;
  far?: T.Mesh;
  near?: T.Mesh;
  panes?: T.Mesh;
  reach: number;
  viewDistance: number;
  foliage?: T.Mesh;
  trees?: Planting;
  posts?: T.Group;
  sprays?: ReturnType<typeof spray>[];
};
import type { ground } from "../terrain/ground.ts";
export function tiles(
  { details, fringe }: ReturnType<typeof ground>,
  map: District,
  start: { x: number; z: number },
  scene: T.Scene,
  material: T.Material,
  foliage: T.Material,
  bark: T.Material,
  glazing: T.Material,
  carGlass: T.Material,
  light: Daylight,
  lamps: Awaited<ReturnType<typeof lampKit>>,
  seconds: T.IUniform,
) {
  const grid = new Map<string, Tile>();
  function tile(x: number, z: number) {
    const key = tileKey(x, z);
    if (!grid.has(key))
      grid.set(key, {
        x: (Math.floor(x / tileSize) + 0.5) * tileSize,
        z: (Math.floor(z / tileSize) + 0.5) * tileSize,
        reach: tileSize * Math.SQRT1_2 + 10,
        walls: [],
        roofs: [],
        landmarks: [],
        viewDistance: 0,
        sites: [],
      });
    return grid.get(key)!;
  }
  for (const place of map.landmarks) {
    const t = tile(...place.anchor);
    t.landmarks.push(place);
    t.viewDistance = Math.max(t.viewDistance, place.viewDistance ?? 0);
  }
  for (const w of map.facades) {
    const t = tile((w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2);
    t.walls.push(w);
    for (const [x, z] of [w.a, w.b]) t.reach = Math.max(t.reach, Math.hypot(x - t.x, z - t.z) + 3);
  }
  const homes = new Map<Lot, Tile>(),
    veiled = new Set<Lot>(),
    // Houses whose lamps changed while their tile was away or being built.
    late = new Set<Lot>();
  // Collapse the triangles of one closed house while its open shell stands there.
  function cover({ base, houses }: Tile, lot: Lot) {
    const range = houses?.get(lot),
      index = base?.geometry.index;
    if (!range || !index) return;
    const { start, count } = range,
      array = index.array as Uint32Array;
    if (veiled.has(lot)) {
      range.kept ??= array.slice(start, start + count);
      array.fill(0, start, start + count);
    } else if (range.kept) {
      array.set(range.kept, start);
      range.kept = undefined;
    }
    index.addUpdateRange(start, count);
    index.needsUpdate = true;
  }
  function veil(lot: Lot, hidden: boolean) {
    if (hidden) veiled.add(lot);
    else veiled.delete(lot);
    cover(homes.get(lot)!, lot);
  }
  // Repaint the windows of a closed house after its lamps are known. Its shape and
  // the order of its vertices stay the same.
  function relight(lot: Lot) {
    const { base, houses } = homes.get(lot)!,
      range = houses?.get(lot);
    if (!base || !range) {
      late.add(lot);
      return;
    }
    const batch = new Batch(),
      course = base.geometry.attributes.course as T.BufferAttribute;
    map.houses.get(lot)!.draw(batch, false);
    const count = batch.positions.length / 3;
    for (let i = 0; i < count; i++)
      course.setXY(range.vertex + i, batch.courses[i * 3], batch.courses[i * 3 + 1]);
    course.addUpdateRange(range.vertex * 2, count * 2);
    course.needsUpdate = true;
  }
  for (const lot of map.roofs) {
    if (map.replaced(lot)) continue;
    const center = lot.ring.reduce(([x, z], [a, b]) => [x + a, z + b], [0, 0]);
    const t = tile(center[0] / lot.ring.length, center[1] / lot.ring.length);
    t.roofs.push(lot);
    if (map.houses.has(lot)) homes.set(lot, t);
  }
  for (const site of map.sites) tile(site.x, site.z).sites.push(site);
  for (const site of fringe) tile(site.x, site.z).sites.push(site);
  const active = new Set<Planting>();
  // Share all surface uniforms with the ground, including late texture loads.
  function layer(far: boolean, range = detailRange) {
    const m = material.clone();
    m.onBeforeCompile = material.onBeforeCompile;
    return transition(m, far, range);
  }
  transition(glazing);
  transition(carGlass);
  transition(foliage);
  transition(bark);
  const leaves = treeFoliage(light);
  const near = layer(false),
    far = layer(true),
    groundRange = new T.Vector2(55, 76),
    groundDetail = layer(false, groundRange);
  // Rows of seats are too dense to draw in full across the usual range.
  const seatRange = new T.Vector2(26, 40),
    seats = layer(false, seatRange),
    seatRows = layer(true, seatRange);
  const parts = map.landmarks
    .flatMap((l) => l.parts ?? [])
    .map((part) => ({
      part,
      far: undefined as T.Mesh | undefined,
      near: undefined as T.Group | undefined,
    }));
  function attach(b: Batch, m: T.Material) {
    if (!b.indices.length) return;
    const mesh = b.mesh(m);
    scene.add(mesh);
    return mesh;
  }
  function remove(mesh?: T.Mesh) {
    mesh?.removeFromParent();
    mesh?.geometry.dispose();
  }
  function drop(group: T.Group) {
    group.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    group.removeFromParent();
  }
  // Fully opaque batches can use early depth rejection. Leave 7 m for
  // movement before the next streaming update, including diagonal motion.
  function selectLayer(mesh: T.Mesh, x: number, z: number, layer: T.Material, range: T.Vector2) {
    const { min, max } = mesh.geometry.boundingBox!;
    const dx = Math.max(min.x - x, x - max.x, 0),
      dz = Math.max(min.z + z, -z - max.z, 0);
    const nearest = Math.hypot(dx, dz);
    const farthest = Math.hypot(Math.max(x - min.x, max.x - x), Math.max(-z - min.z, max.z + z));
    if (layer === far || layer === seatRows) {
      mesh.visible = farthest > range.x - 7;
      mesh.material = nearest >= range.y + 7 ? material : layer;
    } else {
      // Keep shadow casters available at low sun angles beyond the colour fade.
      mesh.layers.set(nearest < range.y + 7 ? 0 : shadowLayer);
      mesh.material = farthest <= range.x - 7 ? material : layer;
    }
  }
  let lastX = start.x,
    lastZ = start.z,
    changed = false;
  const local = new Map<string, T.Mesh | undefined>();
  function* populate(x: number, z: number) {
    for (const [key, cell] of details) {
      const existing = local.get(key),
        d = Math.hypot(x - cell.x, z - cell.z);
      if (d < 144 && !local.has(key)) {
        const b = new Batch();
        for (const draw of cell.draw) draw(b);
        local.set(key, attach(b, groundDetail));
        yield;
      } else if (d > 170) {
        remove(existing);
        local.delete(key);
      }
    }
    for (const mesh of local.values()) if (mesh) selectLayer(mesh, x, z, groundDetail, groundRange);
    for (const p of parts) {
      const nearest = Math.hypot(p.part.anchor[0] - x, p.part.anchor[1] - z) - p.part.reach;
      if (nearest < 490 && !p.far) {
        const b = new Batch();
        p.part.far(b);
        p.far = attach(b, seatRows);
        if (p.far) p.far.castShadow = false;
        yield;
      } else if (nearest > 540) {
        remove(p.far);
        p.far = undefined;
      }
      if (nearest < seatRange.y + 9 && !p.near) {
        const models = new Instances();
        p.part.near(models);
        p.near = new T.Group();
        models.attach(p.near, seats);
        scene.add(p.near);
        yield;
      } else if (nearest > seatRange.y + 21 && p.near) {
        drop(p.near);
        p.near = undefined;
      }
      if (p.far) selectLayer(p.far, x, z, seatRows, seatRange);
      if (p.near)
        for (const mesh of p.near.children)
          if (mesh instanceof T.InstancedMesh) {
            mesh.visible = nearest < seatRange.y + 7;
            updateModel(mesh, nearest);
          }
    }
    for (const t of grid.values()) {
      const d = Math.hypot(t.x - x, t.z - z);
      // The two layers coexist through the whole fade. Include tile extent,
      // long wall returns and a margin for motion between streaming updates.
      const closest = d - t.reach;
      const wasLoaded = t.loaded,
        hadPosts = !!t.posts;
      if (closest < detailRange.y + 9 && !t.posts) {
        const b = new Batch();
        const panes = new Batch();
        const models = new Instances();
        understory(models, b, map.terrain, t.x, t.z);
        for (const lot of t.roofs) {
          const house = map.houses.get(lot);
          if (!house) continue;
          house.draw(b, true, models);
          yield;
        }
        for (const w of t.walls) {
          frontage(b, w, w.style ?? map.profile.frontage, models, panes);
          yield;
        }
        for (const site of t.sites) {
          if (plantSite(models, map.terrain, site)) continue;
          if (site.parkingYaw !== undefined)
            models.place(permit, xyz(site.x, 0, site.z), site.parkingYaw);
          if (site.kind === "warning") {
            const { x, z, angle = 0 } = site;
            const { at } = frame(b, [x, z], [x + Math.cos(angle), z + Math.sin(angle)]);
            tactile(
              b,
              (u, y, d) => {
                const p = at(u, y, d);
                p[1] += map.ramp(p[0], -p[2]);
                return p;
              },
              -0.9,
              0.9,
              0,
              0.006,
              0xb4482c,
            );
            continue;
          }
          if (
            site.kind === "junction" ||
            site.kind === "signal" ||
            site.kind === "pedestrianSignal"
          )
            models.place(
              pushButton,
              xyz(site.x, 0, site.z),
              site.kind === "pedestrianSignal"
                ? Math.PI - (site.angle ?? 0)
                : site.kind === "signal"
                  ? -(site.angle ?? 0)
                  : Math.PI / 2 - (site.angle ?? 0),
            );
          const design =
            site.kind === "bench" && site.variant === 1 ? ironBench : hardware.get(site.kind);
          if (site.kind === "outcrop") continue;
          if (site.footprint) assembly(models, panes, site);
          else if (design)
            models.place(
              design,
              xyz(site.x, 0, site.z),
              site.kind === "pole"
                ? (site.angle ?? 0)
                : ((site.kind === "bench" ? 1 : -1) * Math.PI) / 2 - (site.angle ?? 0),
            );
          else if (site.kind === "border") {
            const { x, z, angle = 0, radius } = site;
            const f = frame(b, [x, z], [x + Math.cos(angle), z + Math.sin(angle)]);
            const half = (site.borderDepth ?? 2) / 2;
            f.box(-radius, radius, -0.06, 0.05, -half, half, 0x563520, finish.soil);
            for (const d of [-half, half])
              f.box(-radius, radius, 0, 0.085, d - 0.04, d + 0.04, 0x91867a, finish.granite);
            garden(
              models,
              f.at,
              "border:" + x + "," + z,
              -radius,
              radius,
              -half,
              half,
              0.05,
              0,
              true,
              map.borderAt(x, z),
            );
          } else if (site.kind === "car") parkedCar(models, site, map.roadLevel);
          else if (site.kind === "planter") plantBed(b, site, map, models);
          else if (site.kind !== "boat") furniture(b, site, undefined, models);
        }
        const trees = t.sites.filter((s) => s.kind === "tree");
        // A map jump can abandon this scan at any yield. Publish the
        // complete tile only after all its staging work has finished.
        const grove = trees.length
          ? yield* planting(trees, bark, leaves, b, map, models)
          : undefined;
        if (b.indices.length) yield;
        t.near = attach(b, near);
        t.panes = attach(panes, glazing);
        if (t.panes) t.panes.castShadow = false;
        t.posts = lamps(t.sites);
        scene.add(t.posts);
        if (grove) {
          t.trees = grove;
          scene.add(grove.group);
          active.add(grove);
        }
        models.attach(t.posts, near, foliage, carGlass);
      } else if (closest > detailRange.y + 21 && t.posts) {
        drop(t.posts);
        t.posts = undefined;
        remove(t.panes);
        t.panes = undefined;
        remove(t.near);
        t.near = undefined;
        if (t.trees) {
          active.delete(t.trees);
          t.trees.dispose();
          t.trees = undefined;
        }
      }
      // Skip instanced geometry outside the entire dither band, including
      // the motion allowance between updates. Avoid drawing invisible cars.
      if (t.posts)
        for (const mesh of t.posts.children)
          if (mesh instanceof T.InstancedMesh) {
            if (!mesh.boundingSphere) mesh.computeBoundingSphere();
            const { center, radius } = mesh.boundingSphere!;
            const distance = Math.hypot(center.x - x, center.z + z) - radius;
            mesh.visible = distance < detailRange.y + 7;
            if (mesh.material === near || mesh.material === material)
              mesh.material = distance + 2 * radius < detailRange.x - 7 ? material : near;
            updateModel(mesh, distance);
          }
      const resident =
        d < t.viewDistance ||
        d < (map.profile.distantScenery?.(t.x, t.z) ? 960 : t.loaded ? 540 : 490);
      if (!resident) {
        if (!t.loaded) continue;
        t.loaded = false;
        for (const points of t.sprays ?? []) {
          points.removeFromParent();
          points.geometry.dispose();
          points.material.dispose();
        }
        t.sprays = undefined;
        remove(t.base);
        remove(t.landmarkGlass);
        t.landmarkGlass = undefined;
        remove(t.far);
        remove(t.foliage);
        t.base = t.far = t.foliage = t.houses = undefined;
        continue;
      }
      if (!t.loaded) {
        // A map jump can abandon this at any yield, so the tile appears at the end.
        const ranges: NonNullable<Tile["houses"]> = new Map(),
          sprays: NonNullable<Tile["sprays"]> = [];
        const fixed = new Batch(),
          b = new Batch(),
          cards = distantFoliage();
        const panes = t.landmarks.length ? new Batch() : undefined;
        for (const place of t.landmarks) {
          place.asset(fixed, {
            panes,
            onRoad: map.onRoad,
            anchor: place.anchor,
            lots: place.lots,
            water: map.water,
          });
          if (place.cascade) {
            sprays.push(spray(place.cascade, seconds, light.uniforms.night));
          }
          yield;
        }
        for (const lot of t.roofs) {
          const house = map.houses.get(lot);
          if (house) {
            const start = fixed.indices.length,
              vertex = fixed.positions.length / 3;
            late.delete(lot);
            house.draw(fixed, false);
            ranges.set(lot, {
              start,
              count: fixed.indices.length - start,
              vertex,
            });
            yield;
          } else lotRoof(fixed, lot);
        }
        for (const w of t.walls) {
          frontage(b, w, w.style ?? map.profile.frontage);
          yield;
        }
        for (const site of t.sites) {
          if (site.kind === "tree")
            distantTree(b, site, cards, map.terrain.elevation(site.x, site.z));
          else if (site.kind === "outcrop") outcrop(fixed, site);
          else if (site.kind === "boat") furniture(fixed, site, map.profile.waterfront?.level);
        }
        yield;
        t.loaded = true;
        t.sprays = sprays;
        for (const points of sprays) scene.add(points);
        t.base = attach(fixed, material);
        t.houses = ranges;
        for (const lot of ranges.keys()) {
          if (veiled.has(lot)) cover(t, lot);
          if (late.delete(lot)) relight(lot);
        }
        if (panes?.indices.length) {
          t.landmarkGlass = attach(panes, glazing);
          if (t.landmarkGlass) t.landmarkGlass.castShadow = false;
        }
        t.far = attach(b, far);
        if (t.far) {
          t.far.castShadow = false;
          t.far.renderOrder = 2;
        }
        t.foliage = cards.mesh();
        if (t.foliage) scene.add(t.foliage);
      }
      const show = d + t.reach > detailRange.x - 9;
      if (t.near) selectLayer(t.near, x, z, near, detailRange);
      if (t.far) selectLayer(t.far, x, z, far, detailRange);
      if (t.foliage) t.foliage.visible = show;
      if (!wasLoaded || hadPosts !== !!t.posts) yield;
    }
    lastX = x;
    lastZ = z;
  }

  let captureX = Infinity,
    captureZ = Infinity;
  // Keep unfinished walls off the scene. Start halfway through the 7 m
  // culling allowance and finish synchronously before it can expire.
  let pending: ReturnType<typeof populate> | undefined;
  let scanX = start.x,
    scanZ = start.z;
  function advance(deadline: number) {
    while (pending) {
      if (pending.next().done) pending = undefined;
      else if (performance.now() >= deadline) return;
    }
  }
  function prepare(x: number, z: number) {
    pending = populate(x, z);
    advance(Infinity);
    changed = true;
  }
  const updates = { streamed: false, refresh: false, jumped: false };
  prepare(start.x, start.z);
  return {
    veil,
    relight,
    prepare,
    update(camera: T.PerspectiveCamera) {
      const eye = camera.position;
      camera.updateMatrixWorld();
      shadeFoliage(light.uniforms.day.value);
      viewer.copy(eye);
      const x = eye.x,
        z = -eye.z;
      updates.jumped = changed;
      updates.refresh = changed || Math.hypot(x - captureX, z - captureZ) >= 30;
      const distance = Math.hypot(x - lastX, z - lastZ);
      if (!pending && distance >= 3 && (!updates.refresh || distance >= 5)) {
        scanX = x;
        scanZ = z;
        pending = populate(x, z);
      }
      updates.streamed = false;
      if (pending) {
        // A sprint can advance 1.12 m in one frame. Finish the scan
        // before another step would exhaust the remaining allowance.
        // Bound travel from both scan centres, even if the walker turns back.
        const travel = Math.max(distance, Math.hypot(x - scanX, z - scanZ));
        // Work harder as that step comes closer, or it would all fall in one frame.
        const share = 2 + 6 * T.MathUtils.smoothstep(travel, 3, 5.8);
        advance(travel >= 5.8 ? Infinity : performance.now() + share);
        updates.streamed = !pending;
      }
      for (const tree of active) tree.animate(eye);
      if (updates.refresh) {
        captureX = x;
        captureZ = z;
        changed = false;
      }
      return updates;
    },
  };
}
