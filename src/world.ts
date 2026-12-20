import views from "../data/views.json" with { type: "json" };
export const SPLAT_BYTES = 24;
export const FACADE = 8;

type WorldExports = {
  generate(): bigint;
  square_mesh(i: number): bigint;
  copley(): bigint;
  district(): bigint;
  ranges(): number;
  plan(): number;
  detail(k: number): bigint;
  detail_mesh(): bigint;
  street(k: number): bigint;
  deck(x: number, z: number): number;
  walking_deck(x: number, z: number, previous: number): number;
  surface(): number;
  incident(): number;
  lamps(): number;
  edges(): number;
  memory: WebAssembly.Memory;
};
export const TILE_SIDE = 64;
export async function generateWorld(
  bytes: Uint8Array<ArrayBuffer>,
  district = false,
  uploadSquare?: (data: ReturnType<typeof readWorld>) => void,
) {
  const { instance } = await WebAssembly.instantiate(bytes);
  const wasm = instance.exports as unknown as WorldExports;
  // The next generation reuses these bytes. Upload to WebGL synchronously.
  if (district && uploadSquare) uploadSquare(readWorld(wasm, wasm.copley(), false));
  return readWorld(wasm, district ? wasm.district() : wasm.generate(), district);
}
function readVertices(wasm: WorldExports, handle: bigint) {
  return new Uint8Array(
    wasm.memory.buffer,
    Number(handle & 0xffffffffn),
    Number(handle >> 32n) * SPLAT_BYTES,
  );
}
function readWorld(wasm: WorldExports, handle: bigint, district: boolean) {
  const count = Number(handle >> 32n);
  const offset = Number(handle & 0xffffffffn);
  const edgeOffset = wasm.edges();
  const buffer = wasm.memory.buffer;
  const side = district ? 2048 : 512;
  const map = district
    ? {
        ranges: new Uint32Array(buffer, wasm.ranges(), TILE_SIDE * TILE_SIDE + 1),
        plan: new Uint8Array(buffer, wasm.plan(), 1024 * 1024),
        deck: (x: number, z: number, previous?: number) =>
          previous === undefined ? wasm.deck(x, z) : wasm.walking_deck(x, z, previous),
        detail(k: number, street = false) {
          const tile = street ? wasm.street(k) : wasm.detail(k);
          return readVertices(wasm, tile);
        },
        detailMesh() {
          return readVertices(wasm, wasm.detail_mesh());
        },
      }
    : null;
  return {
    map,
    squareMeshes: function* () {
      if (district) return;
      for (let i = 0; ; i++) {
        const mesh = wasm.square_mesh(i);
        if (mesh === 0n) break;
        yield readVertices(wasm, mesh);
      }
    },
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
  previous?: number,
): [number, number] {
  const [minX, minZ, maxX, maxZ] = views.bounds;
  nextX = Math.max(minX, Math.min(maxX, nextX));
  nextZ = Math.max(minZ, Math.min(maxZ, nextZ));
  const lot = (u: number, v: number) =>
    map.plan[Math.floor(u * 0.5 + 672) + 1024 * Math.floor(v * 0.5 + 672)];
  // Try each axis separately so the viewer can slide along a bank or rail.
  const level = map.deck(x, z, previous);
  const walkable = (a: number, b: number) => {
    return (lot(a, b) < 5 || lot(x, z) >= 5) && Math.abs(map.deck(a, b, level) - level) < 0.55;
  };
  if (walkable(nextX, z)) x = nextX;
  if (walkable(x, nextZ)) z = nextZ;
  return [x, z];
}
