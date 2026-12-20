import { partition, drawVisible, type Camera } from "./visibility.ts";
import { SPLAT_BYTES, TILE_SIDE, type District } from "./world.ts";

// Load before each transition and retain beyond it so turning around
// never interrupts a fade. Distances measure the nearest tile edge.
export function coverage(distance: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (end - distance) / (end - start)));
  return t * t * (3 - 2 * t);
}
export function tileCache(
  g: WebGL2RenderingContext,
  map: District,
  points: Uint8Array,
  attributes: () => void,
  mask: (lo: number, hi: number) => void,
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
  type Tile = {
    vao: WebGLVertexArrayObject;
    buffer: WebGLBuffer;
    list: ReturnType<typeof partition>;
    loaded: number;
  };
  const count = TILE_SIDE * TILE_SIDE;
  const cache = new Map<number, Tile>();
  const empty = new Set<number>();
  const distances = new Float32Array(count);
  function load(key: number, now: number) {
    const bytes = map.detail(key % count, key >= count);
    if (!bytes.length) {
      empty.add(key);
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
    cache.set(key, { vao, buffer, list: partition(bytes), loaded: now });
  }
  const render = (camera: Camera, aspect: number, assembling: boolean, now = performance.now()) => {
    const candidates = [];
    for (let k = 0; k < count; k++) {
      const dx = Math.max(0, Math.abs((k % TILE_SIDE) * 32 - 1328 - camera.x) - 16);
      const dz = Math.max(0, Math.abs(Math.floor(k / TILE_SIDE) * 32 - 1328 - camera.z) - 16);
      const distance = Math.sqrt(dx * dx + dz * dz);
      distances[k] = distance;
      if (distance < 64 && !cache.has(k) && !empty.has(k))
        candidates.push({ key: k, priority: distance });
      const mid = k + count;
      if (distance < 162 && distance > 20 && groups[k].length && !cache.has(mid) && !empty.has(mid))
        candidates.push({ key: mid, priority: distance + 24 });
    }
    for (const [key, tile] of cache) {
      const distance = distances[key % count];
      if (key < count ? distance > 76 : distance > 178 || distance < 10) {
        g.deleteVertexArray(tile.vao);
        g.deleteBuffer(tile.buffer);
        cache.delete(key);
      }
    }
    candidates.sort((a, b) => a.priority - b.priority);
    // Bound generation work while warming a new view.
    let cost = 0;
    for (const { key } of candidates) {
      load(key, now);
      cost += key < count ? 3 : 1;
      if (cost >= 6) break;
    }
    const submit = (first: number, n: number, instances: number) =>
      g.drawArraysInstanced(g.POINTS, first, n, instances);
    const draw = (list: ReturnType<typeof partition>) =>
      drawVisible(list, camera, aspect, assembling, submit);
    const fade = (tile: Tile | undefined) => (tile ? Math.min(1, (now - tile.loaded) / 280) : 0);
    mask(0, 1);
    for (let k = 0; k < count; k++) {
      const near = cache.get(k),
        mid = cache.get(k + count);
      if (!near && !mid) {
        if (groups[k].length) draw(groups[k]);
        continue;
      }
      const a = fade(near) * coverage(distances[k], 36, 60);
      const b = a + (1 - a) * fade(mid) * coverage(distances[k], 98, 154);
      if (b < 1) {
        mask(b, 1);
        draw(groups[k]);
      }
      if (mid && b > a) {
        mask(a, b);
        g.bindVertexArray(mid.vao);
        draw(mid.list);
      }
      if (near && a > 0) {
        mask(0, a);
        g.bindVertexArray(near.vao);
        draw(near.list);
      }
      g.bindVertexArray(null);
      mask(0, 1);
    }
    draw(groups[count]);
  };

  // Use the resident close buffers directly. Wait for complete coverage
  // after a jump so empty tiles never punch holes in the shadow map.
  function ready(x: number, z: number, draw = false) {
    for (let k = 0; k < count; k++) {
      const dx = Math.max(0, Math.abs((k % TILE_SIDE) * 32 - 1328 - x) - 16);
      const dz = Math.max(0, Math.abs(Math.floor(k / TILE_SIDE) * 32 - 1328 - z) - 16);
      if (dx * dx + dz * dz > 48 * 48 || empty.has(k)) continue;
      const tile = cache.get(k);
      if (!tile) return false;
      if (draw) {
        g.bindVertexArray(tile.vao);
        g.drawArrays(g.POINTS, 0, tile.list.at(-1)?.end ?? 0);
      }
    }
    if (draw) g.bindVertexArray(null);
    return true;
  }
  return Object.assign(render, { ready });
}
