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
extent = box(-668, -668, 348, 348)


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
    district = box(*rules['streetBounds'])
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
            width = widths.get(name, 2.8 if name else 1.6)
            streets.append(part.buffer(width, quad_segs=3))
            if name in parking['streets'] and part.length > parking['minLength']:
                lo, hi = parking['zRange']
                for i in range(parking['start'], int(part.length) - parking['endClearance'],
                               parking['spacing']):
                    a = part.interpolate(i)
                    if lo < a.y < hi:
                        emit(lots, 'car', [(a.x + width - parking['inset'], a.y)])
            if name in widths and name not in lamps['exclude'] and part.length > lamps['minLength']:
                count = int(part.length // lamps['spacing']) + 1
                interval = lamps['rackInterval'].get(name)
                for i in range(count):
                    d = (i + .5) * part.length / count
                    a, b = part.interpolate(d-1), part.interpolate(d+1)
                    p = part.interpolate(d)
                    offset = (1 if i % 2 else -1) * (width + lamps['setback'])
                    x = p.x + offset * (a.y-b.y) / 2
                    z = p.y + offset * (b.x-a.x) / 2
                    if not clear.contains(Point(x,z)):
                        kind = 'rack' if interval and i % interval == 0 else 'lamp'
                        emit(lots, kind, [(x,z)])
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
                if part.area < 1:
                    continue
                footprints.append(orient(part.simplify(.42)))
                records.append((tags['BLD_ID'],round(h if h>1 else 6,1)))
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
            n = ceil(edge.length/12)
            for i in range(n):
                start,end,mid = [edge.interpolate(t/n,normalized=True) for t in (i,i+1,i+.5)]
                q = Point(mid.x+v*.55,mid.y-u*.55)
                base = max((records[j][1] for j in tree.query(q,predicate='within')),default=0)
                if base >= h:
                    continue
                face = LineString([mid,(mid.x+v*10,mid.y-u*10)]).intersects(roads)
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
            if clear.contains(p):
                continue
            if not district.contains(p) or roads.contains(p) or len(tree.query(p,predicate='within')):
                continue
            emit(lots,'tree',p.coords,round(min(3.6,1.4+.062*float(row['dbh'] or 0)),2))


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
            h=float(tags.get('height',0))*scale or float(tags.get('building:levels',5))*1.9
        except ValueError:
            h=10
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
