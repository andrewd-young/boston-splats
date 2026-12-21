import * as T from "three";
import { ProceduralSplats, SplatMesh, SplatModifier } from "gaussian-splat-lite";
import { random, xyz, type Site } from "./geography.ts";
import { Batch, finish, frame } from "./geometry.ts";
import { windField } from "./wind.ts";
import breeze from "./shaders/breeze.glsl?raw";
const field = windField(128);
const sway = new SplatModifier({
  glsl: breeze,
  uniforms: {
    clockTime: { type: "float", value: 0 },
    gust: { type: "vec2", value: new T.Vector2() },
  },
});
const shadeMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide });
function limb(batch: Batch, a: T.Vector3, b: T.Vector3, r: number, s: number) {
  const axis = b.clone().sub(a).normalize();
  const u = new T.Vector3(0, 0, 1).cross(axis).normalize(),
    v = axis.clone().cross(u);
  const sides = r > 0.1 ? 10 : 5;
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
export function planting(sites: Site[], material: T.Material, sun: T.Vector3) {
  const wood = new Batch(),
    shade = new Batch();
  const centers: number[] = [],
    colors: number[] = [],
    scales: number[] = [],
    quaternions: number[] = [],
    opacities: number[] = [];
  const q = new T.Quaternion(),
    e = new T.Euler();
  for (const { x, z, radius, lawn } of sites) {
    const rand = random(x + "," + z),
      spread = radius * (1.16 + rand() * 0.27);
    const root = new T.Vector3(...xyz(x, 0, z)),
      fork = root.clone().add(new T.Vector3(rand() * 0.22, 2.15 + rand() * 0.7, rand() * 0.22));
    const trunk = radius * 0.052;
    const knee = root.clone().lerp(fork, 0.38);
    knee.x += 0.1 * rand() - 0.05;
    limb(wood, root, knee, trunk * 1.33, trunk * 0.92);
    limb(wood, knee, fork, trunk * 0.92, trunk * 0.72);
    const crown = fork.clone().add(new T.Vector3(rand() - 0.5, spread * 0.86, rand() - 0.5));
    limb(wood, fork, crown, trunk * 0.72, 0.042);
    if (!lawn) {
      const bed = frame(wood, [x - 0.77, z], [x + 0.77, z]);
      bed.box(0, 1.54, 0, 0.095, -0.77, 0.77, 0x89796b);
      bed.face(0, 1.54, 0, 0.08, 0.771, 0x716155);
      bed.box(0.09, 1.45, 0.094, 0.103, -0.68, 0.68, 0x392a20);
    }
    if (!lawn) {
      const ground = random("bed" + x + "," + z);
      for (let i = 0; i < 22; i++) {
        const u = (ground() - 0.5) * 1.22,
          v = (ground() - 0.5) * 1.22;
        for (let j = 0; j < 17; j++) {
          const t = ground() * 6.283,
            r = 0.15 * ground(),
            h = 0.25 - r + 0.09 * ground();
          centers.push(root.x + u + r * Math.cos(t), root.y + h, root.z + v + r * Math.sin(t));
          scales.push(0.052, 0.018, 0.011);
          quaternions.push(...q.setFromEuler(e.set(0, t, 0.56 + ground())).toArray());
          colors.push(0.07 + h * 0.59, 0.09 + h * 0.99, 0.045 + 0.21 * h);
          opacities.push(4);
        }
      }
    }
    const hue = rand();
    for (let i = 0; i < 12; i++) {
      const t = i * 2.4 + rand() * 0.99,
        reach = spread * (0.83 - 0.043 * i + 0.19 * rand());
      const tip = fork
        .clone()
        .add(
          new T.Vector3(
            Math.cos(t) * reach,
            spread * (0.46 + i * 0.096 + rand() * 0.24),
            Math.sin(t) * reach,
          ),
        );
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
        for (let k = 0; k < 78; k++) {
          const a = rand() * 6.283,
            b = rand() * 2 - 1,
            c = Math.sqrt(1 - b * b);
          const delta = new T.Vector3(c * Math.cos(a), b, c * Math.sin(a)).multiplyScalar(
            spread * 0.27 * Math.cbrt(rand()),
          );
          const p = delta.clone().add(end),
            size = spread * (0.011 + 0.012 * rand());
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
          centers.push(...p.toArray());
          colors.push(0.041 + lit * (0.34 + hue * 0.28), 0.105 + lit * 0.54, 0.06 + lit * 0.103);
          scales.push(size, size * 0.48, size * 0.18);
          quaternions.push(...q.setFromEuler(e.set(rand() * 3, rand() * 6, rand() * 6)).toArray());
          opacities.push(3.4 + rand() * 3.1);
          if (k % 3 === 0) {
            const { x, y, z } = p,
              s = size * 2.05;
            shade.quad(
              [x - s, y, z - s],
              [x + s, y, z - s],
              [x + s, y, z + s],
              [x - s, y, z + s],
              0,
            );
          }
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
  const branches = wood.mesh(material),
    shadow = shade.mesh(shadeMaterial);
  shadow.layers.set(1);
  const group = new T.Group().add(branches, shadow, leaves);
  const gust = new T.Vector2();
  return {
    group,
    animate(time: number) {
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
      shadow.geometry.dispose();
      leaves.dispose();
      group.removeFromParent();
    },
  };
}
