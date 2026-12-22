import * as T from "three";
import { shadowLayer } from "./model.ts";
import { lighting } from "./lighting.ts";
import vertexShader from "../shaders/sky.vert.glsl?raw";
import fragmentShader from "../shaders/sky.frag.glsl?raw";

export type Daylight = Awaited<ReturnType<typeof daylight>>;
export async function daylight(scene: T.Scene, minutes: number) {
  const dir = new T.Vector3(),
    horizon = new T.Color(),
    zenith = new T.Color();
  const clouds = await new T.TextureLoader().loadAsync(
    import.meta.env.BASE_URL + "materials/sky.jpg",
  );
  clouds.wrapS = T.RepeatWrapping;
  const sun = new T.DirectionalLight(0xffffff, 5.8);
  const ambient = new T.HemisphereLight(0xffffff, 0xffffff, 1.45);
  const fog = new T.FogExp2(0, 0);
  scene.fog = fog;
  const uniforms = {
    sun: { value: dir },
    horizon: { value: horizon },
    zenith: { value: zenith },
    sunlight: { value: sun.color },
    day: { value: 0 },
    twilight: { value: 0 },
    night: { value: 0 },
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 32, 16),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: T.BackSide,
      depthWrite: false,
      uniforms: { ...uniforms, clouds: { value: clouds } },
    }),
  );
  sky.frustumCulled = false;
  // At far depth the sky can skip pixels already covered by opaque geometry.
  sky.renderOrder = 10;
  sun.shadow.camera.layers.enable(shadowLayer);
  sun.shadow.radius = 1.82;
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, {
    left: -42,
    right: 42,
    bottom: -42,
    top: 42,
    near: 0.5,
    far: 320,
  });
  sun.shadow.normalBias = 0.021;
  sun.shadow.bias = -0.00013;
  scene.add(sky, sun, sun.target, ambient);
  function setTime(t: number) {
    const l = lighting(t);
    minutes = t;
    const [x, y, z] = l.sunDirection;
    dir.set(x, y, -z);
    uniforms.day.value = l.day;
    uniforms.night.value = l.night;
    uniforms.twilight.value = l.twilight;
    horizon.fromArray(l.horizon);
    zenith.fromArray(l.skyTop);
    sun.color.fromArray(l.sunlight);
    sun.shadow.autoUpdate = l.sunlight[0] > 0;
    const vertical = new T.Color().fromArray(l.skyVertical);
    // Diffuse summer skylight and bounce under continuous street canopies.
    ambient.intensity = 1.45 + 0.45 * l.day;
    ambient.color.fromArray(l.skyAverage).add(vertical);
    ambient.groundColor.fromArray(l.skyAverage).sub(vertical);
    fog.color.copy(horizon).lerp(zenith, 0.35);
    fog.density = 0.00155 + 0.00065 * l.twilight;
  }
  setTime(minutes);
  return {
    dir,
    uniforms,
    update(t: number) {
      if (t === minutes) return false;
      setTime(t);
      return true;
    },
    follow(x: number, z: number) {
      sun.target.position.set(Math.round(x / 12) * 12, 0, -Math.round(z / 12) * 12);
      sun.position.copy(sun.target.position).addScaledVector(dir, 160);
    },
  };
}
