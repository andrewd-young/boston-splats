import type { Point } from "../../generation/geography.ts";
import type { Neighborhood } from "../../generation/neighborhood.ts";

// Targets are wall centres. Approaches keep search arrivals outside the railings.
export function newbury(first: number) {
  const panels: NonNullable<Neighborhood["panels"]> = [];
  const shops: NonNullable<Neighborhood["shopTenants"]> = [];
  const labels: NonNullable<Neighborhood["destinations"]> = [];
  function add(
    name: string,
    at: Point,
    approach: Point,
    design: Pick<(typeof shops)[number], "canopy" | "merchandise">,
    sign: (typeof panels)[number],
  ) {
    labels.push([name, ...at, approach]);
    shops.push({ at, panel: first + panels.length, ...design });
    panels.push(sign);
  }
  add("Stephanie’s on Newbury", [-147.88, -207.96], [-154.1, -208.4], { canopy: "awning" }, [
    "Stephanie’s",
    "#f1e2be",
    "#27251e",
    "italic bold 26px Georgia",
  ]);
  add("La Voile", [-177.56, -519.09], [-168.1, -519.9], { canopy: "valance" }, [
    "L A   V O I L E",
    "#152637",
    "#fff3d6",
    "23px Georgia",
  ]);
  add("Newbury Guest House", [-177.42, -511.52], [-168.1, -512.2], { canopy: "marquee" }, [
    "NEWBURY GUEST HOUSE",
    "#192920",
    "#f3d69b",
    "bold 23px Georgia",
  ]);
  add("Trident Booksellers & Cafe", [-150.3, -831.71], [-168, -829], { merchandise: "books" }, [
    "TRIDENT   Booksellers & Cafe",
    "#193c37",
    "#ffedc2",
    "bold 24px Georgia",
  ]);
  add("Newbury Comics", [-150.325, -867.345], [-168, -867.3], { merchandise: "records" }, [
    "NEWBURY COMICS",
    "#171619",
    "#fffdf3",
    "900 25px Arial",
  ]);
  labels.push(
    ["Emmanuel Church", -178.16, 441, [-154.8, 441]],
    ["Church of the Covenant", -175.6, 317, [-154.8, 311]],
  );
  return { panels, shops, labels };
}
