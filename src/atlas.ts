import type { Stop } from "./travel.ts";
// Looking along Boylston points right. Draw the terrain and roof heights
// once, then move the viewer independently of the static map.
export function atlas(plan: Uint8Array, views: Stop[], visit: (index: number) => void) {
  const dialog = document.querySelector("dialog")!;
  const canvas = dialog.querySelector("canvas")!;
  const pen = canvas.getContext("2d")!;
  const cursor = dialog.querySelector("i")!;
  const nav = dialog.querySelector("nav")!;
  let ready = false;
  const palette = [
    [64, 66, 61],
    [33, 61, 75],
    [72, 96, 70],
    [132, 128, 112],
    [225, 215, 180],
  ];
  const project = (v: number) => ((v * 0.5 + 672) * 100) / 1024 + "%";
  function draw() {
    const image = pen.createImageData(1024, 1024);
    for (let x = 0; x < 1024; x++)
      for (let z = 0; z < 1024; z++) {
        const k = plan[z * 1024 + x];
        const i = (x * 1024 + z) * 4;
        const h = Math.min(k, 60);
        const c = palette[k];
        image.data[i] = c ? c[0] : 165 + h;
        image.data[i + 1] = c ? c[1] : 138 + h;
        image.data[i + 2] = c ? c[2] : 114 + h;
        image.data[i + 3] = 255;
      }
    pen.putImageData(image, 0, 0);
    ready = true;
  }
  for (const [i, [name, x, z]] of views.entries()) {
    const button = document.createElement("button");
    button.textContent = i + 1 + "　" + name;
    const pin = document.createElement("button");
    pin.textContent = String(i + 1);
    pin.title = name;
    pin.style.left = project(z);
    pin.style.top = project(x);
    button.onclick = pin.onclick = () => {
      dialog.close();
      visit(i);
    };
    nav.append(button);
    canvas.parentElement!.append(pin);
  }
  return {
    toggle() {
      if (dialog.open) dialog.close();
      else {
        if (!ready) draw();
        dialog.showModal();
      }
    },
    locate(x: number, z: number, yaw: number) {
      if (!dialog.open) return;
      cursor.style.left = project(z);
      cursor.style.top = project(x);
      cursor.style.transform = "translate(-50%,-50%) rotate(" + yaw + "rad) translateX(12px)";
    },
  };
}
