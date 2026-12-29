import { openGrown, trunkRadius } from "../generation/trees.ts";
import type { Instances } from "../render/model.ts";
import { canopy, crownFill, foliageBounds, type distantFoliage } from "./leaves.ts";
import { forks, shootSlot, shootsPerFork } from "./shoots.ts";
import { plantBed } from "./planting.ts";
import { pruning } from "./pruning.ts";
import type { District } from "../generation/district.ts";
import type { Daylight } from "../render/daylight.ts";
import * as T from "three";
import { limbs, skeleton } from "./skeleton.ts";
import { grade, random, type Site } from "../generation/geography.ts";
import { limb, trunkMesh } from "./wood.ts";
import { Batch, frame } from "../render/geometry.ts";

const plain = [1, 1, 1] as const;
const sprays = 4;
function taperAt(i: number) {
  return 1 - 0.54 * (i / (limbs - 1)) ** 5;
}
export interface Planting {
  group: T.Group;
  animate(eye: T.Vector3): void;
  dispose(): void;
}

// Every tile draws its crowns with the same materials.
export function treeFoliage(light: Daylight) {
  const crowns = light.crowns.texture;
  return {
    blade: canopy(crowns),
    fill: crownFill(limbs * (forks + 1) * sprays, crowns),
  };
}

export function* planting(
  sites: Site[],
  bark: T.Material,
  { blade, fill }: ReturnType<typeof treeFoliage>,
  ground: Batch,
  map: District,
  models: Instances,
): Generator<void, Planting> {
  const wood = new Batch();
  const group = new T.Group();
  const crowns: { shoots: T.InstancedMesh; fans: T.InstancedMesh }[] = [];
  const matrix = new T.Matrix4(),
    point = new T.Vector3(),
    scale = new T.Vector3(),
    tint = new T.Color();
  const axis = new T.Vector3(),
    forward = new T.Vector3(1, 0, 0);
  const q = new T.Quaternion(),
    e = new T.Euler();
  for (const site of sites) {
    const { x, z, lawn } = site;
    const level = map.terrain.elevation(x, z);
    const { height, root, fork, spread, tips, rand, habit, width } = skeleton(site, level);
    // Stand each crown on its root at unit height. The wind reads both from
    // the object transform, and every tree culls and simplifies by itself.
    const tall = fork.y - root.y + height;
    const prune = pruning(site, map.blocked);
    const shoots = blade.tree(),
      { mesh: fans, coverage } = fill.tree();
    for (const mesh of [shoots, fans]) {
      mesh.position.copy(root);
      mesh.scale.setScalar(tall);
      group.add(mesh);
      mesh.updateMatrixWorld();
    }
    const pose = (at: T.Vector3, size: number) =>
      matrix.compose(point.copy(at).sub(root).divideScalar(tall), q, scale.setScalar(size / tall));
    let fan = 0,
      index = 0;
    const upright = habit === "fastigiate";
    // Unpruned crowns droop close to the ground at their outer edge.
    const skirt = openGrown(site)
      ? 0.8 + 0.05 * spread
      : (site.garden ? 1.12 : lawn ? 1.8 : 2.48) + 0.25 * spread;
    const trunk = trunkRadius(site);
    const leaf = random("leaf:" + x + "," + z);
    const branching = random("branches:" + x + "," + z);
    const warmth = upright ? 0.39 : habit === "column" ? 0.52 : habit === "vase" ? 0.78 : 1;
    const shade = leaf() * (site.species?.warmth ?? warmth);
    const tone = site.species?.tone ?? plain;
    const density = (0.79 + 0.25 * leaf()) * (site.species?.fill ?? 1);
    function cluster(center: T.Vector3, size: number, lit: number) {
      // Fill the gaps between ascending branches with overlapping sprays.
      // Keep their bases close to the leader as the crown tapers.
      if (upright) size *= 2.48;
      const twist = leaf() * 6.28;
      for (let j = 0; j < sprays; j++) {
        const a = twist + j * 2.4;
        const origin = center
          .clone()
          .addScaledVector(
            new T.Vector3(Math.cos(a), leaf() - 0.5, Math.sin(a)),
            size * (upright ? 0.27 : 0.62),
          );
        q.setFromEuler(
          e.set(upright ? -0.34 + leaf() * 0.68 : -0.12 - leaf() * 1.48, a, leaf() * 3, "YXZ"),
        );
        const across = size * density * (0.86 + 0.3 * leaf());
        fans.setMatrixAt(fan, pose(prune.inset(origin, across), across));
        const lightness = (0.69 + 0.6 * leaf()) * lit;
        fans.setColorAt(
          fan++,
          tint.setRGB(
            tone[0] * (0.076 + (0.1 + 0.17 * shade) * lightness),
            tone[1] * (0.159 + 0.333 * lightness),
            tone[2] * (0.044 + (0.083 - 0.052 * shade) * lightness),
          ),
        );
      }
    }
    const bed = lawn || site.garden ? undefined : plantBed(ground, site, map, models);
    const bank = lawn && map.terrain.shoreline(x, z) > 0.03;
    const roots = random("roots" + x + "," + z);
    for (let i = 0; i < 7 && (lawn || bed); i++) {
      const a = 6.28 * roots(),
        reach = lawn ? 0.72 + roots() * 0.6 : 0.5 + roots() * 0.16;
      const toe = root
        .clone()
        .add(
          new T.Vector3(
            Math.cos(a) * reach,
            lawn
              ? map.terrain.elevation(x + Math.cos(a) * reach, z - Math.sin(a) * reach) -
                  level -
                  0.025
              : 0.046,
            Math.sin(a) * reach,
          ),
        );
      if (bank) {
        if (map.onPath(toe.x, -toe.z) || map.floor(toe.x, -toe.z) === undefined) continue;
        toe.y += grade(toe.x, -toe.z) - grade(x, z) + 0.04;
      }
      if (bed) {
        toe.x = T.MathUtils.clamp(toe.x, x + bed.l + 0.12, x + bed.r - 0.12);
        toe.z = T.MathUtils.clamp(toe.z, -z - bed.t + 0.12, -z - bed.b - 0.12);
        toe.y = root.y + 0.029;
        if (toe.distanceTo(root) < trunk * 1.35) continue;
      }
      const flare = root.clone().lerp(toe, 0.47);
      flare.y += lawn ? 0.048 : 0.086;
      flare.x += roots() * 0.12 - 0.06;
      limb(
        wood,
        root.clone().add(new T.Vector3(0, trunk * 1.05, 0)),
        flare,
        trunk * 0.81,
        trunk * 0.41,
      );
      const tip = bank ? Math.min(0.068, trunk * 0.24) : 0.017;
      limb(wood, flare, toe, trunk * 0.41, tip);
      if (!bank) continue;
      // Follow patches of exposed earth, burying the tips as the roots narrow.
      let from = toe,
        radius = tip;
      for (let j = 1; j <= 4; j++) {
        const angle = a + 0.65 * Math.sin(i * 5 + j * 1.8);
        const u = from.x + 0.34 * Math.cos(angle),
          v = -from.z - 0.34 * Math.sin(angle);
        if (
          !map.terrain.woodland(u, v) ||
          !map.terrain.woodland(2 * u - from.x, 2 * v + from.z) ||
          map.onPath(u, v) ||
          map.floor(u, v) === undefined
        )
          break;
        const end = new T.Vector3(
          u,
          grade(u, v) + map.terrain.elevation(u, v) + 0.016 - j * 0.006,
          -v,
        );
        const width = tip * (1 - j * 0.22);
        limb(wood, from, end, radius, width);
        radius = width;
        from = end;
      }
    }

    for (let i = 0; i < 27; i++) {
      const a = roots() * 6.28,
        r = 0.3 + roots() * (lawn ? 2.3 : 1.3),
        u = x + r * Math.sin(a),
        v = z + r * Math.cos(a);
      if (bank && map.floor(u, v) === undefined) continue;
      if (!lawn && (Math.max(Math.abs(u - x), Math.abs(v - z)) < 0.84 || map.floor(u, v) !== 0))
        continue;
      const h = Math.max(map.terrain.elevation(u, v), map.pavement.elevation(u, v)) + 0.005;
      const f = frame(ground, [u, v], [u + Math.sin(i), v + Math.cos(i)]);
      const len = 0.045 + 0.065 * roots();
      const point = (k: number, s: number) =>
        f.at(
          len * k,
          h + 0.009 * Math.sin(k * Math.PI) + 0.005 * k,
          s * len * 0.27 * Math.sin(Math.PI * k),
        );
      for (let j = 0; j < 3; j++)
        ground.quad(
          point(j / 3, -1),
          point((j + 1) / 3, -1),
          point((j + 1) / 3, 1),
          point(j / 3, 1),
          i % 2 ? 0x89542a : 0x6b4f2d,
        );
    }
    const knee = root.clone().lerp(fork, 0.38);
    knee.x += 0.1 * rand() - 0.05;
    const crown = fork
      .clone()
      .add(
        new T.Vector3(
          rand() - 0.5,
          upright
            ? height * 0.98
            : spread * (habit === "column" ? 1.49 : habit === "vase" ? 0.63 : 0.86),
          rand() - 0.5,
        ),
      );
    trunkMesh(wood, root, knee, fork, crown, trunk);
    const hue = rand() * warmth;
    for (const [i, tip] of tips.entries()) {
      const exposure = upright ? i / limbs : (tip.y - fork.y) / spread - 0.45;
      const taper = upright ? taperAt(i) : 1;
      const base = fork.clone().lerp(crown, upright ? i * 0.073 : i * 0.056 + rand() * 0.21);
      const joint = base.clone().lerp(tip, 0.31 + rand() * 0.37);
      joint.y += rand() * 1.18 - 0.44;
      if (habit === "vase") joint.y += spread * 0.17;
      joint.x += rand() * 0.84 - 0.42;
      joint.z += rand() * 0.84 - 0.42;
      // An ascending crotch turns out toward the light. Subordinate
      // branches fork partway along the limb to break the radial symmetry.
      const elbow = base.clone().lerp(joint, 0.42);
      elbow.y += 0.08 + 0.37 * branching();
      elbow.x += (branching() - 0.5) * 0.41;
      elbow.z += (branching() - 0.5) * 0.41;
      limb(wood, base, elbow.clone().lerp(joint, 0.045), trunk * 0.54, trunk * 0.38);
      limb(wood, elbow.clone().lerp(base, 0.06), joint, trunk * 0.4, trunk * 0.26);
      cluster(joint.clone().lerp(tip, 0.35), width * spread * 0.26 * taper, 0.34 + 0.32 * exposure);
      limb(wood, joint.clone().lerp(elbow, 0.035), tip, trunk * 0.27, 0.018);
      for (let j = 0; j < forks; j++) {
        const end = tip
          .clone()
          .add(
            new T.Vector3(rand() - 0.5, rand() - 0.42, rand() - 0.5).multiplyScalar(
              width * spread * 0.53 * taper,
            ),
          );
        end.y = Math.max(end.y, root.y + skirt);
        prune.inset(end, 0.35);
        limb(
          wood,
          j % 2 ? tip : joint.clone().lerp(tip, 0.32 + 0.38 * branching()),
          end,
          0.024,
          0.006,
        );
        cluster(end, width * spread * taper * (0.172 + 0.07 * leaf()), 0.58 + 0.46 * exposure);
        for (let k = 0; k < shootsPerFork; k++) {
          const a = k * 2.4 + rand(),
            v = upright ? 0.24 + 0.74 * rand() : rand() * 1.65 - 0.7,
            h = Math.sqrt(1 - v * v);
          axis.set(h * Math.cos(a), v, h * Math.sin(a));
          const w =
            (upright ? 0.95 * taper : lawn ? 1 : 1.17) *
            Math.min(1.08, 0.21 * spread) *
            (0.86 + 0.34 * rand());
          q.setFromUnitVectors(forward, prune.turn(end, axis, w * 1.2));
          const lit = T.MathUtils.clamp(
            0.32 + 0.34 * axis.y + 0.3 * exposure + rand() * 0.23,
            0,
            1,
          );
          // Spread neighbours apart so any leading part still fills the crown.
          const slot = shootSlot(index++);
          shoots.setMatrixAt(slot, pose(end, w));
          shoots.setColorAt(
            slot,
            tint.setRGB(
              tone[0] * (0.018 + (0.066 + 0.082 * hue) * lit),
              tone[1] * (0.049 + 0.182 * lit),
              tone[2] * (0.021 + 0.032 * lit),
            ),
          );
        }
        // Preserve the seeded positions of later forks after retiring the
        // old fill samples (39 samples with nine random draws apiece).
        for (let k = 0; k < 39 * 9; k++) rand();
      }
    }
    foliageBounds(shoots);
    foliageBounds(fans, coverage);
    crowns.push({ shoots, fans });
    yield;
  }
  const branches = wood.mesh(bark);
  group.add(branches);
  return {
    group,
    animate(eye) {
      // Draw crowns from near to far, then the wood they mostly hide, ahead of
      // the scene at order zero. Their depth hides costly walls and farther
      // leaves before shading.
      for (const { shoots, fans } of crowns) {
        const distance = shoots.boundingBox!.distanceToPoint(eye);
        blade.update(shoots, distance);
        shoots.renderOrder = fans.renderOrder = distance / 1000 - 1;
      }
      branches.renderOrder = branches.geometry.boundingBox!.distanceToPoint(eye) / 1000 - 0.5;
    },
    dispose() {
      group.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      branches.geometry.dispose();
      group.removeFromParent();
    },
  };
}

// Retain the grove silhouette beyond the near foliage cells.
export function distantTree(
  batch: Batch,
  site: Site,
  cards: ReturnType<typeof distantFoliage>,
  level: number,
) {
  const { root, fork, spread, tips, rand, habit, width } = skeleton(site, level);
  root.y -= level + 0.03;
  const trunk = trunkRadius(site);
  limb(batch, root, fork, trunk, trunk * 0.69);
  for (const [i, tip] of tips.entries()) {
    limb(batch, fork, tip, trunk * 0.45, 0.018);
    const w =
      (site.species?.fill ?? 1) *
      (0.33 + width * spread * (0.48 + rand() * 0.11)) *
      (habit === "fastigiate" ? 1.22 * taperAt(i) : 1);
    const a = rand() * Math.PI;
    for (let j = 0; j < 2; j++)
      cards.cluster(
        tip.x,
        tip.y,
        tip.z,
        w,
        a + j * 1.57,
        habit === "column" || habit === "fastigiate"
          ? i < 4
            ? 0x385726
            : i < 8
              ? 0x537b38
              : 0x799459
          : i < 4
            ? 0x476522
            : i < 8
              ? 0x718b43
              : 0x8ca45a,
        site.species?.tone,
      );
  }
}
