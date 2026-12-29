import { bevel } from "../generation/forecourt.ts";
import { gridSize, skylight, planeSize, encodeProbes } from "./skylight.ts";
import { carDimensions } from "../streets/parking.ts";
import * as T from "three";
import type { District } from "../generation/district.ts";

// Refresh the coarse skylight probes and fine contact map together when the
// resident street changes.
export function contact(map: District) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d")!;
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const center = new T.Vector2();
  function beginPlane(top: number, color: string) {
    const { x, y: z } = center;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, 1024, 1024);
    ctx.clip();
    ctx.setTransform(8, 0, 0, 8, 512 - 8 * x, top + 512 - 8 * z);
    ctx.fillStyle = color;
    ctx.fillRect(x - 64, z - 64, 128, 128);
  }

  let field = new Float32Array(2 * planeSize);
  const previous = { field: new Float32Array(2 * planeSize), left: Infinity, bottom: Infinity };
  const bytes = new Uint8Array(field.length);
  const sky = new T.DataTexture(bytes, gridSize, 2 * gridSize);
  sky.minFilter = sky.magFilter = T.LinearFilter;
  const bounds = new T.Vector3(0, 0, gridSize * 2);
  // These outlines are static. Rasterize only on the existing contact refresh.
  function outline(polygons: District["grass"]) {
    const edges = new Path2D();
    for (const polygon of polygons)
      for (const ring of polygon) {
        edges.moveTo(...ring[0]);
        for (let i = 1; i < ring.length; i++) edges.lineTo(...ring[i]);
        edges.closePath();
      }
    return edges;
  }
  const lawns = outline(map.grass);
  const drives = outline(map.parking);
  const edges = new Path2D(lawns);
  const gravel = outline(map.walkMaterials.gravel);
  const packed = outline(map.walkMaterials.packed);
  const loose = new Path2D(gravel);
  loose.addPath(packed);
  for (const pitch of map.pitches)
    for (const run of pitch.runs) {
      edges.moveTo(...run.a);
      edges.lineTo(...run.b);
    }
  for (const site of map.sites) {
    const { kind, x, z, angle = 0, radius } = site;
    if (kind === "border") {
      const depth = site.borderDepth ?? 2;
      const bed = new Path2D();
      bed.rect(-radius, -depth / 2, 2 * radius, depth);
      edges.addPath(bed, new DOMMatrix().translate(x, z).rotate((angle * 180) / Math.PI));
    } else if (
      kind === "fence" ||
      kind === "yardFence" ||
      kind === "lotWall" ||
      kind === "stockade"
    ) {
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      const l = kind === "stockade" ? -1 : 0,
        r = kind === "stockade" ? 1 : radius;
      edges.moveTo(x + l * dx, z + l * dz);
      edges.lineTo(x + r * dx, z + r * dz);
    }
  }
  for (const { a, b, courts } of map.walls) {
    if (!courts) continue;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz);
    const local = new Path2D();
    for (const { l, r, front, back, kind } of courts)
      if (kind === "bed") local.rect(l, back, r - l, front - back);
      else if (kind === "display") {
        const cut = bevel(l, r);
        local.moveTo(l, 0.08);
        local.lineTo(l + cut, front);
        local.lineTo(r - cut, front);
        local.lineTo(r, 0.08);
      } else
        for (const u of [l, r]) {
          local.moveTo(u, back);
          local.lineTo(u, front);
        }
    edges.addPath(local, new DOMMatrix([dx / len, dz / len, dz / len, -dx / len, ...a]));
  }
  return {
    sky,
    bounds,
    texture,
    center,
    bake(x: number, z: number) {
      const [left, bottom] = skylight(map.walls, map.sites, x, z, field, previous);
      bounds.set(left, bottom, gridSize * 2);
      encodeProbes(field, bytes);
      previous.left = left;
      previous.bottom = bottom;
      const spare = previous.field;
      previous.field = field;
      field = spare;
      sky.needsUpdate = true;
      // Re-captures must rasterize a wheel or railing at the same subpixel phase.
      x = Math.round(x * 8) / 8;
      z = Math.round(z * 8) / 8;
      center.set(x, z);
      beginPlane(0, "red");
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
          if (kind === "display") continue;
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
        if (
          site.kind === "stall" ||
          site.kind === "yardFence" ||
          site.kind === "lotWall" ||
          site.kind === "warning" ||
          site.kind === "border" ||
          site.kind === "fence" ||
          site.kind === "stockade"
        )
          continue;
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
            site.footprint?.[0] ??
            (site.kind === "bench"
              ? 0.34
              : car
                ? car.width * 0.46
                : site.kind === "planter"
                  ? 0.64
                  : 0.22),
          h = site.footprint?.[1] ?? (site.kind === "bench" ? 0.93 : car ? car.length * 0.46 : w);
        ctx.save();
        ctx.translate(site.x, site.z);
        ctx.rotate(car || site.footprint ? (site.angle ?? 0) : -(site.angle ?? 0));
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
      // Where the two loose finishes touch, let packed earth show
      // through the gravel before the stronger blue values reach turf.
      ctx.save();
      ctx.clip(gravel, "evenodd");
      ctx.strokeStyle = "rgba(0,0,255,.1)";
      ctx.lineJoin = "round";
      for (const width of [1.3, 0.83, 0.46]) {
        ctx.lineWidth = width;
        ctx.stroke(packed);
      }
      ctx.restore();
      // Extend the soil gradient into loose paths only where they meet lawn.
      ctx.save();
      ctx.clip(loose, "evenodd");
      ctx.lineJoin = "round";
      for (const width of [1.5, 1, 0.55]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = "rgba(0,0,255,.13)";
        ctx.stroke(lawns);
      }
      ctx.restore();
      // Blue is soil contact, separate from vehicle shadows and lamp pools.
      for (const [width, weight] of [
        [0.56, 0.19],
        [0.22, 0.4],
        [0.09, 0.48],
      ]) {
        ctx.strokeStyle = "rgba(0,0,255," + weight + ")";
        ctx.lineWidth = width;
        ctx.stroke(edges);
      }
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
      ctx.restore();
      // The lower plane shares the contact map's texel phase. Keep actual
      // material boundaries separate from fence and planter shadows.
      beginPlane(1024, "black");
      // Blue crosses 50% at the lot boundary. Temper the fill toward
      // mid-blue in two steps to give both meshes a shared signed distance.
      ctx.fillStyle = "blue";
      ctx.fill(drives, "evenodd");
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0,0,128,.3)";
      ctx.lineWidth = 0.5;
      ctx.stroke(drives);
      ctx.strokeStyle = "rgba(0,0,128,.56)";
      ctx.lineWidth = 0.25;
      ctx.stroke(drives);
      ctx.globalCompositeOperation = "lighter";
      for (const width of [0.16, 0.36, 0.68, 1.08]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = "#400000";
        ctx.stroke(lawns);
        ctx.strokeStyle = "#004000";
        ctx.stroke(loose);
      }
      ctx.restore();
      texture.needsUpdate = true;
    },
  };
}
