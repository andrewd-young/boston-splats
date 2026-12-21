import type { MultiPolygon, Polygon } from "polygon-clipping";
import type { Point } from "./geography.ts";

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
  orielChance?: number;
  bricks: [number, ...number[]];
  bayWidth: number;
  stoneBayWidth: number;
  floorHeight: number;
};

export type Neighborhood = {
  name: string;
  start: { x: number; z: number; yaw: number; pitch: number };
  bounds: Bounds;
  extent: Bounds;
  labels: [name: string, x: number, z: number, kind?: "water"][];
  frontage: FrontageStyle;
  brickPaving?: MultiPolygon;
  groveSeed?: string;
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
