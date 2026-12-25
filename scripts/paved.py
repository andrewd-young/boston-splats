"""Lay the drives, walks, patios and lots the City surveyed as paved ground.

Run `paved.py` to save the snapshot before the Mission Hill compiler. Another
neighborhood can pass its own bounds and snapshot.
"""
import json
from math import atan2, pi
from pathlib import Path
from random import Random
from shapely import LineString, Point, Polygon, STRtree, clip_by_rect, get_parts, make_valid, prepare, set_precision, union_all
from shapely.geometry import shape
from shapely.geometry.polygon import orient
from shapely.ops import nearest_points
from map_inputs import city_layer, project

service = 'https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services/Impervious_Surface/FeatureServer/0'
snapshot = Path('target/paved.json')


def fetch(bounds='-71.112,42.3225,-71.0935,42.3415', target=snapshot):
    city_layer(service, target, 'FID', ['TYPE'], bounds)


def areas(region):
    return [p for p in get_parts(region) if p.geom_type == 'Polygon']


def resize(region, *steps, **style):
    """Grow or shrink a region in turn with coarse corners."""
    for d in steps:
        region = region.buffer(d, quad_segs=2, **style)
    return region


def cells(region, bounds, size=60):
    """Split a city-wide outline into small cells before any costly step."""
    x0, z0, x1, z1 = bounds
    if region.is_empty:
        return
    if max(x1-x0, z1-z0) <= size:
        yield region
        return
    if x1-x0 > z1-z0:
        halves = (x0, z0, (x0+x1)/2, z1), ((x0+x1)/2, z0, x1, z1)
    else:
        halves = (x0, z0, x1, (z0+z1)/2), (x0, (z0+z1)/2, x1, z1)
    for half in halves:
        yield from cells(clip_by_rect(region, *half), half, size)


def surveyed(area, built, roads, source=snapshot):
    """Return the paving outside streets and buildings, closed against the fitted walls."""
    ground = area.difference(union_all([built, roads]))
    prepare(ground)
    paving = []
    for f in json.loads(source.read_text())['features']:
        if f['geometry'] and f['properties']['TYPE'] != 'IM-STRUCTURE':
            # Curves arrive with a point every few centimetres.
            for cell in cells(project(shape(f['geometry'])), area.bounds):
                paving += areas(make_valid(cell.simplify(.1)))
    paving = union_all([p for p in paving if ground.intersects(p)])
    # Survey footprints and fitted walls differ by up to about half a metre.
    walls = resize(built, .7)
    paving = union_all([paving, resize(paving, .7).intersection(walls)]).intersection(ground)
    return resize(paving, .3, -.3).intersection(ground).simplify(.06)


def forecourts(buildings, roads):
    """Return the walk before each street wall of a shop or apartment block."""
    strips = []
    for building in buildings:
        coords = list(orient(building).exterior.coords)
        for a, b in zip(coords, coords[1:]):
            length = Point(a).distance(Point(b))
            if length < 1:
                continue
            u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
            wall = Point((a[0]+b[0])/2, (a[1]+b[1])/2)
            gap = wall.distance(roads)
            # A wall facing the street gets closer to it a step outside.
            if gap < 9 and Point(wall.x+v, wall.y-u).distance(roads) < gap-.6:
                strips.append(Polygon([a, b, (b[0]+v*4.7, b[1]-u*4.7), (a[0]+v*4.7, a[1]-u*4.7)]))
    return union_all(strips)


def surfaces(paving, roads):
    """Split paving into asphalt wide enough to drive on and concrete walks."""
    drives = resize(paving, -1.05, 1.2, join_style='mitre').intersection(paving)
    # A drive crosses the concrete sidewalk before its own surface begins.
    asphalt = drives.difference(roads.buffer(3.6))
    # Small pads read as steps and patios.
    asphalt = union_all([p for p in areas(asphalt) if p.area > 11])
    return asphalt, paving.difference(asphalt)


def lay(paving, yards, reserved, roads):
    """Fit the paving around reserved ground. Return the lawns, asphalt and concrete."""
    paving = resize(paving.difference(reserved), -.12, .12).simplify(.03)
    lawns = resize(yards.difference(paving), -.3, .3, join_style='mitre')
    # Strips too thin to grow anything join the paving beside them.
    strips = yards.difference(lawns).intersection(resize(paving, .9))
    asphalt, concrete = surfaces(union_all([paving, *areas(strips)]), roads)
    return set_precision(lawns.simplify(.12), .05), asphalt, concrete


def mouths(asphalt, roads):
    """Return the strip each drive crosses to the curb, which stays clear of parked cars."""
    strips = []
    for edge in areas(asphalt.intersection(roads.buffer(4.2))):
        # A lot can run along a whole block. Its entrance is not recorded.
        width = edge.area/.6
        if 1.5 < width < 9:
            curb, _ = nearest_points(roads, edge.centroid)
            strips.append(LineString([edge.centroid, curb]).buffer(width/2, cap_style='flat'))
    return strips


def reached(asphalt, mapped, roads):
    """Return the ground cars can drive to and the part wide enough to be a lot."""
    # Patios and cut-off pads have no way in from the street and stay empty.
    ground = union_all([p for p in areas(resize(union_all([asphalt, mapped]), .15, -.15)) if p.distance(roads) < 5])
    lots = [p for p in areas(resize(ground, -4.6, 4.8).intersection(ground))
            if p.area > 170 and p.intersection(asphalt).area > 60]
    return ground, lots


def stalls(lots, taken, roads):
    """Yield (x, z, angle) along the edges of each lot. Each stall keeps an aisle to back into."""
    for lot in lots:
        # A mapped lane through a lot is ground to back into, not an edge to park on.
        room = lot.difference(taken)
        prepare(room)
        prepare(lot)
        fitted, lanes, edges = [], [], []
        for ring in [lot.exterior, *lot.interiors]:
            points = list(ring.simplify(.7).coords)
            edges += [(Point(a).distance(Point(b)), a, b) for a, b in zip(points, points[1:])]
        # Fill the longest edges first.
        for length, a, b in sorted(edges, reverse=True):
            if length < 5.6:
                break
            u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
            side = 1 if lot.contains(Point((a[0]+b[0])/2-v*.9, (a[1]+b[1])/2+u*.9)) else -1
            m, n = -v*side, u*side
            row = []
            count = int((length-.4)/2.7)
            for i in range(count):
                along = length/2+(i-(count-1)/2)*2.7

                def at(s, d):
                    return a[0]+u*(along+s)+m*d, a[1]+v*(along+s)+n*d
                stall, lane = [Polygon([at(-1.3, near), at(1.3, near), at(1.3, far), at(-1.3, far)])
                               for near, far in ((.35, 5.55), (5.6, 10.1))]
                x, z = at(0, 2.95)
                # Rows facing each other share a lane. Nothing parks in it.
                if (room.covers(stall) and lot.covers(lane) and Point(x, z).distance(roads) > 6
                        and not any(stall.intersects(p) for p in fitted+lanes)
                        and not any(lane.intersects(p) for p in fitted)):
                    row.append((x, z, stall, lane))
            if len(row) < 2:
                continue
            for x, z, stall, lane in row:
                fitted.append(stall)
                lanes.append(lane)
                yield x, z, atan2(m, -n)


def drive_cars(drives, parcels):
    """Yield (x, z, angle) for the one car most drives hold."""
    index = STRtree(areas(drives))
    for parcel in parcels:
        # Seed from the parcel so refitting the paving keeps its cars.
        rng = Random(f'drive:{parcel.centroid.x:.0f},{parcel.centroid.y:.0f}')
        pieces = union_all([index.geometries[i].intersection(parcel) for i in index.query(parcel, predicate='intersects')])
        for piece in areas(pieces):
            if piece.area < 14:
                continue
            chance, reverse = rng.random(), rng.random() < .5
            q = piece.buffer(-.9)
            if chance > .62 or q.is_empty:
                continue
            ring = list(piece.minimum_rotated_rectangle.exterior.coords)
            length, a, b = max((Point(a).distance(Point(b)), a, b) for a, b in zip(ring[:2], ring[1:3]))
            u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
            q = q.centroid if q.contains(q.centroid) else q.representative_point()
            body = Polygon([(q.x+u*i-v*j, q.y+v*i+u*j) for i, j in [(-2.45, -.98), (2.45, -.98), (2.45, .98), (-2.45, .98)]])
            if piece.buffer(.15).covers(body):
                yield q.x, q.y, atan2(u, -v)+(pi if reverse else 0)


if __name__ == '__main__':
    fetch()
