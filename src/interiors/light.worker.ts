import { bakeLight, type LightJob } from "./light.ts";

self.onmessage = ({ data }: MessageEvent<LightJob>) => {
  const field = bakeLight(data);
  self.postMessage(field, { transfer: [field.direct.buffer, field.bounced.buffer] });
};
