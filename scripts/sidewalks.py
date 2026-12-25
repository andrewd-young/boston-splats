"""Compile surveyed sidewalk polygons and curb alignments in district metres."""
import json
from pathlib import Path
from math import atan2
from urllib.parse import urlencode
from urllib.request import urlopen

service = 'https://gisportal.boston.gov/arcgis/rest/services/Infrastructure/OpenData/MapServer/'
cache = Path('target/sidewalks')
area = dict(geometry='-71.106,42.334,-71.070,42.356', inSR=4326,
            geometryType='esriGeometryEnvelope', spatialRel='esriSpatialRelIntersects')


def fetch(layer, fields):
    path = cache / f'{layer}.json'
    if path.exists():
        return json.loads(path.read_text())
    def query(**params):
        with urlopen(service + str(layer) + '/query?' + urlencode(params), timeout=90) as response:
            page = json.load(response)
        if 'error' in page:
            raise ValueError(page['error'])
        return page
    rows = []
    last = -1
    while True:
        batch = query(**area, outFields='objectid,' + fields, outSR=4326, geometryPrecision=8,
                      f='geojson', orderByFields='objectid', where=f'objectid>{last}',
                      resultRecordCount=1000)['features']
        if not batch:
            break
        for row in batch:
            current = row['properties']['objectid']
            if current <= last:
                raise ValueError('Out of order sidewalk records')
            last = current
        rows.extend(batch)
    if not rows:
        raise ValueError('Empty inventory')
    cache.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(rows))
    return rows


def compile_walks():
    from collections import defaultdict, Counter
    from shapely import Polygon, box, union_all, get_parts, LineString, STRtree, get_coordinates
    from shapely.geometry import shape
    from shapely.ops import nearest_points
    from shapely.affinity import affine_transform
    from district import local, emit

    x, z = local(0,0)
    a,b = local(1,0)
    c,d = local(0,1)
    matrix = [a-x,c-x,b-z,d-z,x,z]
    def project(row):
        return affine_transform(shape(row['geometry']), matrix)

    extent = box(-1336, -2450, 1330, 696)
    layers = defaultdict(list)
    for name in ('district', 'fenway/streets', 'fenway/fens', 'lansdowne/streets', 'waterfront',
                 'back-bay/crosswalks', 'fenway/crosswalks', 'lansdowne/crosswalks'):
        for line in Path('data', name+'.txt').read_text().splitlines():
            if line.startswith(('road ', 'cutroad ', 'crosswalk ')):
                key, *coords = line.split()
                values = iter(map(float, coords))
                points = list(zip(values,values))
                if key == 'crosswalk':
                    layers[key].append(LineString(points))
                else:
                    layers[key].append(Polygon(points).buffer(0))
    roads = union_all(layers['road']).difference(union_all(layers['cutroad']))
    survey = fetch(0,'swk_id,material,curb_type')
    edges = STRtree([project(row) for row in fetch(6,'type')])
    ramps = STRtree([project(row) for row in fetch(3,'ramp_id,swk_matl')])
    groups = defaultdict(list)
    curbs = []
    for row in survey:
        shape2d = project(row).buffer(0).intersection(extent)
        if shape2d.area < 3:
            continue
        props = row['properties']
        # Only trim inferred asphalt when the survey and the road agree
        # about which side is walkable. Do not cut islands in a carriageway.
        if props['curb_type'].strip() and roads.intersects(shape2d):
            for part in get_parts(shape2d):
                if part.area < 4 or part.intersection(roads).area > part.area * .27:
                    continue
                curbs.append(part)
        material = props['material'].strip()
        if material in ('BR','CC','CB','GB','BL','BC'):
            groups[material].append(shape2d)

    def pieces(polygons, tolerance):
        for p in get_parts(polygons.simplify(tolerance)):
            if p.area > 1 and not p.buffer(-.075).is_empty:
                yield p

    masks = []
    for p in pieces(union_all([part.intersection(roads) for part in curbs]),.02):
        if p.area < 2 or p.area > p.length*.5:
            continue
        # Do not keep a deep spike at a junction even on long, narrow strips.
        if not p.buffer(-.5).is_empty or p.distance(roads.boundary)>.03:
            continue
        if not p.interiors:
            masks.append(p.buffer(.08,quad_segs=1).simplify(.075))
    updated = roads.difference(union_all(masks))
    counts = Counter()
    with Path('data/sidewalks.txt').open('w') as out:
        def write(kind,p):
            counts[kind]+=1
            emit(out,kind,list(p.exterior.coords)[:-1])
        for p in masks:
            if not p.interiors:
                write('cutroad',p)
        # Merge same-material panels and keep real interior rings with their
        # own polygon. Simplify dense survey arcs below paving detail.
        accent=union_all(groups['CB'])
        core=accent.buffer(-.34,quad_segs=2)
        groups['BR'].append(accent.difference(core))
        groups['CC'].append(core)
        for kind,polys in [('swBrick',groups['BR']), ('swSlab',groups['CC']),
                           ('swBlock',groups['GB']+groups['BL']),('swAsphalt',groups['BC'])]:
            for p in pieces(union_all(polys).buffer(.025,quad_segs=1).buffer(-.025,quad_segs=1),.14):
                if p.area<3 or p.distance(roads)>4:
                    continue
                write(kind,p)
                for hole in p.interiors:
                    if Polygon(hole).area>1:
                        emit(out,'swHole',list(hole.coords)[:-1])
        # Use surveyed ramps to confirm landings at existing crossing ends.
        # Project each onto the corrected pavement edge.
        from shapely import Point
        boundary = STRtree([LineString(ring) for p in get_parts(updated) for ring in [p.exterior,*p.interiors]])
        for line in layers['crosswalk']:
            for point in get_coordinates(line):
                end=Point(point)
                ramp=ramps.geometries[ramps.nearest(end)]
                if ramp.distance(end)>2.6:
                    continue
                border=boundary.geometries[boundary.nearest(ramp)]
                snap=nearest_points(ramp,border)[1]
                if snap.distance(ramp)>1.8 or snap.distance(end)>2.6:
                    continue
                t=border.project(snap)
                left=border.interpolate(max(0,t-.9))
                right=border.interpolate(min(border.length,t+.9))
                angle=atan2(right.y-left.y,right.x-left.x)
                print('landing',round(snap.x,2),round(snap.y,2),round(angle,5),file=out)
                counts['landing']+=1
    # The independent curb line layer is a cross-check, never shipped.
    confirmed=sum(p.distance(edges.geometries[edges.nearest(p)])<.45 for p in masks)
    print(counts, 'curb checks within 45cm',confirmed,'trimmed m²',round(roads.area-updated.area))


if __name__ == '__main__':
    compile_walks()
