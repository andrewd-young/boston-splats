import { grade, random, type Point, type Site } from "../../generation/geography.ts";
import type { Landmark, Section } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };

const site = landmarks.fitzgerald;

// Preserve the wooded quarry below the crest and the trees by the houses.
export const summit: Section = {
  id: "fitzgerald-lawn",
  parkTrees: false,
  lawnCare: 0.86,
  area: [[site.lawn as Point[]]],
};

const iron = 0x202528;
const origin = site.origin as Point;
const {
  axis: [dx, dz],
  post,
  rear,
  sign: [signX, signZ],
} = site;
const sites: Site[] = [];

function rock(x: number, z: number, w: number, h: number, angle = 0) {
  sites.push({ kind: "outcrop", x, z, radius: h, footprint: [w, w * 0.76], angle });
}
// Stones on the outer shoulders, with a clear swath between the paths.
for (const [x, z, w, h] of site.rocks) rock(x, z, w, h, x + z);

// Broken shelves of the quarry step down beside the switchbacks.
const randomRock = random("quarry ledge");
const { start, step, count } = site.ledge;
for (let i = 0; i < count; i++) {
  const x = start[0] + i * step[0],
    z = start[1] + i * step[1];
  rock(x, z, 1.45 + randomRock(), 1.27 + randomRock() * 2.48, -0.61);
}
for (const [x, z, angle] of site.benches) {
  sites.push({ kind: "bench", variant: 1, x, z, angle, radius: 0 });
}
for (const [x, z] of site.bins) sites.push({ kind: "bin", x, z, radius: 0 });
for (const [x, z] of site.trees) {
  sites.push({ kind: "tree", x, z, radius: 1.86, lawn: true, habit: "oval", trunkRadius: 0.105 });
}
// Clumps at the drop behind the lookout, below the sightline to Tremont.
const fringe = random("overlook");
for (const [x, z] of site.fringe) {
  for (let i = 0; i < 17; i++) {
    sites.push({
      kind: i % 3 ? "tuft" : "shrub",
      x: x + (fringe() - 0.5) * 6.1,
      z: z + (fringe() - 0.5) * 2.6,
      angle: fringe() * 6.28,
      radius: 1.15 + fringe() * 1.23,
    });
  }
}
const flowers = random("quarry meadow");
for (const [x, z] of site.meadow) {
  for (let i = 0; i < 35; i++) {
    const a = flowers() * 6.28,
      r = Math.sqrt(flowers());
    sites.push({
      kind: i % 5 === 0 ? "rose" : i % 3 ? "tuft" : "sedge",
      variant: i % 2 ? 1 : 3,
      x: x + 2.38 * r * Math.cos(a),
      z: z + 1.37 * r * Math.sin(a),
      angle: a,
      radius: 0.68 + flowers() * 0.71,
    });
  }
}

export function fitzgerald(panel: number): Landmark {
  return {
    ...site.identity,
    anchor: origin,
    sites,
    support(x, z) {
      const u = (x - origin[0]) * dx + (z - origin[1]) * dz;
      const d = (x - origin[0]) * dz - (z - origin[1]) * dx;
      if (Math.abs(x - signX) < 0.29 && Math.abs(z - signZ) < 0.57) return null;
      if (Math.abs(Math.abs(u) - post) < 0.39 && (Math.abs(d) < 0.39 || Math.abs(d - rear) < 0.39))
        return null;
      if (Math.abs(d) < 0.13 && Math.abs(u) > post && u >= -8 && u <= 31) return null;
    },
    asset(batch) {
      const end: Point = [origin[0] + dx, origin[1] + dz];
      const level = grade(...origin);
      const { at, face, box } = frame(batch, origin, end, false, level);
      const ground = frame(batch, origin, end);
      // Cap the four piers on a common horizontal datum above the rising walk.
      for (const side of [-1, 1]) {
        const u = side * post;
        for (const d of [0, rear]) {
          const bottom = ground.at(u, -0.16, d)[1] - level;
          box(
            u - 0.305,
            u + 0.305,
            bottom,
            3.19,
            d - 0.305,
            d + 0.305,
            0x736d64,
            finish.conglomerate,
          );
          const joints = random("pier:" + u + "," + d);
          const rows = Math.ceil((3.19 - bottom) / 0.29);
          for (let i = 0; i < rows; i++) {
            const y = bottom + ((3.19 - bottom) * i) / rows;
            const stone = [0x958f84, 0x857f76, 0x979088, 0x90887e][Math.floor(joints() * 4)];
            const r = 0.316 + joints() * 0.015;
            box(
              u - r,
              u + r,
              y,
              y + (3.19 - bottom) / rows - 0.012,
              d - r,
              d + r,
              stone,
              finish.conglomerate,
            );
          }
          box(u - 0.35, u + 0.35, 3.19, 3.3, d - 0.35, d + 0.35, 0xb6aea1, finish.granite);
        }
        box(u - 0.075, u + 0.075, 3.31, 3.47, rear, 0.08, iron, finish.metal);
        const length = side < 0 ? 8 : 31;
        for (let i = 0; i < 2; i++) {
          const y = 0.2 + 1.29 * i;
          for (let k = post; k < length; k += 2.1) {
            const stop = Math.min(k + 2.1, length);
            ground.box(
              side < 0 ? -stop : k,
              side < 0 ? -k : stop,
              y,
              y + 0.05,
              -0.03,
              0.03,
              iron,
              finish.metal,
            );
          }
        }
        for (let j = 1; post + j * 0.14 < length; j++) {
          const a = u + side * j * 0.14,
            r = j % 15 ? 0.013 : 0.042;
          ground.box(a - r, a + r, 0.05, j % 15 ? 1.66 : 1.74, -r, r, iron, finish.metal);
        }
      }
      for (const d of [0, rear])
        box(-post, post, 3.3, 3.48, d - 0.09, d + 0.09, iron, finish.metal);
      const crown = (u: number) => 3.47 + 0.43 * (1 - (u / post) ** 2);
      for (let i = 0; i < 24; i++) {
        const a = post * (i / 12 - 1),
          b = a + post / 12;
        for (const d of [-0.06, 0.06])
          batch.quad(
            at(a, crown(a), d),
            at(b, crown(b), d),
            at(b, crown(b) + 0.127, d),
            at(a, crown(a) + 0.127, d),
            iron,
            finish.metal,
          );
        for (const y of [0, 0.127])
          batch.quad(
            at(a, crown(a) + y, -0.06),
            at(b, crown(b) + y, -0.06),
            at(b, crown(b) + y, 0.06),
            at(a, crown(a) + y, 0.06),
            iron,
            finish.metal,
          );
      }
      face(-1.21, 1.21, 3.285, 3.5, 0.095, 0xffffff, 14);
      panelUV(batch, panel);

      // Inclined interpretation panel on two narrow steel legs.
      const sign = frame(batch, [signX, signZ], [signX, signZ - 1], false, grade(signX, signZ));
      for (const u of [-0.4, 0.4])
        sign.box(u - 0.031, u + 0.031, -0.18, 0.912, -0.04, 0.04, iron, finish.metal);
      const paper = (u: number, v: number, h = 0) => sign.at(u, 0.95 + 0.69 * v + h, -v);
      const strip = (
        l: number,
        r: number,
        b: number,
        t: number,
        c: number,
        h: number,
        kind: number = finish.paint,
      ) => {
        batch.quad(paper(l, b, h), paper(r, b, h), paper(r, t, h), paper(l, t, h), c, kind);
      };
      strip(-0.57, 0.57, -0.29, 0.29, iron, 0);
      strip(-0.535, 0.535, 0.147, 0.255, 0xffffff, 0.008, 14);
      panelUV(batch, panel - 1);
      strip(-0.535, -0.08, -0.25, 0.14, 0x8c7364, 0.008);
      strip(-0.07, 0.535, -0.25, 0.14, 0xede9d2, 0.008);
      // A cutaway of the conglomerate beside a stratigraphic section.
      const pebbles = random("puddingstone");
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) {
          const x = -0.49 + i * 0.089,
            y = 0.096 - j * 0.075,
            w = 0.019 + pebbles() * 0.02;
          const c = [0xc5b6a1, 0x514a4a, 0xb49486, 0xe0cfba][Math.floor(pebbles() * 4)];
          for (let n = 0; n < 8; n++) {
            const tip = (a: number) =>
              paper(x + w * Math.cos(a * 0.7854), y + 0.78 * w * Math.sin(a * 0.7854), 0.013);
            batch.quad(paper(x, y, 0.013), tip(n), tip(n + 1), paper(x, y, 0.013), c);
          }
        }
      for (const [j, c] of [0x76794c, 0x99886c, 0xab8070, 0x736965, 0x575152].entries()) {
        const y = 0.085 - j * 0.064;
        strip(-0.034, 0.273, y - 0.052, y, c, 0.013);
        strip(0.296, 0.49 - j * 0.012, y - 0.022, y - 0.004, 0x4d534b, 0.013);
        strip(0.296, 0.416, y - 0.044, y - 0.033, 0x897968, 0.013);
      }
    },
  };
}
