import { Batch, type Packed } from "../render/geometry.ts";
import { deckerPlan } from "./decker.ts";
import { drawInterior } from "./draw.ts";
import { bakeLight, reviveShell, type HouseJob, type LightField } from "./light.ts";
import type { Plan } from "./plan.ts";

// Plan, build and light the rooms of one house. A house that no layout fits
// returns nothing.
export type HouseResult = { layout: Omit<Plan, "shell">; rooms: Packed; field: LightField };

self.onmessage = ({ data }: MessageEvent<HouseJob>) => {
  const plan = deckerPlan(reviveShell(data), data.wingShut);
  if (!plan) return self.postMessage(undefined);
  const batch = new Batch();
  drawInterior(batch, plan);
  const rooms = batch.pack(),
    field = bakeLight(plan, data);
  // The page already has the shell, whose functions cannot be sent. It cuts off a shut
  // wing itself.
  const layout: Partial<Plan> = { ...plan };
  delete layout.shell;
  const transfer = [
    ...Object.values(rooms).map(({ buffer }) => buffer),
    field.direct.buffer,
    field.bounced.buffer,
  ];
  self.postMessage({ layout, rooms, field } as HouseResult, { transfer });
};
