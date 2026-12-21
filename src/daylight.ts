import * as T from "three";
import { lighting } from "./lighting.ts";
import vertexShader from "./shaders/sky.vert.glsl?raw";
import fragmentShader from "./shaders/sky.frag.glsl?raw";
export function daylight(scene: T.Scene, minutes: number) {
  const light = lighting(minutes);
  const [x, y, z] = light.sunDirection,
    dir = new T.Vector3(x, y, -z);
  const horizon = new T.Color(...light.horizon);
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 32, 16),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        sun: { value: dir },
        zenith: { value: new T.Color(...light.skyTop).multiplyScalar(0.58) },
        horizon: { value: horizon },
      },
    }),
  );
  sky.frustumCulled = false;
  scene.fog = new T.FogExp2(0xe1deda, 0.0048);
  const sun = new T.DirectionalLight(new T.Color(...light.sunlight), 3.75);
  // Layer 1 holds only the foliage silhouettes for the depth pass.
  sun.shadow.camera.layers.enable(1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -42,
    right: 42,
    bottom: -42,
    top: 42,
    near: 0.5,
    far: 260,
  });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00015;
  const skyLight = new T.Color().fromArray(light.skyAverage);
  const vertical = new T.Color().fromArray(light.skyVertical);
  scene.add(
    sky,
    sun,
    sun.target,
    new T.HemisphereLight(skyLight.clone().add(vertical), skyLight.sub(vertical), 1.96),
  );
  return {
    dir,
    follow(x: number, z: number) {
      sun.target.position.set(Math.round(x / 12) * 12, 0, -Math.round(z / 12) * 12);
      sun.position.copy(sun.target.position).addScaledVector(dir, 140);
    },
  };
}
