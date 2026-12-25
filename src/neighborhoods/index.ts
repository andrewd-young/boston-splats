import details from "../../data/details.txt?url";
import type { PavingPlan } from "../terrain/paving.ts";
import identities from "../../data/identity.txt?url";
import lanes from "../../data/lanes.txt?url";
import { backBay, lamps } from "./back-bay/index.ts";
import { fenway } from "./fenway/index.ts";
import { lansdowne } from "./lansdowne/index.ts";
import { profile } from "./profile.ts";

import extraIdentities from "../../data/mission-hill/identity.txt?url";
import extraLanes from "../../data/mission-hill/lanes.txt?url";
import fixtures from "../../data/mission-hill/crosswalks.txt?url";
import streets from "../../data/mission-hill/streets.txt?url";
import lots from "../../data/mission-hill/lots.txt?url";
import blocks from "../../data/mission-hill/blocks.txt?url";

import { records } from "./records.ts";
import paving from "../../data/lots-paving.txt?url";
import sidewalks from "../../data/sidewalks.txt?url";
export const city = {
  async paving(): Promise<PavingPlan | undefined> {
    if (import.meta.env.DEV) return;
    const response = await fetch(new URL("../../target/paving.json", import.meta.url));
    if (!response.ok) throw Error("Missing paving plan");
    return response.json();
  },
  profile,
  lamps,
  load: () =>
    records({
      ...backBay,
      details: [details],
      lanes: [lanes, extraLanes],
      identities: [identities, extraIdentities],
      sidewalks: [sidewalks],
      streets: [...backBay.streets, ...fenway.streets, ...lansdowne.streets, streets, paving],
      blocks: [...backBay.blocks, ...fenway.blocks, ...lansdowne.blocks, blocks],
      lots: [...backBay.lots, ...fenway.lots, ...lansdowne.lots, lots],
      fixtures: [...backBay.fixtures, ...fenway.fixtures, ...lansdowne.fixtures, fixtures],
    }),
};
