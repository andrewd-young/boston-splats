import { arch, hip, type Face } from "../../buildings/masonry.ts";
import { xyz } from "../../generation/geography.ts";
import type { Landmark, LandmarkSite } from "../../generation/neighborhood.ts";
import { finish, frame, type Batch } from "../../render/geometry.ts";

const slate = 0x454248,
  sandstone = 0x956955,
  coping = 0xb8987b;

// Two arcs meeting at the crown, with recessed glass and alternating voussoirs.
function lancet(b: Batch, f: Face, x: number, y: number, spring: number, r: number) {
  const { at, face, box } = f;
  const trim = Math.min(0.2, r * 0.22);
  face(x - r, x + r, y, spring, 0.043, 0x34465a, finish.leaded);
  box(x - r - trim, x + r + trim, y - 0.17, y, 0, 0.34, coping, finish.litTrim);
  for (const s of [-1, 1]) {
    const u = x + s * (r + trim / 2);
    box(u - trim / 2, u + trim / 2, y, spring, 0, 0.27, sandstone, finish.litTrim);
    const p = (i: number, w: number, d: number) => {
      const a = (i * Math.PI) / 24;
      return at(x + s * w * (2 * Math.cos(a) - 1), spring + 2 * w * Math.sin(a), d);
    };
    for (let i = 0; i < 8; i++) {
      const a = p(i, r, 0.043),
        c = p(i + 1, r, 0.043);
      b.quad(a, c, at(x, spring, 0.043), at(x, spring, 0.043), 0x34465a, finish.leaded);
      b.quad(a, c, p(i + 1, r, 0.27), p(i, r, 0.27), 0x443835);
      b.quad(
        p(i, r, 0.27),
        p(i + 1, r, 0.27),
        p(i + 1, r + trim, 0.27),
        p(i, r + trim, 0.27),
        i % 3 ? sandstone : coping,
        finish.litTrim,
      );
      b.quad(
        p(i, r + trim, 0.27),
        p(i + 1, r + trim, 0.27),
        p(i + 1, r + trim, 0),
        p(i, r + trim, 0),
        sandstone,
      );
    }
  }
  if (r > 0.52) box(x - 0.046, x + 0.046, y, spring + r * 1.73, 0.05, 0.15, coping, finish.litTrim);
}

function gable(b: Batch, f: Face, y: number, rise: number, depth: number) {
  const { length: w, at } = f;
  const peak = at(w / 2, y + rise, 0);
  b.quad(at(0, y, 0), at(w, y, 0), peak, peak, 0x967f70, finish.conglomerate);
  for (const x of [0, w]) {
    b.quad(at(x, y, 0), peak, at(w / 2, y + rise, -depth), at(x, y, -depth), slate, finish.shingle);
    b.quad(
      at(x, y, 0.2),
      at(w / 2, y + rise, 0.2),
      at(w / 2, y + rise - 0.28, 0.2),
      at(x, y - 0.28, 0.2),
      coping,
      finish.litTrim,
    );
  }
  const cy = y + rise * 0.29,
    r = Math.min(w * 0.134, rise * 0.31);
  const p = (i: number, t: number, d: number) =>
    at(w / 2 + r * t * Math.cos((i * Math.PI) / 24), cy + r * t * Math.sin((i * Math.PI) / 24), d);
  for (let i = 0; i < 48; i++) {
    b.quad(p(i, 1, 0.05), p(i + 1, 1, 0.05), p(0, 0, 0.05), p(0, 0, 0.05), 0x523947, finish.leaded);
    for (const radius of [0.29, 0.93])
      b.quad(
        p(i, radius, 0.19),
        p(i + 1, radius, 0.19),
        p(i + 1, radius + 0.11, 0.19),
        p(i, radius + 0.11, 0.19),
        coping,
        finish.litTrim,
      );
    if (i % 4 === 0)
      b.quad(p(i, 0.32, 0.16), p(i + 0.5, 0.32, 0.16), p(i + 0.21, 1, 0.16), p(i, 1, 0.16), coping);
  }
  f.box(w / 2 - 0.07, w / 2 + 0.07, y + rise - 0.1, y + rise + 1.25, -0.07, 0.07, sandstone);
  f.box(w / 2 - 0.42, w / 2 + 0.42, y + rise + 0.77, y + rise + 0.9, -0.07, 0.07, sandstone);
}

function spire(b: Batch, x: number, z: number, r: number, y: number, top: number) {
  const p = (i: number, w: number, h: number) =>
    xyz(
      x + w * Math.sin(((i + 0.5) * Math.PI) / 4),
      h,
      z + w * Math.cos(((i + 0.5) * Math.PI) / 4),
    );
  for (let i = 0; i < 8; i++) {
    b.quad(
      p(i, r, y),
      p(i + 1, r, y),
      p(i + 1, 0.045, top),
      p(i, 0.045, top),
      slate,
      finish.shingle,
    );
    b.quad(
      p(i, r + 0.05, y),
      p(i + 0.055, r + 0.05, y),
      p(i + 0.055, 0.055, top),
      p(i, 0.055, top),
      sandstone,
    );
  }
}

function church(b: Batch, { lots }: LandmarkSite, covenant: boolean) {
  const stone = covenant ? 0x958477 : 0x877062;
  for (const { ring, top } of lots) {
    const tower = covenant && top > 40;
    b.cap([ring], top, slate);
    ring.forEach((a, i) => {
      const end = ring[(i + 1) % ring.length],
        f = frame(b, a, end),
        { length: w, box, face } = f;
      face(0, w, -0.45, top, 0, stone, finish.conglomerate);
      if (w < 2.4) return;
      box(0, w, top - 0.47, top - 0.22, 0, 0.19, sandstone, finish.litTrim);
      if (tower) {
        if (w < 5) return;
        for (const y of [9, 20, 30, 39.5])
          box(-0.1, w + 0.1, y, y + 0.36, 0, 0.34, coping, finish.litTrim);
        for (const x of [0.42, w - 0.42])
          box(x - 0.34, x + 0.34, 0, top + 0.55, 0, 0.52, stone, finish.conglomerate);
        if (end[1] - a[1] > 6) arch(b, f, w / 2, 0, 3.1, 1.61, sandstone, coping, true);
        else lancet(b, f, w / 2, 2, 5, 1.13);
        for (const y of [11, 22]) lancet(b, f, w / 2, y, y + 4.2, 1.42);
        for (const s of [-1, 1]) lancet(b, f, w / 2 + s * w * 0.15, 31.4, 36.9, 0.86);
        return;
      }
      const street = end[1] - a[1] > 3 && a[0] > -181;
      const berkeley = covenant && a[1] > 320 && a[0] - end[0] > 5;
      // The projecting triple portal owns the full end of the nave.
      if (berkeley && top === 23.1) return;
      if (!street && !berkeley && w < 6) return;
      if (street || berkeley) {
        const main = (!covenant && top === 18.2 && w > 7) || (covenant && top === 23.1);
        const entry =
          main || (!covenant && (top === 5.3 || top === 17.9)) || (covenant && top === 12.6);
        if (entry) arch(b, f, w / 2, 0, 2.9, Math.min(1.55, w * 0.31), sandstone, coping, true);
        if (main || (!covenant && top === 17.9)) gable(b, f, top, w * 0.66, 7);
        for (const x of [0.27, w - 0.27]) {
          box(x - 0.25, x + 0.25, 0, top + 0.58, 0, 0.46, stone, finish.conglomerate);
          for (const h of [1.2, top * 0.53, top + 0.55])
            box(x - 0.3, x + 0.3, h, h + 0.18, 0, 0.54, coping, finish.litTrim);
          const [u, , v] = f.at(x, 0, 0.23);
          spire(b, u, -v, 0.38, top + 0.73, top + 2.1);
        }
        if (top < 7) return;
        const n = Math.max(1, Math.floor(w / 2.7));
        for (let j = 0; j < n; j++) {
          const r = Math.min(1.16, ((w - 1.6) / n) * 0.33);
          lancet(b, f, ((j + 0.5) * w) / n, entry ? 5.42 : 2.1, top - 2 * r - 1.1, r);
        }
      } else {
        const n = Math.floor(w / 3.8);
        for (let j = 0; j < n; j++)
          lancet(b, f, ((j + 0.5) * w) / n, 2.1, Math.min(8, top - 2.65), 0.85);
      }
    });
  }
  if (covenant) {
    spire(b, -179.65, 316.22, 4.04, 41.7, 71.93);
    for (const x of [-183, -176.55])
      for (const z of [312.44, 319.84]) spire(b, x, z, 0.73, 41.7, 48);
    hip(b, -189.9, 299.4, 5.98, 23.15, 23.1, 30.6, slate);
    // Berkeley Street portico faces east across the end of the nave.
    const f = frame(b, [-184, 322.94], [-195.8, 322.94]);
    f.box(0, f.length, -0.28, 23.1, -1.52, 0, stone, finish.conglomerate);
    for (const x of [2.35, 5.9, 9.45]) arch(b, f, x, 0, 3.05, 1.3, sandstone, coping, true);
    for (const x of [3.68, 8.12]) lancet(b, f, x, 6.7, 16.3, 1.8);
    gable(b, f, 23.1, 7.5, 6);
  } else {
    hip(b, -190.7, 436.94, 12.85, 8.1, 18.2, 24, slate);
    hip(b, -177.86, 410.99, 2.88, 2.56, 17.9, 24.3, slate);
  }
}

export const churches: Landmark[] = [
  {
    id: "emmanuel-church",
    name: "Emmanuel Church",
    anchor: [-189.47, 411.18],
    replace: ["B016127"],
    asset: (b, site) => church(b, site, false),
  },
  {
    id: "church-of-the-covenant",
    name: "Church of the Covenant",
    anchor: [-192.95, 305.25],
    replace: ["B016193"],
    viewDistance: 650,
    support(x, z) {
      if (x < -195.8 || x > -184 || z < 321.42 || z > 323.96) return;
      if (z <= 322.94) return null;
      // Keep the recesses open up to the doors, between the stone jambs.
      for (const mid of [-186.35, -189.9, -193.45]) {
        const offset = Math.abs(x - mid);
        if (offset >= 0.95 && offset <= 1.65) return null;
      }
    },
    asset: (b, site) => church(b, site, true),
  },
];
