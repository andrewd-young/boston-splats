import { gridSize, skylight, planeSize, encodeProbes } from "./skylight.ts";
import { carDimensions } from "../streets/parking.ts";
import * as T from "three";
import type { District } from "../generation/district.ts";

// Refresh the coarse skylight probes and fine contact map together when the
// resident street changes.
export function contact(map: District) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const center = new T.Vector2();
  const field = new Float32Array(2 * planeSize);
  const bytes = new Uint8Array(field.length);
  const sky = new T.DataTexture(bytes, gridSize, 2 * gridSize);
  sky.minFilter = sky.magFilter = T.LinearFilter;
  const bounds = new T.Vector3(0, 0, gridSize * 2);
  return {
    sky,
    bounds,
    texture,
    center,
    bake(x: number, z: number) {
      const [left, bottom] = skylight(map.walls, map.sites, x, z, field);
      bounds.set(left, bottom, gridSize * 2);
      encodeProbes(field, bytes);
      sky.needsUpdate = true;
      // Re-captures must rasterize a wheel or railing at the same subpixel phase.
      x = Math.round(x * 8) / 8;
      z = Math.round(z * 8) / 8;
      center.set(x, z);
      ctx.setTransform(8, 0, 0, 8, 512 - 8 * x, 512 - 8 * z);
      ctx.fillStyle = "red";
      ctx.fillRect(x - 64, z - 64, 128, 128);
      const path = new Path2D();
      for (const { a, b, base, courts } of map.walls) {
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
        if (!courts) continue;
        const dx = b[0] - a[0],
          dz = b[1] - a[1],
          len = Math.hypot(dx, dz);
        for (const { l, r, front, back, kind } of courts) {
          ctx.save();
          ctx.transform(dx / len, dz / len, dz / len, -dx / len, ...a);
          for (const [spread, opacity] of [
            [0.38, 0.07],
            [0.17, 0.18],
            [0.045, 0.34],
          ]) {
            ctx.fillStyle = "rgba(0,0,0," + opacity + ")";
            const depth = front - back + spread * 2;
            if (kind === "bed") ctx.fillRect(l - spread, back - spread, r - l + spread * 2, depth);
            else
              for (const edge of [l, r - 0.16])
                ctx.fillRect(edge - spread, back - spread, 0.16 + spread * 2, depth);
          }
          ctx.restore();
        }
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
        const car = site.kind === "car" ? carDimensions(site.x, site.z) : undefined;
        const w =
            site.kind === "bench"
              ? 0.34
              : car
                ? car.width * 0.46
                : site.kind === "planter"
                  ? 0.64
                  : 0.22,
          h = site.kind === "bench" ? 0.93 : car ? car.length * 0.46 : w;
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
        if (car) {
          ctx.fillStyle = "rgba(0,0,0,.84)";
          for (const side of [-1, 1])
            for (const axle of [-1, 1])
              ctx.fillRect(
                side * (car.width / 2 - 0.128) - 0.14,
                (axle * car.wheelbase) / 2 - 0.045 - 0.17,
                0.28,
                0.34,
              );
        }
        ctx.restore();
      }
      // Green stores incident lamplight independently of red occlusion.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const site of map.sites) {
        if (
          (site.kind !== "lamp" && site.kind !== "globe") ||
          Math.abs(site.x - x) > 72 ||
          Math.abs(site.z - z) > 72
        )
          continue;
        const r = site.kind === "lamp" ? 8 : 6;
        const g = ctx.createRadialGradient(site.x, site.z, 0, site.x, site.z, r);
        g.addColorStop(0, "#00ff00");
        g.addColorStop(0.4, "#007600");
        g.addColorStop(0.73, "#002400");
        g.addColorStop(1, "#000000");
        ctx.fillStyle = g;
        ctx.fillRect(site.x - r, site.z - r, 2 * r, 2 * r);
      }
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}
