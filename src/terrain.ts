// One reusable ring plus the central square for the finest level.
// Collapse odd perimeter samples onto their even neighbours. Each outer
// edge then matches exactly one edge of the next, twice as coarse ring.
export const cells = 112;
export const levels = 7;

export function terrainIndices() {
  const indices = new Uint16Array(cells * cells * 6);
  let count = 0;
  function vertex(x: number, z: number) {
    if (x === 0 || x === cells) z -= z % 2;
    if (z === 0 || z === cells) x -= x % 2;
    return z * (cells + 1) + x;
  }
  function triangle(a: number, b: number, c: number) {
    if (a === b || b === c || a === c) return;
    indices[count++] = a;
    indices[count++] = b;
    indices[count++] = c;
  }
  const middle = (v: number) => v >= cells / 4 && v < (cells * 3) / 4;
  let ring = 0;
  for (const fill of [false, true]) {
    for (let z = 0; z < cells; z++)
      for (let x = 0; x < cells; x++) {
        if ((middle(x) && middle(z)) !== fill) continue;
        const a = vertex(x, z),
          b = vertex(x + 1, z),
          c = vertex(x, z + 1),
          d = vertex(x + 1, z + 1);
        triangle(a, c, d);
        triangle(a, d, b);
      }
    if (!fill) ring = count;
  }
  return { indices: indices.subarray(0, count), ring };
}

export function terrainMesh(g: WebGL2RenderingContext) {
  const vao = g.createVertexArray();
  const buffer = g.createBuffer();
  if (!vao || !buffer) throw Error("Terrain allocation failed");
  const { indices, ring } = terrainIndices();
  g.bindVertexArray(vao);
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, buffer);
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, indices, g.STATIC_DRAW);
  g.bindVertexArray(null);
  return () => {
    g.bindVertexArray(vao);
    g.drawElements(g.TRIANGLES, indices.length - ring, g.UNSIGNED_SHORT, ring * 2);
    g.drawElementsInstanced(g.TRIANGLES, ring, g.UNSIGNED_SHORT, 0, levels);
    g.bindVertexArray(null);
  };
}
