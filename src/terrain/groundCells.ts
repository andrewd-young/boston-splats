import * as T from "three";
import { tileSize } from "../generation/geography.ts";

// Keep per-cell callbacks independent of the original district index buffer.
function inView(box: T.Box3): T.Mesh["intersectsFrustum"] {
  return (frustum) => frustum.intersectsBox(box);
}

// Partition after computing normals, so a shared edge shades identically on
// both sides. The district owns all cells and their common vertex buffers.
export function groundCells(source: T.Mesh) {
  const geometry = source.geometry;
  const positions = geometry.getAttribute("position");
  const index = geometry.index!.array;
  const size = 6 * tileSize;
  const cells = new Map<number, { count: number; box: T.Box3; start: number }>();
  const point = new T.Vector3();
  function key(i: number) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    const x = positions.getX(a) + positions.getX(b) + positions.getX(c);
    const z = positions.getZ(a) + positions.getZ(b) + positions.getZ(c);
    return Math.floor(x / (3 * size)) * 65536 + Math.floor(z / (3 * size));
  }
  for (let i = 0; i < index.length; i += 3) {
    const id = key(i);
    let cell = cells.get(id);
    if (!cell) {
      cell = { count: 0, box: new T.Box3(), start: 0 };
      cells.set(id, cell);
    }
    cell.count += 3;
    // Long bridge faces and markings can reach beyond the owning cell.
    for (let j = i; j < i + 3; j++)
      cell.box.expandByPoint(point.fromBufferAttribute(positions, index[j]));
  }
  const group = new T.Group();
  const packed = new Uint32Array(index.length);
  let offset = 0;
  geometry.computeBoundingSphere();
  for (const cell of cells.values()) {
    const part = new T.BufferGeometry();
    part.attributes = geometry.attributes;
    cell.start = offset;
    offset += cell.count;
    part.setIndex(new T.BufferAttribute(packed.subarray(cell.start, offset), 1));
    part.boundingBox = cell.box;
    // Retain the original ground's draw order relative to the other batches.
    part.boundingSphere = geometry.boundingSphere;
    const mesh = new T.Mesh(part, source.material);
    mesh.castShadow = source.castShadow;
    mesh.receiveShadow = source.receiveShadow;
    mesh.intersectsFrustum = inView(cell.box);
    group.add(mesh);
  }
  for (let i = 0; i < index.length; i += 3) {
    const cell = cells.get(key(i))!;
    packed[cell.start++] = index[i];
    packed[cell.start++] = index[i + 1];
    packed[cell.start++] = index[i + 2];
  }
  return group;
}
