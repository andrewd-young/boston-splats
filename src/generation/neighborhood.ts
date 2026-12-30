import type { Home } from "../buildings/decker.ts";
import type { TreeMix } from "./trees.ts";
import type { MultiPolygon, Polygon } from "polygon-clipping";
import type { Batch } from "../render/geometry.ts";
import type { Instances } from "../render/model.ts";
import type { Lot, Point, Site, Span, Wall } from "./geography.ts";

export type DistrictData = {
  blocks: string;
  lots: string;
  details?: string;
  identities?: string;
  sidewalks?: string;
  streets: string;
  lanes?: string;
  fixtures: string;
  skyline?: string;
  core?: string;
  river?: string;
  trees?: string;
  crowns?: string;
};

type Bounds = [minX: number, minZ: number, maxX: number, maxZ: number];
type LocationTest = (x: number, z: number) => boolean;
export type FrontageBuilder = (batch: Batch, wall: Wall, near: boolean) => void;
export type StoreDesign = {
  form: "marquee" | "tiles" | "cafe" | "blade" | "diner" | "office" | "market" | "vacant";
  paint?: number;
  signAspect?: number;
  awning?: boolean;
  neighbor?: number;
  billboard?: number;
};
// A bar, club or music room. Points sit on the walls its frontage faces.
export type Venue = {
  at: Point[];
  panel: number;
  front: "pub" | "rollup" | "club";
  paint: number;
  trim?: number;
  awning?: number;
  blade?: boolean;
  width?: number;
};
// Half the width kept clear for a venue door and its jambs.
export const doorHalf = (front: Venue["front"]) => (front === "club" ? 1.35 : 0.95);
export type FrontageStyle = {
  // Fit surveyed roof forms and equipment where walkers can look down on them.
  roofscape?: boolean;
  levelFloors?: boolean;
  counterPanels?: number[];
  patioStyle?: "brasserie" | "terrace";
  restaurantChance?: number;
  retailAxis?: Point[];
  streetRetail?: boolean;
  draw?: FrontageBuilder;
  planting?: { hedgeChance: number; spireChance: number };
  lanternChance?: number;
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
  apartment?: boolean;
  sashColors?: [number, ...number[]];
  windowInset?: number;
  banner?: number;
  signSpacing?: number;
  displayBayChance?: number;
  joinFronts?: boolean;
  curtainAbove?: number;
  rowhouse?: { mansardChance: number; copper: number; stone: number };
  orielChance?: number;
  orielMinWidth?: number;
  orielPaint?: number;
  concreteCanopy?: number;
  bricks: [number, ...number[]];
  bayWidth: number;
  stoneBayWidth: number;
  floorHeight: number;
};

export type LandmarkSite = {
  onRoad?: LocationTest;
  panes?: Batch;
  anchor: Point;
  lots: readonly Lot[];
  water: MultiPolygon;
};
// Detail that repeats across a large landmark, drawn in full only near the walker.
export type LandmarkPart = {
  anchor: Point;
  reach: number;
  near: (models: Instances) => void;
  far: (batch: Batch) => void;
};
export type Landmark = {
  id: string;
  name: string;
  anchor: Point;
  replace?: string[];
  replaceAbove?: number;
  // A tiled podium may share its parcel with several independent towers.
  podium?: { buildings: Record<string, number>; draw: FrontageBuilder };
  viewDistance?: number;
  traffic?: { a: Point; b: Point; lanes: number }[];
  excavation?: Polygon;
  excavations?: MultiPolygon;
  driveways?: MultiPolygon;
  walkways?: MultiPolygon;
  inlays?: MultiPolygon;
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
  sites?: Site[];
  asset: (batch: Batch, site: LandmarkSite) => void;
  crosswalks?: [Point, Point][];
  road?: {
    lawns: Polygon[];
    sites: Site[];
    paved: Polygon[];
    cuts: Polygon[];
    furnish: (onRoad: LocationTest, place: (site: Site) => boolean) => void;
    lanes: (batch: Batch, onRoad: LocationTest, roadLevel: (x: number) => number) => void;
  };
  transit?: { color: string; a: Point; b: Point; stop?: Point; cut: Polygon; median: Polygon };
  // Height above grade, null blocks passage, undefined leaves ground unchanged.
  // Walkable areas inside a solid roof outline that keep the street paving.
  supportBounds?: Point[];
  rooftopField?: Point[];
  // A building the walker can enter. Its support takes precedence over the
  // solid lots, and the map shows its field.
  interior?: { floor: Point[]; field: Point[] };
  parts?: LandmarkPart[];
  overhead?: LocationTest;
  support?: (x: number, z: number, previous?: number) => number | null | undefined;
};
export type Section = {
  id: string;
  area: MultiPolygon | { plazaAt: Point } | { ids: string[] };
  wholeBuildings?: boolean;
  paving?: "brick" | "concrete" | "pavers";
  lawnInfill?: boolean;
  parkTrees?: boolean;
  treeMix?: TreeMix;
  lawnCare?: number;
  defaults?: FrontageStyle;
  frontage?: Partial<FrontageStyle>;
};
export type TransitRoute = {
  color: string;
  underground: boolean;
  points: Point[];
  stops: [name: string, location: Point][];
};
export type Neighborhood = {
  homes?: Record<string, Home>;
  routes?: TransitRoute[];
  stationNames?: string[];
  railStops?: string[];
  transitSigns?: { rail: string; bus: string; avenue: string; line: string };
  name: string;
  start: { x: number; z: number; yaw: number; pitch: number };
  bounds: Bounds;
  extent: Bounds;
  labels: [name: string, x: number, z: number, kind?: "water"][];
  frontage: FrontageStyle;
  destinations?: [name: string, x: number, z: number, approach?: Point][];
  shopTenants?: {
    at: Point;
    panel: number;
    cafe?: boolean;
    merchandise?: "books" | "records";
    canopy?: "awning" | "valance" | "marquee";
  }[];
  // For surveyed buildings only the listed wall centres have storefronts.
  storefronts?: Record<string, { at: Point; design: StoreDesign; panel?: number }[]>;
  shopSigns?: {
    generic: number[];
    designs?: Record<number, StoreDesign>;
    addresses: { at: Point; panel: number; design?: StoreDesign }[];
  };
  venues?: Venue[];
  stairSigns?: Record<string, number>;
  panels?: [text: string, background: string, ink: string, font?: string, lastInk?: string][];
  crosswalks?: [Point, Point][];
  sections?: Section[];
  landmarks?: Landmark[];
  lawnCare?: number;
  groveSeed?: string;
  coverage?: MultiPolygon;
  walkable?: LocationTest;
  distantScenery?: LocationTest;
  waterfront?: {
    reflective: (polygon: Polygon) => boolean;
    visible: LocationTest;
    level: number;
    shoreBounds: Bounds;
    // Project map positions onto the wind exposure axis before interpolating.
    exposureAxis: Point;
    shelteredRange: Point;
  };
};

// Local layers own a footprint and their architectural defaults. The city owns
// navigation, map-wide transit and the shared geographic frame.
export type LocalProfile = Pick<
  Neighborhood,
  | "name"
  | "lawnCare"
  | "frontage"
  | "labels"
  | "stairSigns"
  | "panels"
  | "railStops"
  | "shopSigns"
  | "venues"
  | "crosswalks"
  | "sections"
  | "landmarks"
> & { area: MultiPolygon };
