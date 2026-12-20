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
scale = 0.5
extent = box(-668, -668, 348, 348)


def local(lon, lat):
    east = (float(lon) + 71.07660) * 82390
    north = (float(lat) - 42.34965) * 111100
    return (scale * (.342 * east - .9397 * north), scale * (.9397 * east + .342 * north))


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
    # Widths are half carriageway widths in game metres.
    widths = {'Boylston': 4, 'Beacon': 3.7, 'Marlborough': 2.5, 'Newbury': 2.7,
              'Commonwealth': 3.2, 'Massachusetts': 5, 'Huntington': 5,
              'James J Storrow Memorial': 3.6, 'Back': 1.45, 'Dartmouth': 3.4}
    streets = []
    district = box(-303, -630, 340, 302)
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
            if name in ('Boylston','Beacon','Newbury','Marlborough') and part.length>36:
                for i in range(12,int(part.length)-10,19):
                    a=part.interpolate(i)
                    if -535<a.y<246 and abs(a.x+widths[name])>6:
                        emit(lots,'car',[(a.x+width-1.1,a.y)])
            if name in widths and name != 'Back' and part.length > 18:
                for i in range(int(part.length//24)+1):
                    d = (i+.5)*part.length/(int(part.length//24)+1)
                    a,b = part.interpolate(d-1),part.interpolate(d+1)
                    p = part.interpolate(d)
                    side = 1 if i%2 else -1
                    x=p.x+side*(width+.65)*(a.y-b.y)/2
                    z=p.y+side*(width+.65)*(b.x-a.x)/2
                    if not (-141<x<-137 and -555<z<259):
                        emit(lots,'rack' if name=='Newbury' and i%3==0 else 'lamp',[(x,z)])
    roads = union_all(streets)
    for road in streets:
        polygon(terrain, 'road', road.simplify(.18))
    polygon(terrain, 'grass', box(-145.1,-554,-133,259))
    polygon(terrain, 'path', box(-140.3,-554,-137.8,259))
    for line in Path('data/ground.txt').read_text().splitlines():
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
        if key=='B014369':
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
                style = 'glass' if h>34 else 'stone' if key in ('B014353','B014366') else 'brick'
                if face and min(abs(mid.x+81),abs(mid.x+33))<13 and style=='brick':
                    style='shop'
                emit(lots,style,[start.coords[0],end.coords[0]],key,h,base,int(face))
    with (source/'bbtrees.csv').open(encoding='utf-8-sig') as file:
        for row in csv.DictReader(file):
            if not row['neighborhood'].startswith('Back Bay') or not row['x_longitude']:
                continue
            p=Point(local(row['x_longitude'],row['y_latitude']))
            if -141 < p.x < -137 and -555 < p.y < 259:
                continue
            if not district.contains(p) or roads.contains(p) or len(tree.query(p,predicate='within')):
                continue
            emit(lots,'tree',p.coords,round(min(3.6,1.4+.062*float(row['dbh'] or 0)),2))


def waterfront():
    nodes,ways,relations={},{},{}
    for name in ['w','e','m','r']:
        for obj in ET.parse(source/f'bb{name}.osm').getroot():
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
            [line(k) for k,r in relations['4129875'] if r==role])))]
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
        x,z=p.centroid.coords[0]
        if not (-781<x<-592 and -675<z<343) or p.area<42 or river.contains(p.centroid):
            continue
        try:
            h=float(tags.get('height',0))*.5 or float(tags.get('building:levels',5))*1.9
        except ValueError:
            h=10
        emit(skyline,'mass',list(orient(p.simplify(1.1)).exterior.coords)[:-1],round(h,1))
    polygon(out,'grass',Polygon([(-670,-670),(-296,-670),(-292,-400),(-291,130),
                                 (-270,263),(-350,340),(-670,340)]))
    for k,(_,tags) in ways.items():
        if tags.get('highway') not in ('footway','cycleway','path','pedestrian'):
            continue
        route=line(k).simplify(.36).intersection(box(-460,-620,-291,302))
        if not route.is_empty and tags.get('bridge')!='yes':
            polygon(out,'path',route.buffer(1.25 if tags['highway']=='cycleway' else .82,quad_segs=2))
    polygon(out,'basin',river.simplify(.42))
    polygon(out,'basin',Polygon(line('826329217')).simplify(.32))
    for k in ['29380675','820802432','825994974','820802430','165358918','828185862',
              '29328208','832417246','807423459','807423460','807423461']:
        emit(out,'span',line(k).coords,1.1,.36,.36)
    for route in [['806668963','806668962','150052486'],
                  ['807419772','807419773','807419774','807419775','33608534'],
                  ['97836633','98384166','832387225','8842602','832387226']]:
        chain=line_merge(union_all([line(k) for k in route])).simplify(.4)
        if route[0]=='97836633':
            # At Fiedler, multiple levels share the same point in plan.
            # Follow the main crossing without its intersecting approach loops.
            chain=line('98384166').simplify(.4)
        for part in get_parts(chain):
            coords=list(part.coords)
            if len(coords)==2:
                coords.insert(1,part.interpolate(.5,normalized=True).coords[0])
            for a,b in zip(coords,coords[1:]):
                def rise(p):
                    d=part.project(Point(p))
                    return min(3.7,d*.18,(part.length-d)*.18)
                emit(out,'span',[a,b],1.12,round(rise(a),2),round(rise(b),2))


city()
waterfront()
