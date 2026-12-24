import * as T from "three";

// Clip the actual water triangles before projecting. In particular, an edge
// crossing the near plane cannot be bounded by its projected endpoints.
export function reflectionBounds(geometry: T.BufferGeometry, level: number, exposure: T.Vector4) {
  const pos = geometry.getAttribute("position"),
    index = geometry.index!.array;
  const vertices = Array.from(
    { length: pos.count },
    (_, i) => new T.Vector3(pos.getX(i), level, -pos.getY(i)),
  );
  const buffer = () => Array.from({ length: 10 }, () => new T.Vector3());
  let input = buffer(),
    output = buffer();
  const projection = new T.Matrix4(),
    crop = new T.Matrix4();
  const reflection = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * level, 0);
  const view = new T.Frustum(),
    mirror = new T.Frustum();
  const pixel = new T.Vector3();
  return (camera: T.Camera, target: T.RenderTarget, screenHeight: number) => {
    target.scissorTest = false;
    const e = camera.projectionMatrix.elements;
    if (e[11] !== -1 || e[8] !== 0 || e[9] !== 0) return null;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.setFromProjectionMatrix(projection);
    let left = 1,
      right = -1,
      bottom = 1,
      top = -1,
      depth = Infinity,
      shore = Infinity;
    for (let i = 0; i < index.length; i += 3) {
      let count = 3;
      for (let j = 0; j < 3; j++) input[j].copy(vertices[index[i + j]]);
      for (const plane of view.planes) {
        let n = 0;
        let a = input[count - 1],
          da = plane.distanceToPoint(a);
        for (let j = 0; j < count; j++) {
          const b = input[j],
            db = plane.distanceToPoint(b);
          if (da * db < 0) output[n++].lerpVectors(a, b, da / (da - db));
          if (db >= 0) output[n++].copy(b);
          a = b;
          da = db;
        }
        const tmp = input;
        input = output;
        output = tmp;
        count = n;
        if (!count) break;
      }
      for (let j = 0; j < count; j++) {
        const p = input[j];
        shore = Math.min(shore, p.x * exposure.x - p.z * exposure.y);
        pixel.copy(p).applyMatrix4(camera.matrixWorldInverse);
        depth = Math.min(depth, -pixel.z);
        pixel.applyMatrix4(camera.projectionMatrix);
        left = Math.min(left, pixel.x);
        right = Math.max(right, pixel.x);
        bottom = Math.min(bottom, pixel.y);
        top = Math.max(top, pixel.y);
      }
    }
    if (left > right) return false;

    // river.glsl combines three signed waves. At the eight extreme
    // combinations their largest slope length is hypot(1.97, .53).
    // Allow for the maximum gust, even at the edge of sheltered water.
    const sheltered = shore > exposure.w + 1;
    const amplitude = sheltered ? 0.17 : 0.43;
    // At grazing angles the vertical pixel footprint on a horizontal plane
    // grows as depth squared. Bound it from below for a derivative quad,
    // with extra slack for rounding and the rotated noise coordinates.
    const height = Math.abs(camera.position.y - level);
    const footprint = (1.8 * depth * depth) / (e[5] * screenHeight * height + 6 * depth);
    const damping =
      Math.abs(camera.matrixWorld.elements[1]) < 1e-7
        ? T.MathUtils.smoothstep(footprint, 0.15, 2)
        : 0;
    const slope = amplitude * (1 - 0.95 * damping);
    const w = target.width,
      h = target.height;
    const padX = 0.13 * slope * w + 4,
      padY = 0.47 * slope * h + 4;
    const x0 = Math.max(0, Math.floor((left + 1) * w * 0.5 - padX));
    const x1 = Math.min(w, Math.ceil((right + 1) * w * 0.5 + padX));
    const y0 = Math.max(0, Math.floor((bottom + 1) * h * 0.5 - padY));
    const y1 = Math.min(h, Math.ceil((top + 1) * h * 0.5 + padY));
    if (x1 - x0 === w && y1 - y0 === h) return null;

    // Water reflects the up vector along with the camera, reversing screen X.
    target.scissor.set(w - x1, y0, x1 - x0, y1 - y0);
    target.scissorTest = true;
    crop
      .makeScale(w / (x1 - x0), h / (y1 - y0), 1)
      .setPosition((w - x0 - x1) / (x1 - x0), (h - y0 - y1) / (y1 - y0), 0);
    mirror.setFromProjectionMatrix(crop.multiply(projection).multiply(reflection));
    // Leave near/far rejection to Three's oblique water clip plane.
    for (let i = 4; i < 6; i++) mirror.planes[i].setComponents(0, 0, 0, 1);
    return mirror;
  };
}
