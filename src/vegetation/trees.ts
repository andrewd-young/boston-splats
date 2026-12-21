import { canopy, type distantFoliage } from "./leaves.ts";
import { plantBed } from "./planting.ts";
import type { District } from "../generation/district.ts";
import splat from "../shaders/splat.glsl?raw";
import * as T from "three";
import { ProceduralSplats, SplatMesh, SplatModifier } from "gaussian-splat-lite";
import { random, xyz, type Site } from "../generation/geography.ts";
import { Batch, finish, frame } from "../render/geometry.ts";
import { windField } from "../render/wind.ts";
import breeze from "../shaders/breeze.glsl?raw";
const field = windField(128);
const sway = new SplatModifier({
  glsl: splat.replace("#include <breeze>", breeze),
  uniforms: {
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
function skeleton({ x, z, radius, lawn }: Site, level: number) {
  const rand = random(x + "," + z);
  const spread = radius * (lawn ? 1.38 + rand() * 0.69 : 1.05 + rand() * 0.34);
  const root = new T.Vector3(...xyz(x, level, z));
  const fork = root.clone().add(new T.Vector3(rand() * 0.22, 2.15 + rand() * 0.7, rand() * 0.22));
  const tips = Array.from({ length: 12 }, (_, i) => {
    const angle = i * 2.4 + rand() * 0.99;
    const reach = spread * (0.83 - 0.043 * i + 0.19 * rand());
    return fork
      .clone()
      .add(
        new T.Vector3(
          Math.cos(angle) * reach,
          spread * ((lawn ? 0.25 : 0.4) + i * 0.096 + rand() * 0.37),
          Math.sin(angle) * reach,
        ),
      );
  });
  return { root, fork, spread, tips, rand };
}

export function planting(sites: Site[], material: T.Material, sun: T.Vector3, map: District) {
  const wood = new Batch(),
    shoots = 7,
    blade = canopy(sites.length * 12 * 4 * shoots);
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
    const trunk = radius * (lawn ? 0.077 : 0.057);
    const bed = lawn ? undefined : plantBed(wood, site, map);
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
      const exposure = tip.clone().sub(fork).dot(sun) / spread;
      const base = fork.clone().lerp(crown, i * 0.073 + rand() * 0.13);
      const joint = base.clone().lerp(tip, 0.31 + rand() * 0.37);
      joint.y += rand() * 0.78 - 0.37;
      joint.x += rand() * 0.84 - 0.42;
      joint.z += rand() * 0.84 - 0.42;
      limb(wood, base, joint, trunk * 0.46, 0.039);
      limb(wood, joint, tip, 0.043, 0.014);
      for (let j = 0; j < 4; j++) {
        const end = tip
          .clone()
          .add(
            new T.Vector3(rand() - 0.5, rand() - 0.42, rand() - 0.5).multiplyScalar(spread * 0.53),
          );
        limb(wood, tip, end, 0.021, 0.006);
        for (let k = 0; k < shoots; k++) {
          const a = k * 2.4 + rand(),
            v = rand() * 1.65 - 0.7,
            h = Math.sqrt(1 - v * v);
          const axis = new T.Vector3(h * Math.cos(a), v, h * Math.sin(a));
          q.setFromUnitVectors(new T.Vector3(1, 0, 0), axis);
          const w = Math.min(1.08, 0.21 * spread) * (0.86 + 0.34 * rand());
          const lit = T.MathUtils.clamp(
            0.32 + 0.34 * axis.dot(sun) + 0.3 * exposure + rand() * 0.23,
            0,
            1,
          );
          blade.mesh.setMatrixAt(index, matrix.compose(end, q, scale.setScalar(w)));
          blade.mesh.setColorAt(
            index++,
            tint.setRGB(0.048 + 0.22 * lit, 0.107 + 0.286 * lit, 0.018 + 0.043 * lit),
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
                0.44 * delta.dot(sun) +
                (0.18 * (p.y - fork.y)) / spread +
                0.42 * (rand() - 0.5) +
                0.2 * exposure,
            ),
          );
          q.setFromEuler(e.set(rand() * 3, rand() * 6, rand() * 6));
          const opacity = rand();
          centers.push(...p.toArray());
          colors.push(0.058 + lit * (0.28 + hue * 0.22), 0.122 + lit * 0.44, 0.062 + lit * 0.096);
          scales.push(size * 0.85, size * 0.44, size * 0.093);
          quaternions.push(...q.toArray());
          opacities.push(2.2 + opacity * 1.8);
        }
      }
    }
  }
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
  const group = new T.Group().add(branches, blade.mesh, leaves);
  const gust = blade.gust.value;
  return {
    group,
    animate(time: number, eye: T.Vector3) {
      leaves.setParameter("viewer", eye);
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
      leaves.setParameter("clockTime", time);
      leaves.setParameter("gust", gust);
    },
    dispose() {
      branches.geometry.dispose();
      blade.dispose();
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
    const w = 0.44 + spread * (0.25 + rand() * 0.1);
    const a = rand() * Math.PI;
    for (let j = 0; j < 2; j++)
      cards.cluster(
        tip.x,
        tip.y,
        tip.z,
        w,
        a + j * 1.57,
        i < 4 ? 0x526831 : i < 8 ? 0x789344 : 0x91a95a,
      );
  }
}
