import * as T from "three";
import type { District } from "../generation/district.ts";

// Ground occlusion in a local 128 m square. Broad sky loss and tight contact
// share one texture, refreshed only when the resident street changes.
export function contact(map: District) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  const center = new T.Vector2();
  return {
    texture,
    center,
    bake(x: number, z: number) {
      center.set(x, z);
      ctx.setTransform(8, 0, 0, 8, 512 - 8 * x, 512 - 8 * z);
      ctx.fillStyle = "white";
      ctx.fillRect(x - 64, z - 64, 128, 128);
      const path = new Path2D();
      for (const { a, b, base } of map.walls) {
        if (
          base ||
          Math.min(a[0], b[0]) > x + 68 ||
          Math.max(a[0], b[0]) < x - 68 ||
          Math.min(a[1], b[1]) > z + 68 ||
          Math.max(a[1], b[1]) < z - 68
        )
          continue;
        path.moveTo(...a);
        path.lineTo(...b);
      }
      ctx.lineCap = "round";
      for (const [width, opacity] of [
        [5, 0.05],
        [2, 0.09],
        [0.9, 0.14],
        [0.36, 0.23],
      ]) {
        ctx.strokeStyle = "rgba(0,0,0," + opacity + ")";
        ctx.lineWidth = width;
        ctx.stroke(path);
      }
      for (const site of map.sites) {
        if (Math.abs(site.x - x) > 68 || Math.abs(site.z - z) > 68) continue;
        if (site.kind === "tree") {
          const r = site.lawn ? site.radius * 0.78 : 1.55;
          const falloff = ctx.createRadialGradient(site.x, site.z, 0, site.x, site.z, r);
          falloff.addColorStop(0, "rgba(0,0,0,.84)");
          falloff.addColorStop(0.19, "rgba(0,0,0,.48)");
          falloff.addColorStop(0.48, "rgba(0,0,0,.19)");
          falloff.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = falloff;
          ctx.fillRect(site.x - r, site.z - r, 2 * r, 2 * r);
          continue;
        }
        const car = site.kind === "car";
        const w = site.kind === "bench" ? 0.34 : car ? 0.87 : site.kind === "planter" ? 0.64 : 0.22,
          h = site.kind === "bench" ? 0.93 : car ? 2.15 : w;
        ctx.save();
        ctx.translate(site.x, site.z);
        ctx.rotate(car ? (site.angle ?? 0) : -(site.angle ?? 0));
        for (const [r, opacity] of [
          [0.53, 0.075],
          [0.27, 0.13],
          [0.1, 0.29],
          [0, 0.58],
        ]) {
          ctx.fillStyle = "rgba(0,0,0," + opacity + ")";
          ctx.fillRect(-w - r, -h - r, 2 * (w + r), 2 * (h + r));
        }
        ctx.restore();
      }
      texture.needsUpdate = true;
    },
  };
}
