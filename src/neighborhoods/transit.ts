import type { Point } from "../generation/geography.ts";
import type { TransitRoute } from "../generation/neighborhood.ts";
export const portal: Point = [600, -1150];
// Schematic subway alignments in the same local metres as the street survey.
export const green = "#106542",
  orange = "#bd5107";
const copley: Point = [-58, -53],
  hynes: Point = [-135, -942],
  arlington: Point = [-74, 527],
  prudential: Point = [282, -550],
  symphony: Point = [489, -919],
  ruggles: Point = [1006, -1501],
  massAve: Point = [657, -837],
  backBay: Point = [265, -20];

export const routes: TransitRoute[] = [
  {
    color: green,
    underground: true,
    points: [
      [-270, -1510],
      [-146, -1120],
      hynes,
      [-84, -840],
      [-75, -260],
      copley,
      arlington,
      [-74, 594],
    ],
    stops: [
      ["Hynes", hynes],
      ["Copley", copley],
      ["Arlington", arlington],
    ],
  },
  {
    color: green,
    underground: true,
    points: [copley, [4, -126], [156, -296], prudential, symphony, [566, -1063], portal],
    stops: [
      ["Prudential", prudential],
      ["Symphony", symphony],
    ],
  },
  {
    color: orange,
    underground: true,
    points: [
      [177, 594],
      [205, 247],
      backBay,
      [384, -295],
      massAve,
      [873, -1250],
      ruggles,
      [1090, -1655],
    ],
    stops: [
      ["Back Bay", backBay],
      ["Mass Ave", massAve],
      ["Ruggles", ruggles],
    ],
  },
];
