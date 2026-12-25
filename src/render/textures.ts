import * as T from "three";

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
];

// Allocate all mip levels once. The CPU only needs the current slice.
// The two arrays share resolution, orientation and mip policy, not colour space.
function surfaceArray(color: boolean) {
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

async function upload(renderer: T.WebGLRenderer, texture: T.DataArrayTexture, suffix: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(1, 0, 0, -1, 0, 1024);
  const loader = new T.ImageLoader();
  let remaining = layers.length;
  texture.mipmapsAutoUpdate = false;
  await Promise.all(
    layers.map(async (id, i) => {
      const image = await loader.loadAsync(url(id + suffix));
      // Retain the original Canvas resampling of rectangular 2:1 scans.
      ctx.drawImage(image, 0, 0, 1024, 1024);
      const pixels = ctx.getImageData(0, 0, 1024, 1024).data;
      const slice = new T.DataTexture(new Uint8Array(pixels.buffer), 1024, 1024);
      texture.mipmapsAutoUpdate = --remaining === 0;
      renderer.copyTextureToTexture(slice, texture, null, new T.Vector3(0, 0, i));
    }),
  );
}

export function loadTextures(renderer: T.WebGLRenderer) {
  const loader = new T.TextureLoader();
  const color = surfaceArray(true),
    data = surfaceArray(false);
  async function fill() {
    await Promise.all([upload(renderer, color, ""), upload(renderer, data, "-nr")]);
    return [color, data] as const;
  }
  // The browser cache can supply the original scans again after GPU context loss.
  renderer.domElement.addEventListener("webglcontextrestored", () => void fill());
  return Promise.all([
    fill(),
    loader.loadAsync(url("relief")),
    loader.loadAsync(url("road-lines")),
    loader.loadAsync(url("road-symbols")),
    loader.loadAsync(url("garden")),
  ]);
}
