import type { Instances } from "../render/model.ts";
import { canopy, crownFill, type distantFoliage } from "./leaves.ts";
import { plantBed } from "./planting.ts";
import type { District } from "../generation/district.ts";
import splat from "../shaders/splat.glsl?raw";
import type { Daylight } from "../render/daylight.ts";
import * as T from "three";
import { ProceduralSplats, SplatMesh, SplatModifier } from "gaussian-splat-lite";
import { random, xyz, type Site } from "../generation/geography.ts";
import { Batch, finish, frame } from "../render/geometry.ts";
import { windField } from "../render/wind.ts";
import breeze from "../shaders/breeze.glsl?raw";
const field = windField(128);
const limbs = 12,
  forks = 4,
  sprays = 4;
const sway = new SplatModifier({
  glsl: splat.replace("#include <breeze>", breeze),
  uniforms: {
    daylightAmount: { type: "float", value: 1 },
    clockTime: { type: "float", value: 0 },
    viewer: { type: "worldPosition", value: new T.Vector3() },
    gust: { type: "vec2", value: new T.Vector2() },
  },
});

function limb(batch: Batch, a: T.Vector3, b: T.Vector3, r: number, s: number) {
  const axis = b.clone().sub(a).normalize();
  const u = new T.Vector3(0, 0, 1).cross(axis).normalize(),
    v = axis.clone().cross(u);
  const sides = r > 0.1 ? 14 : 5;
  function point(i: number, p: T.Vector3, w: number) {
    const t = (i * Math.PI * 2) / sides;
    return p
      .clone()
      .addScaledVector(u, w * Math.cos(t))
      .addScaledVector(v, w * Math.sin(t))
      .toArray();
  }
  for (let i = 0; i < sides; i++)
    batch.quad(
      point(i, a, r),
      point(i + 1, a, r),
      point(i + 1, b, s),
      point(i, b, s),
      0x584637,
      finish.bark,
    );
}
// Both levels start from exactly the same trunk and branch tips. Keep
// structural randomness independent of how many leaves a shoot carries.
function skeleton({ x, z, radius, lawn, garden, crownSpace }: Site, level: number) {
  const rand = random(x + "," + z);
  const form = random("habit:" + x + "," + z);
  const broad = form() < 0.63;
  const spread =
    radius * (garden ? 1.16 : lawn ? 1.47 + rand() * 0.62 : (broad ? 1.59 : 1.31) + rand() * 0.45);
  const height = spread * (broad ? 0.84 : 1.14);
  const root = new T.Vector3(...xyz(x, level, z));
  const fork = root
    .clone()
    .add(
      new T.Vector3(
        (rand() - 0.5) * 0.67,
        (garden ? 1.15 : 2.15) + rand() * 0.7,
        (rand() - 0.5) * 0.67,
      ),
    );
  const tips = Array.from({ length: limbs }, (_, i) => {
    const angle = i * 2.4 + rand() * 0.99;
    const desired = spread * (Math.sqrt(1 - (i / limbs) ** 2) * 0.79 + 0.18 * rand());
    const space = crownSpace?.[Math.round((angle * 8) / Math.PI) % 16] ?? Infinity;
    const reach = Math.min(desired, Math.max(0.35, space - spread * 0.44));
    return fork
      .clone()
      .add(
        new T.Vector3(
          Math.cos(angle) * reach,
          height * ((lawn ? 0.29 : 0.46) + i * 0.084 + rand() * 0.31),
          Math.sin(angle) * reach,
        ),
      );
  });
  return { root, fork, spread, tips, rand };
}

export function planting(
  sites: Site[],
  material: T.Material,
  light: Daylight,
  map: District,
  models: Instances,
) {
  const wood = new Batch(),
    shoots = 6,
    blade = canopy(sites.length * limbs * forks * shoots);
  const fill = crownFill(sites.length * limbs * (forks + 1) * sprays, blade.clockTime, blade.gust);
  let fan = 0;
  const matrix = new T.Matrix4(),
    scale = new T.Vector3(),
    tint = new T.Color();
  let index = 0;
  const centers: number[] = [],
    colors: number[] = [],
    scales: number[] = [],
    quaternions: number[] = [],
    opacities: number[] = [];
  const q = new T.Quaternion(),
    e = new T.Euler();
  for (const site of sites) {
    const { x, z, radius, lawn } = site;
    const level = map.terrain.elevation(x, z);
    const { root, fork, spread, tips, rand } = skeleton(site, level);
    const trunk = radius * (lawn ? 0.081 : site.garden ? 0.049 : 0.069);
    const leaf = random("leaf:" + x + "," + z);
    const branching = random("branches:" + x + "," + z);
    const shade = leaf();
    const density = 0.79 + 0.25 * leaf();
    function cluster(center: T.Vector3, size: number, lit: number) {
      const twist = leaf() * 6.28;
      for (let j = 0; j < sprays; j++) {
        const a = twist + j * 2.4;
        const origin = center
          .clone()
          .addScaledVector(new T.Vector3(Math.cos(a), leaf() - 0.5, Math.sin(a)), size * 0.62);
        q.setFromEuler(e.set(-0.12 - leaf() * 1.48, a, leaf() * 3, "YXZ"));
        fill.mesh.setMatrixAt(
          fan,
          matrix.compose(origin, q, scale.setScalar(size * density * (0.86 + 0.3 * leaf()))),
        );
        const lightness = (0.69 + 0.6 * leaf()) * lit;
        fill.mesh.setColorAt(
          fan++,
          tint.setRGB(
            0.076 + (0.1 + 0.17 * shade) * lightness,
            0.178 + 0.4 * lightness,
            0.034 + (0.078 - 0.055 * shade) * lightness,
          ),
        );
      }
    }
    const bed = lawn || site.garden ? undefined : plantBed(wood, site, map, models);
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
      limb(wood, flare, toe, trunk * 0.41, 0.017);
    }

    for (let i = 0; i < 27; i++) {
      const a = roots() * 6.28,
        r = 0.3 + roots() * (lawn ? 2.3 : 1.3),
        u = x + r * Math.sin(a),
        v = z + r * Math.cos(a);
      if (!lawn && (Math.max(Math.abs(u - x), Math.abs(v - z)) < 0.84 || map.floor(u, v) !== 0))
        continue;
      const h = Math.max(map.terrain.elevation(u, v), map.pavement.elevation(u, v)) + 0.005;
      const f = frame(wood, [u, v], [u + Math.sin(i), v + Math.cos(i)]);
      const len = 0.045 + 0.065 * roots();
      const point = (k: number, s: number) =>
        f.at(
          len * k,
          h + 0.009 * Math.sin(k * Math.PI) + 0.005 * k,
          s * len * 0.27 * Math.sin(Math.PI * k),
        );
      for (let j = 0; j < 3; j++)
        wood.quad(
          point(j / 3, -1),
          point((j + 1) / 3, -1),
          point((j + 1) / 3, 1),
          point(j / 3, 1),
          i % 2 ? 0x89542a : 0x6b4f2d,
        );
    }
    const knee = root.clone().lerp(fork, 0.38);
    knee.x += 0.1 * rand() - 0.05;
    limb(wood, root, knee.clone().lerp(fork, 0.032), trunk * 1.33, trunk * 0.92);
    limb(wood, knee.clone().lerp(root, 0.053), fork, trunk * 0.94, trunk * 0.72);
    const crown = fork.clone().add(new T.Vector3(rand() - 0.5, spread * 0.86, rand() - 0.5));
    limb(wood, fork, crown, trunk * 0.72, 0.042);
    const hue = rand();
    for (const [i, tip] of tips.entries()) {
      const exposure = (tip.y - fork.y) / spread - 0.45;
      const base = fork.clone().lerp(crown, i * 0.056 + rand() * 0.21);
      const joint = base.clone().lerp(tip, 0.31 + rand() * 0.37);
      joint.y += rand() * 1.18 - 0.44;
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
      cluster(joint.clone().lerp(tip, 0.35), spread * 0.26, 0.34 + 0.32 * exposure);
      limb(wood, joint.clone().lerp(elbow, 0.035), tip, trunk * 0.27, 0.018);
      for (let j = 0; j < forks; j++) {
        const end = tip
          .clone()
          .add(
            new T.Vector3(rand() - 0.5, rand() - 0.42, rand() - 0.5).multiplyScalar(spread * 0.53),
          );
        end.y = Math.max(end.y, level + (site.garden ? 1.12 : lawn ? 1.8 : 2.48) + 0.25 * spread);
        limb(
          wood,
          j % 2 ? tip : joint.clone().lerp(tip, 0.32 + 0.38 * branching()),
          end,
          0.024,
          0.006,
        );
        cluster(end, spread * (0.172 + 0.07 * leaf()), 0.58 + 0.46 * exposure);
        for (let k = 0; k < shoots; k++) {
          const a = k * 2.4 + rand(),
            v = rand() * 1.65 - 0.7,
            h = Math.sqrt(1 - v * v);
          const axis = new T.Vector3(h * Math.cos(a), v, h * Math.sin(a));
          q.setFromUnitVectors(new T.Vector3(1, 0, 0), axis);
          const w = (lawn ? 1 : 1.17) * Math.min(1.08, 0.21 * spread) * (0.86 + 0.34 * rand());
          const lit = T.MathUtils.clamp(
            0.32 + 0.34 * axis.y + 0.3 * exposure + rand() * 0.23,
            0,
            1,
          );
          blade.mesh.setMatrixAt(index, matrix.compose(end, q, scale.setScalar(w)));
          blade.mesh.setColorAt(
            index++,
            tint.setRGB(
              0.018 + (0.066 + 0.082 * hue) * lit,
              0.054 + 0.216 * lit,
              0.014 + 0.026 * lit,
            ),
          );
        }
        for (let k = 0; k < 39; k++) {
          const a = rand() * 6.283,
            b = rand() * 2 - 1,
            c = Math.sqrt(1 - b * b);
          const delta = new T.Vector3(c * Math.cos(a), b, c * Math.sin(a)).multiplyScalar(
            spread * 0.27 * Math.cbrt(rand()),
          );
          const p = delta.clone().add(end),
            size = Math.min(5.4, spread) * (0.009 + 0.012 * rand());
          const lit = Math.max(
            0,
            Math.min(
              1,
              0.19 +
                0.44 * delta.y +
                (0.18 * (p.y - fork.y)) / spread +
                0.42 * (rand() - 0.5) +
                0.2 * exposure,
            ),
          );
          q.setFromEuler(e.set(rand() * 3, rand() * 6, rand() * 6));
          const opacity = rand();
          centers.push(...p.toArray());
          colors.push(0.024 + lit * (0.12 + hue * 0.14), 0.073 + lit * 0.32, 0.023 + lit * 0.066);
          scales.push(size * 0.85, size * 0.44, size * 0.093);
          quaternions.push(...q.toArray());
          opacities.push(2.2 + opacity * 1.8);
        }
      }
    }
  }
  // The splat renderer sorts every visible collection, even behind the eye.
  // Pad for wind, projected radius and a few frames of camera motion.
  const bounds = new T.Box3().setFromArray(centers).expandByScalar(4);
  const splats = new ProceduralSplats({
    centers: new Float32Array(centers),
    scales: new Float32Array(scales),
    quaternions: new Float32Array(quaternions),
    colors: new Float32Array(colors),
    opacities: new Float32Array(opacities),
  });
  const leaves = new SplatMesh({ splats });
  leaves.setShaderModifiers([sway]);
  leaves.initialized.catch((error) => {
    if (error.name !== "AbortError") console.error(error);
  });
  const branches = wood.mesh(material);
  const group = new T.Group().add(branches, blade.mesh, fill.mesh, leaves);
  const gust = blade.gust.value;
  return {
    group,
    animate(time: number, eye: T.Vector3, view: T.Frustum) {
      blade.update(time, eye);
      const { x, z } = sites[0],
        u = x * 0.37 + time * 4,
        i = Math.floor(u) & 127,
        j = Math.floor(z * 0.37) & 127;
      const offset = 2 * (i + j * 128);
      const next = 2 * (((i + 1) & 127) + j * 128);
      const t = u - Math.floor(u);
      gust.set(
        T.MathUtils.lerp(field[offset], field[next], t) / 128 - 0.4,
        T.MathUtils.lerp(field[offset + 1], field[next + 1], t) / 128 - 1,
      );
      // Only the sorted fill is absent in mirrors and the sun pass. Keep
      // moving the opaque leaves above even when this collection is culled.
      leaves.visible = view.intersectsBox(bounds) && bounds.distanceToPoint(eye) < 75;
      if (!leaves.visible) return;
      leaves.setParameter("daylightAmount", light.uniforms.day.value);
      leaves.setParameter("viewer", eye);
      leaves.setParameter("clockTime", time);
      leaves.setParameter("gust", gust);
    },
    dispose() {
      branches.geometry.dispose();
      blade.dispose();
      fill.dispose();
      leaves.dispose();
      group.removeFromParent();
    },
  };
}

// Retain the grove silhouette beyond the sorted foliage cells.
export function distantTree(
  batch: Batch,
  site: Site,
  cards: ReturnType<typeof distantFoliage>,
  level: number,
) {
  const { root, fork, spread, tips, rand } = skeleton(site, level);
  root.y -= level + 0.03;
  limb(batch, root, fork, site.radius * 0.064, site.radius * 0.044);
  for (const [i, tip] of tips.entries()) {
    limb(batch, fork, tip, site.radius * 0.029, 0.018);
    const w = 0.33 + spread * (0.48 + rand() * 0.11);
    const a = rand() * Math.PI;
    for (let j = 0; j < 2; j++)
      cards.cluster(
        tip.x,
        tip.y,
        tip.z,
        w,
        a + j * 1.57,
        i < 4 ? 0x476522 : i < 8 ? 0x759733 : 0x98b648,
      );
  }
}
