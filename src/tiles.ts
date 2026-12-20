import { partition, drawVisible, type Camera } from "./visibility.ts";
import { SPLAT_BYTES, type District } from "./world.ts";

// The static buffer also serves shadows and probes. Replace complete ranges
// only in the main view, so no wall is drawn at two densities at once.
export function tileCache(
  g: WebGL2RenderingContext,
  map: District,
  points: Uint8Array,
  attributes: () => void,
) {
  const ranges = map.ranges;
  const groups = Array.from(ranges, (start, k) => {
    const end = ranges[k + 1] ?? points.length / SPLAT_BYTES;
    const list = partition(points.subarray(start * SPLAT_BYTES, end * SPLAT_BYTES));
    for (const group of list) {
      group.i += start;
      group.end += start;
    }
    return list;
  });
  const empty = new Set<number>();
  const cache = new Map<
    number,
    { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; list: ReturnType<typeof partition> }
  >();
  function load(k: number) {
    const bytes = map.detail(k);
    if (!bytes.length) {
      empty.add(k);
      return;
    }
    const vao = g.createVertexArray(),
      buffer = g.createBuffer();
    if (!vao || !buffer) throw Error("Tile allocation failed");
    g.bindVertexArray(vao);
    g.bindBuffer(g.ARRAY_BUFFER, buffer);
    g.bufferData(g.ARRAY_BUFFER, bytes, g.STATIC_DRAW);
    attributes();
    g.bindVertexArray(null);
    cache.set(k, { vao, buffer, list: partition(bytes) });
  }
  return (camera: Camera, aspect: number, assembling: boolean) => {
    const { x, z } = camera;
    const candidates = [];
    for (let k = 0; k < 1024; k++) {
      const dx = Math.max(0, Math.abs((k % 32) * 32 - 656 - x) - 16);
      const dz = Math.max(0, Math.abs(Math.floor(k / 32) * 32 - 656 - z) - 16);
      const distance = dx * dx + dz * dz;
      const tile = cache.get(k);
      if (tile && distance > 52 ** 2) {
        g.deleteVertexArray(tile.vao);
        g.deleteBuffer(tile.buffer);
        cache.delete(k);
      } else if (!tile && !empty.has(k) && distance < 42 ** 2) candidates.push({ k, distance });
    }
    // Prioritize the viewer's tile after a teleport, then warm the perimeter.
    candidates.sort((a, b) => a.distance - b.distance);
    for (const { k, distance } of candidates) {
      load(k);
      if (distance > 14 ** 2) break;
    }
    const submit = (first: number, count: number, instances: number) =>
      g.drawArraysInstanced(g.POINTS, first, count, instances);
    for (let k = 0; k < groups.length; k++) {
      if (!cache.has(k) && groups[k].length)
        drawVisible(groups[k], camera, aspect, assembling, submit);
    }
    for (const tile of cache.values()) {
      g.bindVertexArray(tile.vao);
      drawVisible(tile.list, camera, aspect, assembling, submit);
    }
    g.bindVertexArray(null);
  };
}
