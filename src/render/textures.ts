import * as T from "three";
import { roomLayers } from "../interiors/finishes.ts";

const files = import.meta.glob<string>("../../assets/materials/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const url = (name: string) => files["../../assets/materials/" + name + ".webp"];

const layers = [
  "asphalt_01",
  "Grass001",
  "gravelly_sand",
  "brown_mud_leaves_01",
  "brick_wall_02",
  "Bricks074",
  "Bricks097",
  "PavingStones122",
  "Concrete047A",
  "Gravel041",
  "Metal024",
  "weathered_planks",
  "Grass004",
  "gravel_stones",
  "Ground110",
  "concrete_pavement",
  "forest_leaves_03",
  "ScatteredLeaves009",
  "hessian_230",
  "roof_slates_03",
  "bitumen",
];

// Allocate all mip levels once. The CPU only needs the current slice.
// The two arrays share resolution, orientation and mip policy, not colour space.
function surfaceArray(layers: string[], color: boolean) {
  const texture = new T.DataArrayTexture(null, 1024, 1024, layers.length);
  texture.source.dataReady = false;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = T.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

async function upload(
  renderer: T.WebGLRenderer,
  layers: string[],
  texture: T.DataArrayTexture,
  suffix: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, -1, 0, 1024);
  const loader = new T.ImageLoader();
  let remaining = layers.length;
  texture.mipmapsAutoUpdate = false;
  async function fill(id: string, i: number) {
    const image = await loader.loadAsync(url(id + suffix));
    // Retain the original Canvas resampling of rectangular 2:1 scans.
    ctx.drawImage(image, 0, 0, 1024, 1024);
    const pixels = ctx.getImageData(0, 0, 1024, 1024).data;
    const slice = new T.DataTexture(new Uint8Array(pixels.buffer), 1024, 1024);
    texture.mipmapsAutoUpdate = --remaining === 0;
    renderer.copyTextureToTexture(slice, texture, null, new T.Vector3(0, 0, i));
  }
  await Promise.all(layers.map(fill));
}

// Someone is walking while these load. The browser decodes and flips each scan in
// the background, and each frame uploads one. They already have the right size.
async function uploadGently(
  renderer: T.WebGLRenderer,
  layers: string[],
  texture: T.DataArrayTexture,
  suffix: string,
) {
  texture.mipmapsAutoUpdate = false;
  for (const [i, id] of layers.entries()) {
    const response = await fetch(url(id + suffix));
    if (!response.ok) throw new Error(`${id + suffix} returned ${response.status}`);
    const image = await createImageBitmap(await response.blob(), {
      imageOrientation: "flipY",
      premultiplyAlpha: "none",
      colorSpaceConversion: "none",
    });
    await new Promise(requestAnimationFrame);
    texture.mipmapsAutoUpdate = i === layers.length - 1;
    renderer.copyTextureToTexture(new T.Texture(image), texture, null, new T.Vector3(0, 0, i));
    image.close();
  }
}

// Load a color array with its matching normals and roughness.
async function scans(renderer: T.WebGLRenderer, layers: string[], gently = false) {
  const color = surfaceArray(layers, true),
    data = surfaceArray(layers, false);
  const fill = async () => {
    if (!gently)
      return Promise.all([
        upload(renderer, layers, color, ""),
        upload(renderer, layers, data, "-nr"),
      ]);
    await uploadGently(renderer, layers, color, "");
    await uploadGently(renderer, layers, data, "-nr");
  };
  try {
    await fill();
  } catch (error) {
    color.dispose();
    data.dispose();
    throw error;
  }
  // The browser cache can supply the original scans again after GPU context loss.
  renderer.domElement.addEventListener("webglcontextrestored", () => void fill());
  return [color, data] as const;
}

// Rooms need their own scans, fetched on the first approach to an open house.
export const loadRooms = (renderer: T.WebGLRenderer) => scans(renderer, roomLayers, true);

export function loadTextures(renderer: T.WebGLRenderer) {
  const loader = new T.TextureLoader();
  return Promise.all([
    scans(renderer, layers),
    loader.loadAsync(url("relief")),
    loader.loadAsync(url("road-lines")),
    loader.loadAsync(url("road-symbols")),
    loader.loadAsync(url("garden")),
  ]);
}
