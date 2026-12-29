import { deckerPlan } from "./decker.ts";
import { windowLamps } from "./lamps.ts";
import { reviveShell, type SentShell } from "./light.ts";

export type LampResult = { lamps: ReturnType<typeof windowLamps>; wingShut?: boolean };

// Plan a distant house only far enough to know which windows glow at night.
self.onmessage = ({ data }: MessageEvent<SentShell>) => {
  const plan = deckerPlan(reviveShell(data));
  self.postMessage(plan && ({ lamps: windowLamps(plan), wingShut: plan.wingShut } as LampResult));
};
