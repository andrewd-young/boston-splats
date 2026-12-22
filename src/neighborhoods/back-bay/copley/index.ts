import type { Landmark } from "../../../generation/neighborhood.ts";
import { frame, finish } from "../../../render/geometry.ts";
import { trinity } from "./trinity.ts";
import { arch, shell } from "../../../buildings/masonry.ts";
import { plaza } from "./plaza.ts";

const clarendon: Landmark["asset"] = (b, { lots }) => {
  for (const { ring, top } of lots) {
    b.cap([ring], top, 0x38434b);
    ring.forEach((a, i) => {
      const { face, length: w, box } = frame(b, a, ring[(i + 1) % ring.length]);
      face(0, w, -0.4, Math.min(top, 7), 0, 0x25303a, finish.glass);
      if (top > 7) {
        face(0, w, 7, top, 0, 0x355267, finish.curtain);
        box(-0.08, 0.08, 7, top, 0, 0.1, 0x233444, finish.metal);
        box(0, w, 6.62, 7, -0.02, 0.55, 0x323c42, finish.metal);
      }
      for (let u = 0; u < w; u += 2.25)
        box(u, u + 0.14, 0, Math.min(top, 7), 0, 0.15, 0x596068, finish.metal);
    });
  }
};
const steps = Array.from({ length: 8 }, (_, i) => ({
  edge: -64 - i * 0.5,
  height: (i + 1) * 0.15,
}));
const library: Landmark["asset"] = (b, { lots }) => {
  const limestone = 0xd6c6ad;
  for (const lot of lots)
    shell(b, lot, limestone, (f, i) => {
      const w = f.length;
      if (w < 8 || lot.top < 20) return;
      const front = lot.ring[i][1] > -70 && w > 60;
      const n = front ? 13 : Math.floor(w / 5.2);
      for (const y of [1.2, 6.8, 7.52, 19.1, 21.7, 22.4, 23.46])
        f.box(-0.18, w + 0.18, y, y + 0.3, 0, y > 22 ? 0.85 : 0.32, limestone, finish.litTrim);
      for (let u = 0.35; u < w; u += 0.7) f.box(u, u + 0.32, 22.76, 23.32, 0.01, 0.61, 0xb5a58f);
      if (front) {
        for (let k = 1; k < 14; k++) f.face(0, w, k * 0.49, k * 0.49 + 0.04, 0.025, 0x8d7968);
        for (let k = 0; k < 13; k++) {
          const u = (w * (k + 0.5)) / 13;
          f.box(u - 1.55, u + 1.55, 20.05, 20.96, 0.02, 0.14, 0xb6a488, finish.litTrim);
        }
      }
      for (let j = 0; j < n; j++) {
        const u = (w * (j + 0.5)) / n;
        arch(b, f, u, 8.35, 16.3, 1.86, 0xb79d82, limestone, false, finish.readingRoom);
        if (front && Math.abs(j - 6) <= 1)
          arch(b, f, u, 1.2, 4.47, 1.78, 0xa59078, limestone, true);
        else {
          f.face(u - 1.28, u + 1.28, 2, 5, 0.05, 0x302f2e, finish.readingRoom);
          for (let k = -4; k <= 4; k++)
            f.face(u + k * 0.28 - 0.04, u + k * 0.28 + 0.04, 2, 5, 0.1, 0x796c59);
          f.box(u - 1.5, u + 1.5, 5, 5.55, 0, 0.24, 0xb8a58d);
        }
      }
    });
  const { box } = frame(b, [0, 0], [1, 0]);
  for (const { edge, height } of steps)
    box(-25, -2, 0, height, -edge, 70, 0xb5a99a, finish.litTrim);
};
export const copley: Landmark[] = [
  {
    id: "trinity",
    name: "Trinity Church",
    anchor: [-0.6, 100],
    replace: ["B014369"],
    asset: trinity,
  },
  {
    id: "clarendon",
    name: "200 Clarendon",
    anchor: [80, 100],
    replace: ["B014387"],
    asset: clarendon,
  },
  {
    id: "library",
    name: "Boston Public Library",
    anchor: [-14, -112],
    replace: ["B014353"],
    // Two detached low roofprints on the Boylston sidewalk.
    omitPart: ({ top, ring }) => top < 5 && ring.every(([x]) => x < -50),
    asset: library,
    support: (x, z) =>
      x >= -25 && x <= -2 && z >= -70 ? steps.findLast((s) => z <= s.edge)?.height : undefined,
  },
  plaza,
];
