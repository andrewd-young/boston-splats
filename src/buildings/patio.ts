import { patioPlan, terraceSteps, tread, type Court } from "../generation/forecourt.ts";
import { random, type Wall } from "../generation/geography.ts";
import { finish as f, type Batch, type frame } from "../render/geometry.ts";
import { Model, type Instances } from "../render/model.ts";
import { printUV } from "../render/signs.ts";
import { cultivars, hedge } from "../vegetation/garden.ts";
import { railing } from "./court.ts";

const iron = 0x252725,
  brass = 0xbd924b;
type Frame = ReturnType<typeof frame>;

// One reusable table and its chairs, with the centre clear for a parasol.
function seating(kind: "cane" | "wood" | "metal", four: boolean) {
  return () => {
    const m = new Model(),
      cane = kind === "cane",
      metal = kind === "metal";
    const rim = cane ? 0xad7949 : iron,
      seat = cane ? 0xe7c68b : metal ? 0x466158 : 0x934629;
    m.cylinder([0, 0.03, 0], 0.225, 0.056, iron);
    m.cylinder([0, 0.38, 0], 0.042, 0.71, iron);
    const top = metal ? 0xe6e1d4 : cane ? 0x72442a : 0xc49459;
    if (four) m.block([0, 0.74, 0], [0.76, 0.053, 1.07], 0.017, top, f.wood);
    else
      m.turn(
        [0, 0, 0],
        [
          [0, 0.71],
          [0.371, 0.71],
          [0.387, 0.719],
          [0.387, 0.757],
          [0.376, 0.767],
          [0, 0.767],
        ],
        top,
        metal ? f.granite : f.wood,
        undefined,
        32,
      );
    for (const sign of [-1, 1])
      for (const d of four ? [-0.264, 0.264] : [0]) {
        const x = sign * 0.62;
        for (const s of [-1, 1]) {
          const z = d + s * 0.175;
          m.cylinder([x - sign * 0.15, 0.22, z], 0.016, 0.44, rim, undefined, 7);
          m.cylinder([x + sign * 0.165, 0.422, z], 0.017, 0.844, rim, undefined, 7);
        }
        m.block(
          [x, 0.444, d],
          [0.415, 0.044, 0.416],
          0.016,
          seat,
          cane ? f.canvas : metal ? f.metal : f.wood,
        );
        if (cane) {
          // Wrap the woven panel around the back of the seat.
          const back = (u: number, v: number): [number, number, number] => {
            const t = 2 * u - 1;
            return [
              x + sign * (0.155 + 0.069 * (1 - t * t) + 0.018 * v),
              0.576 + v * (0.298 - 0.06 * t * t),
              d + 0.175 * t,
            ];
          };
          m.patch(10, 4, back, seat, f.canvas);
          for (const v of [0, 1])
            m.tube(
              [0, 0.25, 0.5, 0.75, 1].map((u) => back(u, v)),
              0.013,
              rim,
            );
        } else
          for (const y of [0.655, 0.78])
            m.block(
              [x + sign * 0.16, y, d],
              [0.034, 0.08, 0.405],
              0.012,
              seat,
              metal ? f.metal : f.wood,
            );
        m.turn(
          [sign * 0.231, 0.767, d],
          [
            [0, 0],
            [0.075, 0],
            [0.11, 0.021],
            [0.107, 0.026],
            [0.068, 0.011],
            [0, 0.011],
          ],
          0xf6eedb,
          f.enamel,
          undefined,
          24,
        );
        m.block(
          [sign * 0.234, 0.793, d],
          [0.122, 0.016, 0.061],
          0.006,
          cane ? 0xeee9d9 : 0x923e30,
          f.canvas,
        );
        m.turn(
          [sign * 0.135, 0.768, d + sign * 0.14],
          [
            [0.029, 0],
            [0.034, 0.095],
            [0.031, 0.1],
            [0.028, 0.013],
          ],
          0x9cbdc1,
          f.glass,
          undefined,
          16,
        );
      }
    m.turn(
      [0, 0.767, 0.125],
      [
        [0.038, 0],
        [0.044, 0.075],
        [0.018, 0.11],
        [0.019, 0.14],
      ],
      0x39634f,
      f.enamel,
      undefined,
      16,
    );
    m.cylinder([0, 0.944, 0.125], 0.004, 0.103, 0x556731);
    m.cylinder([0, 0.996, 0.125], 0.037, 0.038, 0xf6ad43);
    return m.build();
  };
}
export const chairs = {
  cane: [seating("cane", false), seating("cane", true)],
  wood: [seating("wood", false), seating("wood", true)],
  metal: [seating("metal", false), seating("metal", true)],
};

export function parasol(
  batch: Batch,
  { at, box }: Frame,
  x: number,
  y: number,
  z: number,
  r: number,
  color: number,
  near: boolean,
) {
  const folded = r === 0;
  box(x - 0.019, x + 0.019, y + 0.76, y + 2.87, z - 0.019, z + 0.019, 0x735034, f.wood);
  box(x - 0.037, x + 0.037, y + 2.8, y + 2.9, z - 0.037, z + 0.037, brass, f.metal);
  const point = (i: number, radius: number, h: number) =>
    at(x + radius * Math.cos((i * Math.PI) / 4), y + h, z + radius * Math.sin((i * Math.PI) / 4));
  // Eight ribs hold the corners. Let the canvas bow between them,
  // gathering into pleats below the fastening when the umbrella is shut.
  const segments = near ? 4 : 1,
    rings = near ? 4 : 1;
  function cloth(i: number, t: number) {
    const fold = Math.sin((Math.PI * (i % segments)) / segments);
    const radius = folded
      ? 0.032 + t * 0.137 + 0.041 * Math.sin(Math.PI * t) - 0.044 * fold * t
      : 0.035 + (r - 0.035) * t - 0.057 * fold * t;
    const h = folded
      ? 2.82 - 1.75 * t + 0.058 * fold * t
      : 2.82 - 0.57 * t - 0.092 * Math.sin(t * Math.PI) - 0.052 * fold * t;
    return point(i / segments, radius, h);
  }
  for (let i = 0; i < 8 * segments; i++) {
    for (let j = 0; j < rings; j++) {
      const a = cloth(i, j / rings),
        b = cloth(i + 1, j / rings),
        c = cloth(i + 1, (j + 1) / rings),
        d = cloth(i, (j + 1) / rings);
      batch.quad(a, b, c, d, color, f.canvas);
      if (near && !folded && i % segments === 0)
        batch.quad(a, [a[0], a[1] - 0.018, a[2]], [d[0], d[1] - 0.018, d[2]], d, 0x684332, f.wood);
      if (j === rings - 1) {
        const hem = folded ? 0.02 : 0.084;
        batch.quad(d, c, [c[0], c[1] - hem, c[2]], [d[0], d[1] - hem, d[2]], color, f.canvas);
      }
    }
    if (folded) {
      const band = (k: number, h: number) => point(k / segments, 0.179, h);
      batch.quad(
        band(i, 1.42),
        band(i + 1, 1.42),
        band(i + 1, 1.51),
        band(i, 1.51),
        0x452325,
        f.canvas,
      );
    }
  }
}

export function patio(batch: Batch, fm: Frame, w: Wall, c: Court, models?: Instances) {
  const { box, at, face } = fm,
    { l, r, front, back, style, gateLeft } = c;
  const garden = style === "garden",
    terrace = style === "terrace",
    brasserie = style === "brasserie";
  const { floor, start, end, left, right, stop, aisle, height } = patioPlan(c);
  const base = Math.max(0.048, floor);
  const seed = w.shop!.tenant,
    rand = random("patio" + w.id + w.a.join());
  const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
  box(l, r, Math.min(-0.08, floor - 0.13), floor, back, front, 0xa97759, f.pavers);
  const edge = front - 0.07;
  if (terrace) {
    box(l, r, floor, base, back, back + 0.1, 0x9c7967, f.brick);
    for (const u of [l, r - 0.1]) box(u, u + 0.1, floor, base, back, front, 0x937363, f.granite);
    for (let i = 0; i < terraceSteps - 1; i++) {
      const d = front - i * tread,
        h = height(i * tread + 0.1);
      box(start, end, floor, h, d - tread, d, 0xb5a390, f.granite);
      box(start, end, h - 0.038, h, d - tread - 0.02, d - tread, 0xd4c7af, f.granite);
    }
  }
  for (const [a, b] of [
    [l, start],
    [end, r],
  ]) {
    if (terrace) box(a, b, floor, base, front - 0.1, front, 0x9c7967, f.brick);
    if (models && b - a > 0.14) railing(fm, a + 0.035, b - 0.035, edge, base);
    else if (!models) box(a, b, base + 0.67, base + 0.79, front - 0.08, front, iron, f.metal);
  }
  const columns = Math.max(1, Math.floor((right - left - 0.14) / 1.93)),
    pitch = (right - left - 0.14) / columns;
  const narrow = right - left < 1.86;
  const limit = aisle ? front - (garden ? 0.52 : 0.31) : stop;
  // On shallow returns give the round tabletop priority over the rear margin.
  const rear = Math.min(back + 0.12, limit - 0.8);
  const available = limit - rear;
  const rows = available >= (narrow ? 3.6 : 2.9) ? 2 : 1,
    depth = available / rows;
  const design = chairs[brasserie || terrace ? "cane" : garden ? "wood" : "metal"];
  const cloth = terrace ? 0x872034 : [0xe26722, 0xc63324, 0xe9ba6c, 0xdd6123][seed % 4];
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const x = left + 0.07 + (i + 0.5) * pitch,
        d = rear + (j + 0.5) * depth;
      const four = !narrow && depth > 1.39 && rand() < 0.68;
      models?.place(
        design[Number(four)],
        at(x, floor, d),
        narrow ? yaw + Math.PI / 2 : yaw,
        0xffffff,
        narrow && depth < 1.74 ? [depth / 1.74, 1, 1] : undefined,
      );
      if ((garden || terrace) && j === rows - 1) {
        const radius = Math.min(1.39, pitch * 0.49, d - 0.28, front - d - 0.07);
        const folded =
          radius < 0.78 || (terrace && (w.style?.patioStyle === "terrace" || rand() < 0.38));
        parasol(batch, fm, x, floor, d, folded ? 0 : radius, cloth, !!models);
      }
    }
  const railL = gateLeft ? end : l,
    railR = gateLeft ? r : start;
  if (!models) {
    if (garden) box(railL, railR, base, base + 1.02, front - 0.47, front - 0.08, 0x43622b);
    return;
  }
  for (const u of [l + 0.045, r - 0.045]) railing(fm, back, edge, u, base, true);
  for (const u of [start, end]) {
    box(u - 0.036, u + 0.036, base, base + 0.94, edge - 0.04, edge + 0.04, iron, f.metal);
    box(
      u - 0.052,
      u + 0.052,
      base + 0.91,
      base + 0.952,
      edge - 0.055,
      edge + 0.055,
      brass,
      f.metal,
    );
  }
  if (railR - railL < 0.83) return;
  const menu = gateLeft ? railL + 0.32 : railR - 0.32;
  const top = base + (terrace ? 1.55 : 1.39);
  for (const x of [menu - 0.17, menu + 0.17])
    box(x - 0.018, x + 0.018, base, top - 0.15, edge - 0.11, edge - 0.06, iron, f.metal);
  box(menu - 0.235, menu + 0.235, top - 0.64, top, edge - 0.14, edge - 0.025, 0x493329, f.wood);
  face(menu - 0.201, menu + 0.201, top - 0.61, top - 0.035, edge - 0.02, 0xffffff, 14);
  printUV(batch, 3, terrace || brasserie);
  box(menu - 0.22, menu + 0.22, top - 0.035, top, edge - 0.025, edge + 0.011, brass, f.metal);
  const planterLeft = railL + (gateLeft ? 0.8 : 0.12),
    planterRight = railR - (gateLeft ? 0.12 : 0.8);
  if (planterRight - planterLeft < 0.42) return;
  if (garden) {
    box(planterLeft, planterRight, base, base + 0.32, edge - 0.44, edge - 0.035, 0x393930, f.metal);
    const n = Math.ceil((planterRight - planterLeft) / 0.55),
      step = (planterRight - planterLeft) / n;
    for (let i = 0; i < n; i++)
      models.place(
        hedge,
        at(planterLeft + (i + 0.5) * step, base + 0.28, edge - 0.24),
        yaw,
        0xeafa9c,
        [step / 0.55, 1.14 + rand() * 0.12, 0.78],
      );
  } else {
    const count = Math.max(1, Math.floor((planterRight - planterLeft) / 1.13));
    for (let i = 0; i < count; i++) {
      if (brasserie && i % 2) continue;
      const x = planterLeft + ((i + 0.5) * (planterRight - planterLeft)) / count,
        half = Math.min(0.59, ((planterRight - planterLeft) / count) * 0.46);
      const y = base + (terrace ? 0.47 : 0.32);
      box(
        x - half,
        x + half,
        y - 0.21,
        y,
        edge - 0.235,
        edge + 0.015,
        terrace ? 0x956330 : 0x343b38,
        f.metal,
      );
      box(
        x - half - 0.018,
        x + half + 0.018,
        y - 0.03,
        y + 0.01,
        edge - 0.25,
        edge + 0.02,
        iron,
        f.metal,
      );
      for (const side of [-1, 1])
        box(
          x + side * half * 0.72 - 0.018,
          x + side * half * 0.72 + 0.018,
          y - 0.22,
          base + 0.62,
          edge - 0.038,
          edge + 0.04,
          iron,
          f.metal,
        );
      for (let k = -2; k <= 2; k++)
        models.place(
          cultivars[terrace ? 3 : seed % cultivars.length],
          at(x + k * half * 0.37, y, edge - 0.12),
          yaw + k,
          0xffffff,
          [0.52, 0.78, 0.52],
        );
    }
  }
}
