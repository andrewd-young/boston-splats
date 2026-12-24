import { bevel, type Court } from "../generation/forecourt.ts";
import { frame, finish, type Batch } from "../render/geometry.ts";
import { shopName, retailPrint, printUV } from "../render/signs.ts";

// A shop extension has three glazed faces and a folded metal roof returning to the brick.
export function displayBay(
  batch: Batch,
  f: ReturnType<typeof frame>,
  bay: Court,
  tenant: number,
  height: number,
  near: boolean,
  panes?: Batch,
) {
  const { l, r, front, tall } = bay,
    cut = bevel(l, r);
  const iron = [0x202126, 0x2f3037, 0x1f2d32, 0x302b28][tenant % 4],
    brass = 0xb48a54;
  const eave = height * (tall ? 2 : 1) - 0.56;
  const head = tall ? height - 0.45 : eave;
  const edge = [
    [l, 0.08],
    [l + cut, front],
    [r - cut, front],
    [r, 0.08],
  ];
  const pts = edge.map(([u, d]) => f.at(u, eave, d));
  const ridge = edge.map(([u]) =>
    f.at(Math.max(l + cut, Math.min(r - cut, u)), eave + 0.49, 0.035),
  );
  for (let i = 0; i < 3; i++) {
    const a = pts[i],
      b = pts[i + 1];
    const { box, face, at, length: w } = frame(batch, [a[0], -a[2]], [b[0], -b[2]]);
    batch.quad(a, b, ridge[i + 1], ridge[i], tenant % 2 ? 0x654540 : 0x393438, finish.metal);
    box(0, w, 0, 0.33, -0.12, 0.06, iron, finish.metal);
    const start = batch.courses.length;
    box(0, w, head - 0.45, head, -0.13, 0.055, iron, finish.metal);
    if (i === 1) shopName(batch, start, tenant, w);
    if (tall) {
      face(0, w, head, eave - 0.36, -0.03, 0x40474b, finish.glass);
      box(0, w, eave - 0.36, eave, -0.13, 0.055, iron, finish.metal);
    }
    if (near && panes) {
      panes.quad(
        at(0, 0.33, 0),
        at(w, 0.33, 0),
        at(w, head - 0.45, 0),
        at(0, head - 0.45, 0),
        0xffffff,
      );
      if (i === 1) {
        const x = w * (tenant % 2 ? 0.26 : 0.74),
          hw = Math.min(0.42, w * 0.2);
        if (tenant % 3) {
          face(x - hw, x + hw, 0.58, Math.min(1.91, head - 0.53), -0.14, 0xffffff, 14);
          printUV(batch, retailPrint(tenant));
        }
        box(0, w, 0.25, 0.34, -front, 0.02, 0xa48668, finish.wood);
        box(0.1, w - 0.1, head - 0.52, head - 0.46, -0.21, -0.1, 0xffdea5, finish.display);
      }
    } else face(0, w, 0.33, head - 0.45, 0, 0x343c43, finish.glass);
    const divisions = Math.ceil(w / 1.85);
    for (let k = 0; k <= divisions; k++) {
      const u = (w * k) / divisions;
      box(u - 0.036, u + 0.036, 0.31, eave - 0.36, -0.06, 0.04, iron, finish.metal);
    }
    if (!near) continue;
    for (const y of [0.33, head - 0.45, head, ...(tall ? [eave - 0.36, eave] : [])]) {
      box(0, w, y - 0.038, y + 0.027, -0.05, 0.098, iron, finish.metal);
      box(0, w, y - 0.01, y + 0.008, 0.096, 0.105, brass, finish.metal);
    }
    if (tall) box(0, w, eave - 0.88, eave - 0.81, -0.05, 0.042, iron, finish.metal);
    for (let u = 0.12; u < w - 0.08; u += 0.24)
      box(u - 0.039, u + 0.039, eave - 0.16, eave - 0.06, 0.05, 0.09, iron, finish.metal);
  }
  if (near)
    for (let x = l + cut + 0.15; x < r - cut; x += 0.43) {
      const seam = (u: number, d: number, y: number) => f.at(u, y + 0.018, d);
      batch.quad(
        seam(x, front, eave),
        seam(x + 0.025, front, eave),
        seam(x + 0.025, 0.035, eave + 0.49),
        seam(x, 0.035, eave + 0.49),
        iron,
        finish.metal,
      );
    }
}
