export const SPLAT_BYTES = 24;

type WorldExports = {
  generate(): bigint;
  surface(): number;
  incident(): number;
  lamps(): number;
  edges(): number;
  density(): number;
  memory: WebAssembly.Memory;
};
export async function generateWorld(bytes: Uint8Array<ArrayBuffer>) {
  const { instance } = await WebAssembly.instantiate(bytes);
  const wasm = instance.exports as unknown as WorldExports;
  // Rust packs the vertex count above the 32-bit byte offset.
  const handle = wasm.generate();
  const count = Number(handle >> 32n);
  const offset = Number(handle & 0xffffffffn);
  const edgeOffset = wasm.edges();
  const densityOffset = wasm.density();
  const buffer = wasm.memory.buffer;
  return {
    density: new Uint8Array(buffer, densityOffset, 512 * 512),
    incident: new Uint8Array(buffer, wasm.incident(), count),
    lamps: new Uint8Array(buffer, wasm.lamps(), 2048 * 2048 * 2),
    edges: new Uint8Array(buffer, edgeOffset, 512 * 512 * 4),
    points: new Uint8Array(buffer, offset, count * SPLAT_BYTES),
    surface: new Uint8Array(buffer, wasm.surface(), 512 * 512),
  };
}
