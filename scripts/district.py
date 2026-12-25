"""Offline map compiler. Python 3 + Shapely 2. Inputs and units in data/SOURCES.md."""
import csv
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from math import ceil, sin
import numpy as np
from shapely import set_precision, prepare, LineString, Point, Polygon, box, get_parts, union_all, line_merge, STRtree
from shapely.geometry.polygon import orient
from map_inputs import output, rules, scale, lon0, lat0, axis_x, axis_z, local, osm_geometry


extent = box(-1336, -1336, 696, 696)


def centerline(item):
    # SAM lines can sit beside the surveyed carriageway. Offsets move them to
    # the midpoint of the City curb lines without changing junction topology.
    dx, dz = rules.get('streetOffsets', {}).get(item['properties']['st_name'], (0, 0))
    return LineString([(x + dx, z + dz) for x, z in
                       (local(*p[:2]) for p in item['geometry']['coordinates'])])


def emit(file, kind, coords, *attrs):
    print(kind, *attrs, *(round(v, 2) for p in coords for v in p), file=file)


def split_holes(shape):
    """Yield the polygons of a shape, cut through any hole so each has one outline."""
    pending = list(get_parts(shape))
    while pending:
        p = pending.pop()
        if p.geom_type != 'Polygon':
            continue
        if p.interiors:
            x,z,u,v = p.bounds
            mid = Polygon(p.interiors[0]).representative_point().x
            for half in [box(x,z,mid,v),box(mid,z,u,v)]:
                pending.extend(get_parts(p.intersection(half)))
            continue
        yield p


def polygon(file, kind, shape):
    for part in get_parts(shape.intersection(extent)):
        if part.geom_type == 'Polygon' and part.area > .12:
            emit(file, kind, list(part.exterior.coords)[:-1])
            for hole in part.interiors:
                emit(file, 'cut'+kind, list(hole.coords)[:-1])


def polygon_rows(file, kind, shape):
    """Write every part of at least a square metre with its holes."""
    for part in get_parts(set_precision(shape, .01)):
        if part.geom_type == 'Polygon' and part.area >= 1:
            emit(file, kind, list(part.exterior.coords)[:-1])
            for hole in part.interiors:
                emit(file, 'cut'+kind, list(hole.coords)[:-1])


def walk_surfaces(paving, routes):
    # Keep the connected footprint for planting and clearance. Assign the
    # pavement separately so a junction cannot erase the incoming surfaces.
    remaining = set_precision(paving, .01)
    for kind, materials in [('walkAsphalt', {'asphalt'}),
                            ('walkConcrete', {'concrete', 'concrete:plates'}),
                            ('walkBlocks', {'paving_stones'}),
                            ('walkBrick', {'brick'}),
                            ('walkGravel', {'gravel', 'fine_gravel', 'pebblestone'}),
                            ('walkPacked', {'compacted', 'ground', 'dirt', 'earth', 'unpaved'})]:
        shapes = [path for path, surface in routes if surface in materials]
        if not shapes:
            continue
        # Absorb small deviations between the simplified outer walk and
        # each source route. Snap shared edges to the exported centimetres.
        mask = set_precision(union_all(shapes).buffer(.15, quad_segs=2).simplify(.06), .01)
        surface = remaining.intersection(mask)
        remaining = remaining.difference(mask)
        yield kind, surface


def path_surface(line, tags, widths):
    if tags.get('area') == 'yes' and line.is_ring:
        return Polygon(line)
    try:
        width = float(tags['width'].strip().removesuffix('m'))
        if not 0 < width <= 30:
            raise ValueError
        radius = scale * width / 2
    except (KeyError, ValueError):
        radius = widths.get(tags['highway'], 1.2)
        if tags.get('surface') in ('dirt', 'earth'):
            # An informal tread widens and wanders independently on each
            # side. Keep any surveyed width or explicit area intact.
            def edge(ring):
                for x, z in ring.segmentize(.6).coords:
                    centre = line.interpolate(line.project(Point(x, z)))
                    wear = (.16*sin(.54*x+.78*z) + .11*sin(1.44*x-.37*z)
                            + .08*sin(2.19*z-.68*x) + .05*sin(3.67*x+3.46*z))
                    yield x + wear*(x-centre.x), z + wear*(z-centre.y)
            shape = line.buffer(radius, quad_segs=3)
            return Polygon(list(edge(shape.exterior)),
                           [list(edge(hole)) for hole in shape.interiors]).buffer(0).simplify(.026)
    return line.buffer(radius, quad_segs=3)


def multipolygon(lines, parts):
    def rings(inner):
        joined = line_merge(union_all([lines[k] for k, role in parts if (role == 'inner') == inner]))
        return union_all([Polygon(p) for p in get_parts(joined) if p.is_ring])
    return rings(False).difference(rings(True))


def mapped_parks(files, boundary, widths, corridors):
    """Read all public green space in the supplied extracts, regardless of name."""
    ways, lines, relations = osm_geometry(files)
    greens, paths, hard, water, public = [], [], [], [], []

    def green(tags):
        return (tags.get('leisure') in ('park', 'common', 'garden') or
                tags.get('landuse') in ('grass', 'meadow', 'recreation_ground') or
                tags.get('natural') == 'grassland' or tags.get('surface') == 'grass')

    def area(shape, tags):
        if tags.get('access') in ('private', 'no') or tags.get('building') or \
                tags.get('leisure') in ('pitch', 'playground', 'sports_centre') or \
                tags.get('amenity') in ('parking', 'fountain') or \
                tags.get('surface') in ('asphalt', 'concrete', 'paving_stones', 'brick'):
            hard.append(shape)
        elif tags.get('natural') == 'water':
            water.append(shape)
        elif green(tags):
            greens.append(shape)
            if tags.get('leisure') in ('park', 'common') or tags.get('landuse') == 'recreation_ground':
                public.append(shape)

    members = set()
    for parts, tags in relations.values():
        if not green(tags) or not parts or any(k not in lines for k, _ in parts):
            continue
        area(multipolygon(lines, parts), tags)
        members.update(k for k, role in parts if role != 'inner')
    for key, line in lines.items():
        tags = ways[key][1]
        highway = tags.get('highway')
        if tags.get('tunnel') == 'yes' or tags.get('bridge') == 'yes':
            continue
        if highway in widths or highway == 'steps':
            if tags.get('access') not in ('private', 'no'):
                paths.append(path_surface(line, tags, widths))
        elif line.is_ring and key not in members:
            area(Polygon(line), tags)
    parks = union_all(greens).intersection(boundary)
    def within(parts):
        return union_all([p for p in parts if p.intersects(parks)]).intersection(parks)
    walks = union_all([p for p in paths if p.intersects(parks) or p.intersects(corridors)])
    return (parks, walks.intersection(parks.union(corridors)), within(hard), within(water),
            union_all(public).intersection(boundary))


def park_layers(terrain):
    # Explicit plans provide surveyed or designed subareas, including paving
    # by omission. Elsewhere infer unclassified park interiors as grass.
    plan = {}
    lines = (output / rules['parkPlan']).read_text().splitlines() if rules.get('parkPlan') else []
    for line in lines:
        if line.startswith(('#', 'road')) or not line:
            continue
        kind, *coords = line.split()
        values = [float(v) * scale for v in coords]
        plan.setdefault(kind, []).append(Polygon(zip(values[::2], values[1::2])))
    authored = union_all([p for group in plan.values() for p in group]).convex_hull
    reserved = union_all([box(*coords) for kind, *coords in rules['rectangles'] if kind == 'grass'])
    urban = box(*rules['streetBounds']).difference(Polygon(rules['waterfront']['lawn'])).difference(reserved.buffer(3))
    parks, paths, hard, water, public = mapped_parks(sorted(source.glob('*.osm')), urban,
                                            rules['waterfront']['pathHalfWidths'], reserved)
    # Fill gaps in partial extracts only where the promenade has no mapped centerline.
    for x, start, end, width in rules['promenades']:
        axis = LineString([(x,start),(x,end)])
        gaps = axis.difference(paths)
        for segment in get_parts(gaps):
            if segment.length > 0:
                paths = paths.union(segment.buffer(width/2, cap_style='square'))
    polygon(terrain, 'park', public.union(reserved).union(authored).simplify(.14))
    polygon(terrain, 'plaza', authored)
    # Keep the actual park perimeter and use plan lawns inside the piazza.
    grass = parks.difference(authored).union(union_all(plan.get('grass', [])))
    polygon(terrain, 'grass', grass.difference(hard).simplify(.14))
    polygon(terrain, 'path', paths.difference(authored).union(union_all(plan.get('path', []))).simplify(.15))
    polygon(terrain, 'basin', water.difference(authored).union(union_all(plan.get('basin', []))))
    polygon(terrain, 'deck', union_all(plan.get('deck', [])))


def streetscape(terrain, routes, streets, footprints, trunks, reserved):
    """Fit oriented slots against the other roads and actual clear depth."""
    from math import atan2, pi
    obstacles = STRtree(footprints + trunks + [reserved])
    buildings = STRtree(footprints)
    network = STRtree(streets)
    pads = {}
    def near_pads(point):
        x,z = int(point.x//16),int(point.y//16)
        for i in range(x-1,x+2):
            for j in range(z-1,z+2):
                yield from pads.get((i,j),[])
    for key, index, line, width, alley, flow in routes:
        def free(shape, gap):
            return (not len(obstacles.query(shape, predicate='dwithin', distance=gap))
                    and all(j == index for j in network.query(shape, predicate='dwithin', distance=1.2)))
        def station(d, side):
            p, a, b = line.interpolate(d), line.interpolate(d-1), line.interpolate(d+1)
            dx, dz = (b.x-a.x)/a.distance(b), (b.y-a.y)/a.distance(b)
            def at(s, depth):
                return (p.x + s*dx + depth*side*dz, p.y + s*dz - depth*side*dx)
            return at, atan2(dx, -dz)
        # Distances from the centerline are positive toward this curb.
        edges = deck_edges.get(key)
        for side in (-1, 1):
            # Negative edge widths reserve parking. A deck has no planting strip.
            if edges and edges[0 if side < 0 else 1] >= 0:
                continue
            if alley:
                # Reserve gaps for service access. Where a pair of bays fits,
                # extend the actual asphalt so grade, curbs and cars agree.
                for i, d in enumerate(range(15, int(line.length)-12, 10)):
                    at, yaw = station(d, side)
                    for depth, half, count in [(5.55, 2.96, 2), (2.58, 3.24, 1)]:
                        edge = width + depth
                        pad = Polygon([at(s,t) for s,t in [(-half,width-.38),(half,width-.38),
                                                          (half,edge),(-half,edge)]])
                        if not free(pad, .8) or not free(Point(at(0, width)), .55):
                            continue
                        if any(pad.intersects(other) for other in near_pads(pad.centroid)):
                            continue
                        pads.setdefault((int(pad.centroid.x//16),int(pad.centroid.y//16)),[]).append(pad)
                        polygon(terrain,'road',pad)
                        for j in range(count):
                            x,z = at((j-.5)*2.84 if count==2 else 0, width+depth/2)
                            angle = yaw - side*pi/2 if count==2 else yaw
                            emit(terrain,'bay',[(x,z)],f'{key}:{side}:{i}:{j}',round(angle,5),count)
                        break
                continue
            if width < 3.85 and side != (flow or 1):
                continue
            pitch = rules["parking"]["spacing"]
            for i in range(int((line.length-18)/pitch)):
                d = 9+(i+.5)*pitch
                at, yaw = station(d, side)
                slot = LineString([at(-3,width-1.25),at(3,width-1.25)])
                if not free(slot,1.08) or not streets[index].covers(slot.buffer(1.05)):
                    continue
                if not free(LineString([at(-3,width),at(3,width)]),.24):
                    continue
                depth = 0 if edges else next((s for s in (3.6, 2.8, 1.9, 1.2)
                    if free(Polygon([at(-3,width),at(3,width),at(3,width+s),at(-3,width+s)]),.12)),0)
                emit(terrain,'curb', [at(0,width)], f'{key}:{side}:{i}',round(yaw,5),side,flow,depth)
        if alley:
            previous = None
            # Use unoccupied gaps between driveways for modest service furniture.
            side = 1 if key % 2 else -1
            for i,d in enumerate(range(20,int(line.length)-10,10)):
                for sign in (-side,side):
                    at, yaw = station(d,sign)
                    point = Point(at(0,width+1.42))
                    if not free(point,1.18) or any(point.distance(p)<1.14 for p in near_pads(point)):
                        continue
                    emit(terrain,'gapsite',point.coords,f'{key}:{sign}:{i}',int(sign!=side),round(yaw,5))

            for d in range(11,int(line.length)-8,25):
                for shift in (0,2,-2,4,-4,6,-6):
                    at, yaw = station(d+shift,side)
                    point = Point(at(0,width+.48))
                    if not free(point,.58) or any(point.distance(p)<.35 for p in near_pads(point)):
                        continue
                    emit(terrain,'pole',point.coords,round(yaw,5))
                    # Find the first facade across the lane for a service drop.
                    ray = LineString([point, at(1.8,-width-12)])
                    hits = [ray.intersection(footprints[j]) for j in buildings.query(ray,predicate='intersects')]
                    if hits:
                        distance = min(point.distance(hit) for hit in hits)
                        if distance > 4:
                            emit(terrain,'drop',[point.coords[0],ray.interpolate(distance).coords[0]])
                    if previous and previous.distance(point)<39:
                        span = LineString([previous,point])
                        if not len(buildings.query(span,predicate='dwithin',distance=.5)):
                            emit(terrain,'wire',span.coords)
                    previous = point
                    break


def write_buildings(plan, lots, terrain, footprints, records, roads, alleys, square_ids, buildings):
    tree = STRtree(footprints)
    service = STRtree(alleys)
    for shape,(key,h) in zip(footprints, records):
        emit(plan,key,list(shape.exterior.coords)[:-1],h)
        if key in buildings['custom']:
            continue
        passage = buildings.get('passages', {}).get(key)
        if passage:
            opening, clearance = passage
            soffit = shape.intersection(opening)
            emit(terrain,'passage',list(soffit.exterior.coords)[:-1],key,clearance)
            for side in get_parts(opening.boundary.intersection(shape)):
                emit(lots,'stone',[side.coords[0],side.coords[-1]],key,clearance,0,0)
        coords = list(shape.exterior.coords)
        for a,b in zip(coords,coords[1:]):
            edge = LineString([a,b])
            if edge.length < .18:
                continue
            u,v = (b[0]-a[0])/edge.length, (b[1]-a[1])/edge.length
            if key in square_ids:
                continue
            # Probe just outside the wall. Split wherever a neighbor starts
            # or ends so a partial overlap cannot erase an exposed return.
            probe = LineString([(x+v*.025, z-u*.025) for x,z in (a,b)])
            cuts = {0., edge.length}
            neighbors = []
            if passage:
                for section in get_parts(edge.intersection(opening)):
                    if section.length > .01:
                        l,r = sorted(edge.project(Point(c)) for c in (section.coords[0],section.coords[-1]))
                        cuts.update((l,r))
                        neighbors.append((l,r,clearance))
            for j in tree.query(probe, predicate='intersects'):
                if footprints[j] is shape:
                    continue
                for part in get_parts(probe.intersection(footprints[j])):
                    if part.geom_type != 'LineString' or part.length < .01:
                        continue
                    l,r = sorted(probe.project(Point(c)) for c in (part.coords[0],part.coords[-1]))
                    cuts.update((l,r))
                    neighbors.append((l,r,records[j][1]))
            spans = []
            for left,right in zip(sorted(cuts),sorted(cuts)[1:]):
                base = max((y for l,r,y in neighbors if l < (left+right)/2 < r),default=0)
                if spans and spans[-1][2] == base:
                    spans[-1] = (spans[-1][0], right, base)
                else:
                    spans.append((left,right,base))
            for left,right,base in spans:
                if base >= h or right-left < .075:
                    continue
                n = ceil((right-left)/12)
                for i in range(n):
                    start,end,mid = [edge.interpolate(left+(right-left)*t/n) for t in (i,i+1,i+.5)]
                    reach = buildings.get('deepFrontage', {}).get(key, 18)
                    face = LineString([mid,(mid.x+v*reach,mid.y-u*reach)]).intersects(roads)
                    if key in buildings.get('pedestrian', ()) and i == n//2:
                        face = True
                    style = 'stone' if key in buildings['stone'] else 'brick'
                    if h > buildings['glassAbove']:
                        style = 'glass'
                    if face and style == 'brick' and any(
                        lo < mid.x < hi for lo, hi in buildings['shopBandsX']
                    ):
                        style='shop'
                    if not base and style == 'brick' and h >= 8 and end.distance(start) > 4:
                        ray = LineString([mid,(mid.x+v*16,mid.y-u*16)])
                        if len(service.query(ray, predicate='intersects')):
                            landing = LineString([mid,(mid.x+v*1.65,mid.y-u*1.65)]).buffer(1.9, cap_style='flat')
                            if all(footprints[j] is shape for j in tree.query(landing,predicate='intersects')):
                                emit(terrain,'rear',[start.coords[0]],key)
                    emit(lots,style,[start.coords[0],end.coords[0]],key,h,base,int(face))
    return tree


# Paired survey lines on an overpass describe a single deck. Keep the
# lower carriageway outside the covered area, independent of its name.
decks = [d for g in rules['gradeSeparations'] for d in g['decks']]
deck_edges = {d['segments'][0]: d['lanes'][2:4] for d in decks}
# Huntington follows its surveyed curbs instead of a buffered centerline.
avenue = json.loads((output/'huntington.json').read_text())
replaced = {key for deck in decks for key in deck['segments']} | set(avenue['replace'])
covered = {key: box(*g['cover']) for g in rules['gradeSeparations'] for key in g['lower']}


def street_area(line, part, key, width):
    # Fit the right-hand edge to surveyed curbs where the avenue lists them.
    edge = avenue['outer'].get(str(key))
    if not edge:
        return part.buffer(width, quad_segs=3)
    along, reach = zip(*edge)
    stops = sorted({0, part.length, *(u-line.project(Point(part.coords[0])) for u in along)})
    stops = [u for u in stops if 0 <= u <= part.length]
    curb = []
    for u in stops:
        a, b = part.interpolate(max(0, u-.5)), part.interpolate(min(part.length, u+.5))
        p, n = part.interpolate(u), a.distance(b)
        d = float(np.interp(line.project(p), along, reach))
        curb.append((p.x+(b.y-a.y)/n*d, p.y-(b.x-a.x)/n*d))
    right = Polygon([*part.coords, *reversed(curb)]).buffer(0)
    return union_all([part.buffer(width, single_sided=True, quad_segs=3), right,
                      part.buffer(min(width, *reach), quad_segs=3)])


highways = json.loads((output/'back-bay/highways.json').read_text())
special = {key for road in highways['corridors'] for key in road['replace']}


def separate(attrs):
    # Underground routes must never contribute asphalt to the street union.
    return (attrs['segment_id'] in special or attrs['segment_id'] in highways['covered']
            or attrs['hwy_num'] in highways['buriedRoutes'].get(attrs['cfcc'], ())
            or (attrs['cfcc'] in highways['rampClasses'] and min(attrs['f_zlev'], attrs['t_zlev']) < 0))


def city():
    terrain = (output/'district.txt').open('w')
    lots = (output/'blocks.txt').open('w')
    widths = rules['streetHalfWidths']
    lamps = rules['lamps']
    parking = rules['parking']
    buildings = rules['buildings']
    streets = []
    routes = []
    alleys = []
    street_edges = []
    lighting = []
    trunks = []
    district = box(*rules['streetBounds'])
    square = rules['square']
    square_trees = box(*square['treeBounds'])
    square_street = box(*square['streetBounds'])
    # Only keep the study's foreground. Background models need walk-up
    # detail now that the player can reach them from adjoining streets.
    core = box(*square['roofBounds'])
    square_ids = set()
    for line in (output / square['roofs']).read_text().splitlines():
        if not line or line.startswith('#'):
            continue
        key, _, _, *coords = line.split()
        if core.intersects(Polygon(zip(map(float,coords[::2]),map(float,coords[1::2])))):
            square_ids.add(key)
    (output / 'square-ids.txt').write_text(''.join(key+'\n' for key in sorted(square_ids)))
    clear = union_all([box(*bounds) for bounds in rules['clearZones']])
    for item in json.loads((source/'bb-sam.json').read_text())['features']:
        if not item['geometry']:
            continue
        name = item['properties']['st_name']
        line = centerline(item)
        if not district.intersects(line) or line.length < .1:
            continue
        for part in get_parts(line.intersection(district)):
            if part.geom_type != 'LineString':
                continue
            attrs = item['properties']
            key = attrs['segment_id']
            if key in replaced or separate(attrs):
                continue
            if key in covered:
                streets.append(street_area(line, part, key, widths.get(name, 5.6)).difference(covered[key]))
                continue
            alley = attrs['cfcc'] in parking['serviceClasses']
            width = parking['serviceHalfWidth'] if alley else widths.get(name, 5.6 if name else 3.2)
            streets.append(street_area(line, part, key, width))
            # Roof outlines include eaves and elevated structures. Keep a
            # margin for trim at street level, including in service alleys.
            if (alley or attrs['cfcc'] in rules['surfaceClasses']) and not (
                    attrs['f_zlev'] or attrs['t_zlev']):
                street_edges.append(streets[-1])
            if alley:
                alleys.append(part)
            if (alley or (attrs['cfcc'] in parking['classes'] and name and
                          width <= parking['maxHalfWidth'] and not attrs['f_zlev'] and not attrs['t_zlev'])):
                flow = {'FT':1,'TF':-1}.get(attrs['oneway'],0)
                routes.append((attrs['segment_id'],len(streets)-1,part,width,alley,flow))
            if (name in widths or name in lamps['crossStreets']) and name not in lamps['exclude']:
                if part.length > lamps['minLength']:
                    lighting.append((name, part, width))
    for deck in decks:
        axis = LineString(deck['axis'])
        if min(deck['lanes'][2:4]) < 0:
            routes.append((deck['segments'][0], len(streets), axis, deck['halfWidth'], False, 0))
        streets.append(axis.buffer(deck['halfWidth'], quad_segs=3))
    for road in highways['corridors']:
        if not road.get('rise'):
            streets.append(LineString(road['axis']).buffer(road['width'], quad_segs=3))
    roads = union_all(streets)
    for road in streets:
        polygon(terrain, 'road', road.simplify(.18))
    for kind, *bounds in rules['rectangles']:
        polygon(terrain, kind, box(*bounds))
    park_layers(terrain)
    footprints = []
    records = []
    clearance = union_all(street_edges).buffer(.65, quad_segs=2)
    prepare(clearance)
    for path in sorted(source.glob('bb-roofs-*.json')):
        for item in json.loads(path.read_text())['features']:
            tags = item['attributes']
            shape = Polygon([local(*v) for v in item['geometry']['rings'][0]]).buffer(0)
            h = (tags['Bld_Height_Ft'] or 0)*.3048*scale
            for part in get_parts(shape):
                if part.area < 4:
                    continue
                footprint = part.simplify(.84)
                key = tags['BLD_ID']
                trim = key not in square_ids and key not in buildings['custom'] and clearance.intersects(footprint)
                if trim:
                    footprint = footprint.difference(clearance)
                for block in get_parts(footprint):
                    if not trim or block.area >= 4:
                        footprints.append(orient(block))
                        records.append((key,round(h if h>2 else 12,1)))
    plan=(output/'lots.txt').open('w')
    tree = write_buildings(plan, lots, terrain, footprints, records, roads, alleys, square_ids, buildings)
    with (source/'bbtrees.csv').open(encoding='utf-8-sig') as file:
        for row in csv.DictReader(file):
            if not row['neighborhood'].startswith(rules['treeNeighborhood']) or not row['x_longitude']:
                continue
            p=Point(local(row['x_longitude'],row['y_latitude']))
            if clear.contains(p) or square_trees.contains(p):
                continue
            if not district.contains(p) or roads.contains(p) or len(tree.query(p,predicate='within')):
                continue
            trunks.append(p)
            emit(lots,'tree',p.coords,round(min(5.0,2+.11*float(row['dbh'] or 0)),2))


    streetscape(terrain,routes,streets,footprints,trunks,square_street)

    # Resolve sites against all roads, including crossing streets, before
    # writing them. Keep the sidewalk rhythm when a trunk blocks one post.
    obstacles = STRtree(footprints + trunks + [square_street])
    asphalt = STRtree(streets)
    gap = lamps['minGap']
    cells = {}
    def place(kind, p):
        i, j = int(p.x // gap), int(p.y // gap)
        if any(p.distance(q) < gap for a in range(i-1,i+2) for b in range(j-1,j+2)
               for q in cells.get((a,b), [])):
            return False
        if (len(obstacles.query(p, predicate='dwithin', distance=1.65)) or
                len(asphalt.query(p, predicate='dwithin', distance=.85))):
            return False
        cells.setdefault((i,j), []).append(p)
        emit(lots, kind, p.coords)
        return True

    for x, start, end, offset, pitch in lamps['promenades']:
        for z in range(start, end, pitch):
            place('globe', Point(x + offset, z))
    for name, part, width in lighting:
        count = max(1, round(part.length / lamps['spacing']))
        interval = lamps['rackInterval'].get(name)
        for i in range(2 * count):
            side = 1 if i % 2 else -1
            offset = side * (width + lamps['setback'])
            kind = 'globe' if name in lamps['globes'] else 'lamp'
            if interval and i % interval == 0:
                kind = 'rack'
            for shift in (0, 2, -2, 4, -4):
                d = (i + .5) * part.length / (2 * count) + shift
                if not 1 < d < part.length - 1:
                    continue
                a, b = part.interpolate(d-1), part.interpolate(d+1)
                p = part.interpolate(d)
                site = Point(p.x + offset * (a.y-b.y)/2, p.y + offset * (b.x-a.x)/2)
                if not clear.contains(site) and place(kind, site):
                    break


def waterfront():
    nodes,ways,relations={},{},{}
    water = rules['waterfront']
    skyline_bounds = box(*water['skylineBounds'])
    paths = box(*water['pathBounds'])
    for name in water['sources']:
        for obj in ET.parse(source / name).getroot():
            key=obj.get('id')
            if obj.tag=='node':
                nodes[key]=local(obj.get('lon'),obj.get('lat'))
            if obj.tag=='way':
                ways[key]=([n.get('ref') for n in obj.findall('nd')],
                           {t.get('k'):t.get('v') for t in obj.findall('tag')})
            if obj.tag=='relation':
                relations[key]=[(m.get('ref'),m.get('role')) for m in obj.findall('member')]
    def line(key):
        return LineString([nodes[i] for i in ways[key][0]])
    def rings(role):
        return [Polygon(p) for p in get_parts(line_merge(union_all(
            [line(k) for k,r in relations[water['riverRelation']] if r==role])))]
    river=union_all(rings('outer')).difference(union_all(rings('inner')))
    out=(output/'waterfront.txt').open('w')
    # Retain the near Cambridge skyline as a separate derived OSM layer.
    skyline=(output/'cambridge.txt').open('w')
    for key,(_,tags) in ways.items():
        if 'building' not in tags:
            continue
        shape=line(key)
        if not shape.is_ring:
            continue
        p=Polygon(shape)
        if (not skyline_bounds.contains(p.centroid) or p.area < water['minimumArea']
                or river.contains(p.centroid)):
            continue
        try:
            h=float(tags.get('height',0))*scale or float(tags.get('building:levels',5))*3.8
        except ValueError:
            h=20
        emit(skyline,'mass',list(orient(p.simplify(1.1)).exterior.coords)[:-1],round(h,1))
    polygon(out, 'shore', Polygon(water['lawn']))
    routes = []
    for k, (_, tags) in ways.items():
        width = water['pathHalfWidths'].get(tags.get('highway'))
        if width and tags.get('bridge') != 'yes' and tags.get('tunnel') != 'yes' and tags.get('access') not in ('no','private'):
            route = line(k).simplify(.36)
            if route.intersects(paths):
                path = path_surface(route,tags,water['pathHalfWidths']).intersection(paths)
                polygon(out, 'path', path)
                routes.append((path, tags.get('surface')))
    paving = union_all([path for path,_ in routes])
    for kind, surface in walk_surfaces(paving.buffer(.04, quad_segs=1), routes):
        polygon(out, kind, surface)
    polygon(out, 'basin', river.simplify(.42))
    polygon(out, 'basin', Polygon(line(water['lagoonWay'])).simplify(.32))
    low = water['lowDeck']
    for k in low['ways']:
        emit(out, 'span', line(k).coords, low['halfWidth'], low['height'], low['height'])
    ramp = water['switchback']
    path = [ramp['landing'], line(ramp['ways'][0]).coords[0]]
    path.extend(line(k).coords[-1] for k in ramp['ways'])
    for a,b,y0,y1 in zip(path,path[1:],ramp['heights'],ramp['heights'][1:]):
        emit(out,'ramp',[a,b],ramp['halfWidth'],y0,y1)
    bridge = water['overpasses']
    for route in bridge['routes'].values():
        chain = line_merge(union_all([line(k) for k in route])).simplify(.4)
        for part in get_parts(chain):
            coords=list(part.coords)
            if len(coords)==2:
                coords.insert(1,part.interpolate(.5,normalized=True).coords[0])
            for a,b in zip(coords,coords[1:]):
                def rise(p):
                    d=part.project(Point(p))
                    return min(bridge['height'], min(d, part.length-d)*bridge['slope'])
                emit(out,'span',[a,b],bridge['halfWidth'],round(rise(a),2),round(rise(b),2))


if __name__ == "__main__":
    source = Path(sys.argv[1])
    city()
    waterfront()
