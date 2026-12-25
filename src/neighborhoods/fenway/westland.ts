import { retailGarage } from "../../buildings/garage.ts";
import { stripShops, stripWindows } from "../../buildings/stripWindows.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

export const westland: Landmark[] = [
  {
    id: "church-park",
    name: "Church Park",
    anchor: [257, -983],
    replace: ["church-park-apartments"],
    podium: { buildings: { B014532: 40 }, draw: stripShops },
    asset: (b, { lots }) => stripWindows(b, lots[0]),
  },
  {
    id: "westland-market",
    name: "Whole Foods Market",
    anchor: [307, -1037],
    replace: ["church-park-garage"],
    asset: (b, { lots, anchor }) => retailGarage(b, lots[0], anchor, 12),
  },
  {
    id: "dickson-park",
    name: "Harry Ellis Dickson Park",
    anchor: [336, -1034],
    sites: [
      { kind: "border", x: 335, z: -1032.8, radius: 4, angle: 0 },
      { kind: "border", x: 332, z: -1039, radius: 3, angle: Math.PI / 2 },
    ],
    crosswalks: [
      [
        [315.8, -1033],
        [326.6, -1033],
      ],
      [
        [337, -1047],
        [346.2, -1052.9],
      ],
    ],
    support(x, z) {
      if (x > 330.8 && x < 340.3 && Math.abs(z + 1031.9) < 0.2) return null;
      if (Math.abs(x - 336) < 2.32 && Math.abs(z + 1035.2) < 0.42) return null;
    },
    asset(b) {
      const f = frame(b, [331, -1031.9], [340, -1031.9]);
      f.box(-0.2, 9.2, -0.08, 0.39, -0.19, 0.19, 0xcac5b9, finish.granite);
      // A curled stainless ribbon seen across the island from Westland.
      const edge = frame(b, [336, -1035.2], [337, -1035.2]);
      edge.box(-2.3, 2.3, 0, 0.24, -0.42, 0.42, 0x9a938b, finish.granite);
      const p = (i: number, d: number, offset = 0) => {
        const t = i / 56,
          a = t * 8.7 - Math.PI / 2,
          r = 1.73 - 1.52 * t + offset;
        return edge.at(r * Math.cos(a), 1.9 + r * Math.sin(a), d);
      };
      for (let i = 0; i < 56; i++) {
        for (const d of [-0.25, 0.25])
          b.quad(p(i, d), p(i + 1, d), p(i + 1, d, 0.115), p(i, d, 0.115), 0xd7dbdb, finish.chrome);
        for (const o of [0, 0.115])
          b.quad(
            p(i, -0.25, o),
            p(i + 1, -0.25, o),
            p(i + 1, 0.25, o),
            p(i, 0.25, o),
            0xb8bbba,
            finish.chrome,
          );
      }
    },
  },
];
