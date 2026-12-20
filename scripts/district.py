"""Offline map compiler. Python 3 + Shapely 2. Inputs and units in data/SOURCES.md."""
import csv
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from math import ceil
from shapely import LineString, Point, Polygon, box, get_parts, union_all, line_merge, STRtree
from shapely.geometry.polygon import orient

source = Path(sys.argv[1])
output = Path('data')
rules = json.loads((output / 'back-bay.json').read_text())
scale = rules['scale']
lon0, lat0 = rules['origin']
axis_x, axis_z = rules['axis']
extent = box(-1336, -1336, 696, 696)


def local(lon, lat):
    east = (float(lon) - lon0) * 82390
    north = (float(lat) - lat0) * 111100
    return (scale * (axis_x * east - axis_z * north), scale * (axis_z * east + axis_x * north))


def emit(file, kind, coords, *attrs):
    print(kind, *attrs, *(round(v, 2) for p in coords for v in p), file=file)


def polygon(file, kind, shape):
    for part in get_parts(shape.intersection(extent)):
        if part.geom_type == 'Polygon' and part.area > .12:
            emit(file, kind, list(part.exterior.coords)[:-1])
            for hole in part.interiors:
                emit(file, 'cut'+kind, list(hole.coords)[:-1])


def city():
    terrain = (output/'district.txt').open('w')
    lots = (output/'blocks.txt').open('w')
    widths = rules['streetHalfWidths']
    lamps = rules['lamps']
    parking = rules['parking']
    buildings = rules['buildings']
    streets = []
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
        line = LineString([local(*p[:2]) for p in item['geometry']['coordinates']])
        if not district.intersects(line) or line.length < .1:
            continue
        for part in get_parts(line.intersection(district)):
            if part.geom_type != 'LineString':
                continue
            width = widths.get(name, 5.6 if name else 3.2)
            streets.append(part.buffer(width, quad_segs=3))
            if name in parking['streets'] and part.length > parking['minLength']:
                lo, hi = parking['zRange']
                for i in range(parking['start'], int(part.length) - parking['endClearance'],
                               parking['spacing']):
                    a = part.interpolate(i)
                    if lo < a.y < hi and not square_street.contains(a):
                        emit(lots, 'car', [(a.x + width - parking['inset'], a.y)])
            if (name in widths or name in lamps['crossStreets']) and name not in lamps['exclude']:
                if part.length > lamps['minLength']:
                    lighting.append((name, part, width))
    roads = union_all(streets)
    for road in streets:
        polygon(terrain, 'road', road.simplify(.18))
    for kind, *bounds in rules['rectangles']:
        polygon(terrain, kind, box(*bounds))
    for line in (output / rules['parkPlan']).read_text().splitlines():
        if line.startswith(('#','road')) or not line:
            continue
        kind,*values = line.split()
        print(kind, *(float(v)*scale for v in values), file=terrain)
    footprints = []
    records = []
    for path in sorted(source.glob('bb-roofs-*.json')):
        for item in json.loads(path.read_text())['features']:
            tags = item['attributes']
            shape = Polygon([local(*v) for v in item['geometry']['rings'][0]]).buffer(0)
            h = (tags['Bld_Height_Ft'] or 0)*.3048*scale
            for part in get_parts(shape):
                if part.area < 4:
                    continue
                footprints.append(orient(part.simplify(.84)))
                records.append((tags['BLD_ID'],round(h if h>2 else 12,1)))
    plan=(output/'lots.txt').open('w')
    tree = STRtree(footprints)
    for shape,(key,h) in zip(footprints, records):
        emit(plan,key,list(shape.exterior.coords)[:-1],h)
        if key in buildings['custom']:
            continue
        coords = list(shape.exterior.coords)
        for a,b in zip(coords,coords[1:]):
            edge = LineString([a,b])
            if edge.length < .18:
                continue
            u,v = (b[0]-a[0])/edge.length, (b[1]-a[1])/edge.length
            if key in square_ids:
                continue
            # Probe just outside the wall. Split wherever a neighbour starts
            # or ends so a partial overlap cannot erase an exposed return.
            probe = LineString([(x+v*.025, z-u*.025) for x,z in (a,b)])
            cuts = {0., edge.length}
            neighbours = []
            for j in tree.query(probe, predicate='intersects'):
                if footprints[j] is shape:
                    continue
                for part in get_parts(probe.intersection(footprints[j])):
                    if part.geom_type != 'LineString' or part.length < .01:
                        continue
                    l,r = sorted(probe.project(Point(c)) for c in (part.coords[0],part.coords[-1]))
                    cuts.update((l,r))
                    neighbours.append((l,r,records[j][1]))
            spans = []
            for left,right in zip(sorted(cuts),sorted(cuts)[1:]):
                base = max((y for l,r,y in neighbours if l < (left+right)/2 < r),default=0)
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
                    face = LineString([mid,(mid.x+v*18,mid.y-u*18)]).intersects(roads)
                    style = 'stone' if key in buildings['stone'] else 'brick'
                    if h > buildings['glassAbove']:
                        style = 'glass'
                    if face and style == 'brick' and any(
                        lo < mid.x < hi for lo, hi in buildings['shopBandsX']
                    ):
                        style='shop'
                    emit(lots,style,[start.coords[0],end.coords[0]],key,h,base,int(face))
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
    polygon(out, 'grass', Polygon(water['lawn']))
    for k, (_, tags) in ways.items():
        width = water['pathHalfWidths'].get(tags.get('highway'))
        if width and tags.get('bridge') != 'yes':
            route = line(k).simplify(.36).intersection(paths)
            if not route.is_empty:
                polygon(out, 'path', route.buffer(width, quad_segs=2))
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


city()
waterfront()
