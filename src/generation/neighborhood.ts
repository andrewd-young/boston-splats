import type { MultiPolygon, Polygon } from "polygon-clipping";
import type { Batch } from "../render/geometry.ts";
import type { Lot, Point, Span } from "./geography.ts";

export type DistrictData = {
  blocks: string;
  lots: string;
  streets: string;
  fixtures: string;
  skyline?: string;
  core?: string;
  river?: string;
  trees?: string;
};

type Bounds = [minX: number, minZ: number, maxX: number, maxZ: number];
type LocationTest = (x: number, z: number) => boolean;
export type FrontageStyle = {
  courts?: {
    walk: number;
    depth: number;
    gardenDepth: number;
    treeChance: number;
    bedChance: number;
    fenceChance: number;
    dropChance: number;
    highStoopChance?: number;
  };
  facade?: "commercial" | "stone";
  banner?: number;
  curtainAbove?: number;
  orielChance?: number;
  bricks: [number, ...number[]];
  bayWidth: number;
  stoneBayWidth: number;
  floorHeight: number;
};

export type LandmarkSite = { anchor: Point; lots: readonly Lot[]; water: MultiPolygon };
export type Landmark = {
  id: string;
  name: string;
  anchor: Point;
  replace?: string[];
  replaceAbove?: number;
  viewDistance?: number;
  replacesPiers?: (span: Span) => boolean;
  omitPart?: (lot: Lot) => boolean;
  cascade?: {
    origin: Point;
    height: number;
    drop: number;
    reach: number;
    spacing: number;
    count: number;
  };
  asset: (batch: Batch, site: LandmarkSite) => void;
  // Height above grade, null blocks passage, undefined leaves ground unchanged.
  transit?: { a: Point; b: Point; stop: Point; cut: Polygon; median: Polygon };
  support?: (x: number, z: number) => number | null | undefined;
};
export type Section = {
  id: string;
  area: MultiPolygon | { plazaAt: Point };
  paving?: "brick" | "concrete" | "pavers";
  parkTrees?: boolean;
  frontage?: Partial<FrontageStyle>;
};
export type Neighborhood = {
  name: string;
  start: { x: number; z: number; yaw: number; pitch: number };
  bounds: Bounds;
  extent: Bounds;
  labels: [name: string, x: number, z: number, kind?: "water"][];
  frontage: FrontageStyle;
  panels?: [text: string, background: string, ink: string][];
  sections?: Section[];
  landmarks?: Landmark[];
  groveSeed?: string;
  walkable?: LocationTest;
  distantScenery?: LocationTest;
  waterfront?: {
    reflective: (polygon: Polygon) => boolean;
    visible: LocationTest;
    preloadTimber: LocationTest;
    level: number;
    shoreBounds: Bounds;
    // Project map positions onto the wind exposure axis before interpolating.
    exposureAxis: Point;
    shelteredRange: Point;
  };
};
