import { grade } from "../terrain/grade.ts";
import * as T from "three";

export const shadowWidth = 84,
  shadowSize = 3072,
  shadowNear = 0.5,
  shadowFar = 320;

// Match the lookAt basis used by DirectionalLightShadow. Moving by whole
// texels in this plane preserves the sampling grid on stationary buildings.
export function sunFollower(sun: T.DirectionalLight) {
  sun.shadow.radius = 1.82;
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, {
    left: -shadowWidth / 2,
    right: shadowWidth / 2,
    bottom: -shadowWidth / 2,
    top: shadowWidth / 2,
    near: shadowNear,
    far: shadowFar,
  });
  sun.shadow.normalBias = 0.021;
  sun.shadow.bias = -0.00013;
  sun.shadow.camera.updateProjectionMatrix();
  const right = new T.Vector3(),
    up = new T.Vector3(),
    center = new T.Vector3();
  // Align both mip levels read by the half-resolution canopy pass.
  const pitch = (4 * shadowWidth) / shadowSize;
  let lastX = NaN,
    lastZ = NaN;
  const lastDir = new T.Vector3();
  return (dir: T.Vector3, x: number, z: number) => {
    // The outer 8.4 m fade hides the map boundary. Keep the projection
    // fixed over short steps, but always track a change in sun direction.
    if (lastDir.equals(dir) && Math.hypot(x - lastX, z - lastZ) < 1) return false;
    lastX = x;
    lastZ = z;
    lastDir.copy(dir);
    right.crossVectors(sun.shadow.camera.up, dir).normalize();
    up.crossVectors(dir, right).normalize();
    center.set(x, grade(x, z), -z);
    const u = center.dot(right),
      v = center.dot(up);
    sun.target.position
      .copy(center)
      .addScaledVector(right, Math.round(u / pitch) * pitch - u)
      .addScaledVector(up, Math.round(v / pitch) * pitch - v);
    sun.position.copy(sun.target.position).addScaledVector(dir, 160);
    return true;
  };
}
