"""Lay the drives, walks, patios and lots the City surveyed as paved ground.

Run `paved.py fetch` to save the snapshot before the Mission Hill compiler, which
lays its own lots. For every other neighborhood, `paved.py lay` reads the ground
saved by `ground.ts bare` after their compilers and writes data/lots-paving.txt.
"""
import json
import sys
from math import atan2, pi
from pathlib import Path
from random import Random
from shapely import LineString, MultiPoint, Point, Polygon, STRtree, clip_by_rect, get_parts, make_valid, prepare, set_precision, union_all
from shapely.geometry import shape
from shapely.geometry.polygon import orient
from shapely.ops import nearest_points
from map_inputs import city_layer, osm_geometry, project, saved_ground

service = 'https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services/Impervious_Surface/FeatureServer/0'
snapshot = Path('target/paved.json')


def fetch(bounds='-71.112,42.3225,-71.0598,42.3625'):
    city_layer(service, snapshot, 'FID', ['TYPE'], bounds)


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


def surveyed(area, built, roads):
    """Return the paving outside streets and buildings, closed against the fitted walls."""
    ground = area.difference(union_all([built, roads]))
    prepare(ground)
    paving = []
    for f in json.loads(snapshot.read_text())['features']:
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
    prepare(roads)
    for building in buildings:
        coords = list(orient(building).exterior.coords)
        for a, b in zip(coords, coords[1:]):
            length = Point(a).distance(Point(b))
            if length < 1:
                continue
            u, v = (b[0]-a[0])/length, (b[1]-a[1])/length
            wall = Point((a[0]+b[0])/2, (a[1]+b[1])/2)
            if not roads.dwithin(wall, 9):
                continue
            gap = wall.distance(roads)
            # A wall facing the street gets closer to it a step outside.
            if Point(wall.x+v, wall.y-u).distance(roads) < gap-.6:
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


def fit_yards(paving, yards, reserved, roads):
    """Fit the paving around reserved ground. Return the lawns, asphalt and concrete."""
    paving = resize(paving.difference(reserved), -.12, .12).simplify(.03)
    lawns = resize(yards.difference(paving), -.3, .3, join_style='mitre')
    # Strips too thin to grow anything join the paving beside them.
    strips = yards.difference(lawns).intersection(resize(paving, .9))
    asphalt, concrete = surfaces(union_all([paving, *areas(strips)]), roads)
    return set_precision(lawns.simplify(.12), .05), asphalt, concrete


def entrances(asphalt, roads):
    """Yield the outer edge, curb point and width of each drive that meets a street."""
    for edge in areas(asphalt.intersection(roads.buffer(4.2))):
        # A lot can run along a whole block. Its entrance is not recorded.
        width = edge.area/.6
        if 1.5 < width < 9:
            curb, _ = nearest_points(roads, edge.centroid)
            yield edge.centroid, curb, width


def mouths(asphalt, roads):
    """Return the strip each drive crosses to the curb, which stays clear of parked cars."""
    return [LineString([edge, curb]).buffer(width/2, cap_style='flat') for edge, curb, width in entrances(asphalt, roads)]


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


def fit_cars(asphalt, ground, lots, taken, roads, parcels):
    """Return the stalls in each lot and the cars standing in drives."""
    # A car in a drive sits clear of the sidewalk.
    drives = asphalt.intersection(ground).difference(union_all([union_all(lots).buffer(1), taken, roads.buffer(5.4)]))
    return list(stalls(lots, taken, roads)), list(drive_cars(drives, parcels))


def vehicle_ways(files):
    """Read alleys, the ground other service ways and mapped lots cover, and public streets."""
    ways, lines, _ = osm_geometry(files)
    alleys, served, streets = [], [], []
    for key, line in lines.items():
        tags = ways[key][1]
        if tags.get('tunnel', 'no') != 'no' or tags.get('covered') == 'yes' or tags.get('bridge', 'no') != 'no':
            continue
        way, service = tags.get('highway'), tags.get('service')
        if way == 'service':
            if service == 'alley':
                alleys.append(line)
            # Cars park on both sides of an aisle. Other drives serve their own width.
            served.append(line.buffer({'alley': 20, 'parking_aisle': 8.5}.get(service, 4), quad_segs=2))
        elif way in ('primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'trunk', 'motorway'):
            streets.append(line.buffer(6.5, quad_segs=2))
        elif tags.get('amenity') == 'parking' and tags.get('parking', 'surface') == 'surface' and line.is_ring:
            served.append(Polygon(line).buffer(0))
    return union_all(alleys), union_all(served), union_all(streets)


def lay_city(files, target=Path('data/lots-paving.txt')):
    """Pave the ground vehicles reach outside the hill. A plaza or a court looks the
    same in the survey, so an alley, a service way or a mapped lot must serve it."""
    # These read other compiled inputs, and the hill compiler imports this module.
    from assessments import snapshot as assessed
    from crowns import hill
    from district import polygon_rows
    from hill_sites import site
    from identity import parcels
    tree, _ = parcels(json.loads(assessed.read_text()))
    saved, layer = saved_ground('ground-bare')
    roads, built = layer('roads'), layer('roofs')
    alleys, served, public = vehicle_ways(files)
    lanes = alleys.buffer(4)
    streets = roads.difference(lanes)
    area = layer('coverage').difference(hill)
    paving = surveyed(area, built, union_all([streets.buffer(2.5), roads]))
    fronts = forecourts([Polygon(rings[0]) for rings in saved['roofs']], streets)
    # A lamp, bench or pole already placed marks ground no car uses.
    fixtures = MultiPoint(saved['fixtures']).buffer(.8, quad_segs=1)
    kept = union_all([fronts, public, fixtures, *map(layer, ('parks', 'walks', 'slabs', 'water', 'parking', 'pitches', 'landings'))])
    asphalt, _ = surfaces(paving.difference(kept), streets)
    lots = areas(asphalt.intersection(served))
    # A piece must open onto an alley, or onto a street through its own sidewalk.
    asphalt = union_all([p for p in lots if p.area > 11 and p.distance(roads) < 5])
    mapped = roads.intersection(alleys.buffer(8))
    ground, wide = reached(asphalt, mapped, roads)
    rows, parked = fit_cars(asphalt, ground, wide, union_all([roads, fixtures]), streets, tree.geometries)
    with target.open('w') as file:
        polygon_rows(file, 'lotPaving', set_precision(asphalt.simplify(.06), .05))
        for x, z, angle in rows:
            site(file, 'stall', (x, z), angle)
        for x, z, angle in [r for r in rows if occupied(*r[:2])]+parked:
            site(file, 'lotCar', (x, z), angle)
        # The curb rows are already written, so name the ground their cars leave open.
        for _, curb, width in entrances(asphalt, streets):
            print('mouth', *[round(v, 2) for v in (curb.x, curb.y, width/2)], file=file)
    print(round(asphalt.area), 'm2 asphalt', len(rows), 'stalls', len(parked), 'cars in drives')


def occupied(x, z):
    return Random(f'lot:{x:.0f}:{z:.0f}').random() < .62


if __name__ == '__main__':
    {'fetch': fetch, 'lay': lambda *files: lay_city(files)}[sys.argv[1]](*sys.argv[2:])
