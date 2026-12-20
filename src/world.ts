import views from "../data/views.json" with { type: "json" };
export const SPLAT_BYTES = 24;
export const FACADE = 8;

type WorldExports = {
  generate(): bigint;
  district(): bigint;
  ranges(): number;
  plan(): number;
  detail(k: number): bigint;
  deck(x: number, z: number): number;
  surface(): number;
  incident(): number;
  lamps(): number;
  edges(): number;
  memory: WebAssembly.Memory;
};
export async function generateWorld(bytes: Uint8Array<ArrayBuffer>, district = false) {
  const { instance } = await WebAssembly.instantiate(bytes);
  const wasm = instance.exports as unknown as WorldExports;
  // Rust packs the vertex count above the 32-bit byte offset.
  const handle = district ? wasm.district() : wasm.generate();
  const count = Number(handle >> 32n);
  const offset = Number(handle & 0xffffffffn);
  const edgeOffset = wasm.edges();
  const buffer = wasm.memory.buffer;
  const side = district ? 2048 : 512;
  const map = district
    ? {
        ranges: new Uint32Array(buffer, wasm.ranges(), 1025),
        plan: new Uint8Array(buffer, wasm.plan(), 1024 * 1024),
        deck: wasm.deck,
        detail(k: number) {
          const tile = wasm.detail(k);
          return new Uint8Array(
            wasm.memory.buffer,
            Number(tile & 0xffffffffn),
            Number(tile >> 32n) * SPLAT_BYTES,
          );
        },
      }
    : null;
  return {
    map,
    incident: new Uint8Array(buffer, wasm.incident(), count),
    lamps: new Uint8Array(buffer, wasm.lamps(), 2048 * 2048 * 2),
    edges: new Uint8Array(buffer, edgeOffset, side * side * 4),
    points: new Uint8Array(buffer, offset, count * SPLAT_BYTES),
    surface: new Uint8Array(buffer, wasm.surface(), side * side),
  };
}

export type District = NonNullable<Awaited<ReturnType<typeof generateWorld>>["map"]>;

export function moveOnMap(
  map: Pick<District, "plan" | "deck">,
  x: number,
  z: number,
  nextX: number,
  nextZ: number,
): [number, number] {
  const [minX, minZ, maxX, maxZ] = views.bounds;
  nextX = Math.max(minX, Math.min(maxX, nextX));
  nextZ = Math.max(minZ, Math.min(maxZ, nextZ));
  const lot = (u: number, v: number) => map.plan[Math.floor(u + 672) + 1024 * Math.floor(v + 672)];
  // Try each axis separately so the viewer can slide along a bank or rail.
  const level = map.deck(x, z);
  const walkable = (a: number, b: number) => {
    return (lot(a, b) < 5 || lot(x, z) >= 5) && Math.abs(map.deck(a, b) - level) < 0.55;
  };
  if (walkable(nextX, z)) x = nextX;
  if (walkable(x, nextZ)) z = nextZ;
  return [x, z];
}
