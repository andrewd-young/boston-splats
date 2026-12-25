import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { reflections } from "../src/render/reflections.ts";

test("walking blends two independent captures, while jumps and lighting changes reset", () => {
  const reflection = reflections({ vertexShader: "", fragmentShader: "" });
  const { streetView, previousView, reflectionBlend, previousOrigin, captureOrigin } =
    reflection.uniforms;
  const scene = new T.Scene();
  let face = 0,
    synchronous = false,
    drawn = 0;
  const renderer = {
    coordinateSystem: T.WebGLCoordinateSystem,
    getRenderTarget: () => null,
    setRenderTarget(target: T.WebGLRenderTarget | null, index: number) {
      if (!(target instanceof T.WebGLCubeRenderTarget)) return;
      drawn++;
      assert.equal(index, face++);
      assert.equal(target.texture.mipmapsAutoUpdate, index === 5);
      assert.notEqual(target.texture, streetView.value);
      assert.notEqual(target.texture, previousView.value);
    },
    render(object: T.Object3D) {
      // Nothing may read an old street after a jump, even while drawing it.
      if (object === scene && synchronous) {
        assert.equal(streetView.value, null);
        assert.equal(previousView.value, null);
      }
    },
  } as unknown as T.WebGLRenderer;
  const capture = (x: number, time: number, moved = true) => {
    const old = streetView.value;
    const origin = captureOrigin.value.clone();
    face = drawn = 0;
    synchronous = !moved || !old || Math.abs(x - origin.x) >= 40;
    reflection.capture(renderer, scene, new T.Vector3(x, 2, 0), time, moved);
    assert.equal(drawn, synchronous ? 6 : 0);
    synchronous = false;
    if (reflection.pending) {
      face = 0;
      for (let i = 0; i < 6; i++) {
        assert.equal(streetView.value, old);
        assert.deepEqual(captureOrigin.value, origin);
        reflection.update(renderer, scene, time);
      }
      assert.equal(face, 6);
      assert.equal(reflection.pending, false);
    }
  };
  capture(0, 0);
  const first = streetView.value;
  assert.ok(first?.isCubeTexture);
  assert.equal(reflectionBlend.value, 1);
  capture(30, 3);
  assert.equal(previousView.value, first);
  assert.notEqual(streetView.value, first);
  assert.equal(previousOrigin.value.x, 0);
  assert.equal(captureOrigin.value.x, 30);
  assert.equal(reflectionBlend.value, 0);
  reflection.update(renderer, scene, 3.325);
  assert.ok(Math.abs(reflectionBlend.value - 0.5) < 1e-6);
  reflection.update(renderer, scene, 4);
  assert.equal(reflectionBlend.value, 1);
  capture(60, 6);
  assert.equal(streetView.value, first);
  capture(160, 7);
  assert.equal(previousView.value, null);
  assert.equal(reflectionBlend.value, 1);
  capture(160, 8, false);
  assert.equal(reflectionBlend.value, 1);
});
