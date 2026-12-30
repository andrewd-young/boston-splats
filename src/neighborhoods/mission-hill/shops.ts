import survey from "../../../data/mission-hill/storefronts.json" with { type: "json" };
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };
import { fuelStation } from "./station.ts";
import type { Point } from "../../generation/geography.ts";
import type { Neighborhood, StoreDesign, Venue } from "../../generation/neighborhood.ts";

type Sign = NonNullable<Neighborhood["panels"]>[number];
type Bar = Omit<Venue, "at" | "panel">;
const tenants = survey.tenants as [sign: Sign, at: Point[], design?: StoreDesign | Bar][];

export function hillShops(first: number) {
  const panels = tenants.map(([sign]) => sign);
  const station = fuelStation(first + panels.length);
  panels.push(...(landmarks.station.panels as Sign[]));
  const storefronts: NonNullable<Neighborhood["storefronts"]> = {};
  for (const [id, bays] of Object.entries(survey.buildings)) {
    storefronts[id] = bays.map((bay) => {
      const { at, form } = bay;
      if (
        form !== "office" &&
        form !== "vacant" &&
        form !== "market" &&
        form !== "blade" &&
        form !== "cafe" &&
        form !== "diner"
      )
        throw Error("Unknown storefront form on " + id);
      const sign = "sign" in bay ? (bay.sign as Sign) : undefined;
      const color = "paint" in bay ? bay.paint : sign?.[1];
      const design = {
        form,
        awning: "awning" in bay && bay.awning,
        signAspect: sign ? Math.min(9, 0.68 * sign[0].length) : undefined,
        paint: color ? Number.parseInt(color.slice(1), 16) : undefined,
      } satisfies StoreDesign;
      const panel = sign ? first + panels.push(sign) - 1 : undefined;
      return { at: at as Point, design, panel };
    });
  }
  return {
    storefronts,
    station,
    panels,
    addresses: tenants.flatMap(([, walls, design], i) =>
      design && "front" in design ? [] : walls.map((at) => ({ at, panel: first + i, design })),
    ),
    venues: tenants.flatMap(([, at, design], i) =>
      design && "front" in design ? [{ ...design, at, panel: first + i }] : [],
    ),
  };
}
