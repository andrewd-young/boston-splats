"""Infer street-facing parcels inside a surveyed street network, offline."""
import csv
import json
import sys
from pathlib import Path
from math import atan2
from hashlib import blake2s
from shapely import LineString, Point, Polygon, box, get_parts, union_all, STRtree
from shapely.affinity import rotate
from shapely.geometry.polygon import orient
from district import emit, local, output, rules, write_buildings, streetscape


def outlines(name, skip, kinds=None):
    for row in (output / name).read_text().splitlines():
        fields = row.split()
        if not fields or (kinds and fields[0] not in kinds):
            continue
        values = list(map(float, fields[skip:]))
        yield Polygon(zip(values[::2], values[1::2])).buffer(0)


def parcels(boundary, roads, existing, pitch=24, depth=19):
    # Cut each block along its long axis, leaving light courts in deep blocks.
    # Erode and reopen to discard alley slivers before fitting any facade.
    blocks = boundary.difference(roads.buffer(3.7).union(existing.buffer(1.5)))
    for block in get_parts(blocks.buffer(-4).buffer(4, join_style='mitre').intersection(blocks)):
        if block.geom_type != 'Polygon' or block.area < 160:
            continue
        block = block.simplify(1.05)
        corners = list(block.minimum_rotated_rectangle.exterior.coords)
        a,b = max(zip(corners, corners[1:]), key=lambda pair: LineString(pair).length)
        angle = atan2(b[1]-a[1], b[0]-a[0])
        origin = block.centroid
        aligned = rotate(block, -angle, origin, use_radians=True)
        left,low,right,high = aligned.bounds
        count = max(1,round((right-left)/pitch))
        width = (right-left)/count
        rows = [(low,high)] if high-low < 31 else [
            (low,min(low+depth,(low+high)/2)), (max(high-depth,(low+high)/2),high)]
        for i in range(count):
            for bottom,top in rows:
                cell = box(left+i*width,bottom,left+(i+1)*width,top)
                for part in get_parts(aligned.intersection(cell)):
                    if part.area < 95 or part.buffer(-3).is_empty:
                        continue
                    lot = rotate(part, angle, origin, use_radians=True).simplify(.25)
                    if not 2.4 < lot.distance(roads) <= 9 or lot.intersects(existing):
                        continue
                    yield orient(lot)


def extend_streets(source, boundary, terrain):
    # Stitch to the old clip line using the very same segment keys and widths.
    streets, routes, alleys = [], [], []
    extra = boundary.difference(box(*rules['streetBounds']))
    parking = rules['parking']
    for item in json.loads((source/'bb-sam.json').read_text())['features']:
        if not item['geometry']:
            continue
        coords = item['geometry']['coordinates']
        line = LineString([local(*p[:2]) for p in coords])
        if not extra.intersects(line):
            continue
        attrs = item['properties']
        name = attrs['st_name']
        alley = attrs['cfcc'] in parking['serviceClasses']
        width = parking['serviceHalfWidth'] if alley else rules['streetHalfWidths'].get(name,5.6 if name else 3.2)
        for part in get_parts(line.intersection(extra)):
            if part.geom_type != 'LineString' or part.length < .1:
                continue
            street = part.buffer(width, quad_segs=3).simplify(.18)
            streets.append(street)
            emit(terrain,'road',list(street.exterior.coords)[:-1])
            if alley:
                alleys.append(part)
            elif name and attrs['cfcc'] in parking['classes'] and width <= parking['maxHalfWidth']:
                flow = {'FT':1,'TF':-1}.get(attrs['oneway'],0)
                routes.append((f"fw{attrs['segment_id']}",len(streets)-1,part,width,False,flow))
    return streets, routes, alleys


def fenway(source):
    target = output / 'fenway'
    area = Polygon([(-56,-952),(-56,-1080),(-118,-1260),(157,-1260),(182,-1308),
                    (249,-1375),(365,-1443),(425,-1513),(460,-1555),
                    (782,-1555),(782,-1110),(680,-1020),
                    (680,-850),(494,-902),(398,-949)])
    terrain = (target/'streets.txt').open('w')
    streets, routes, alleys = extend_streets(source, area.buffer(14), terrain)
    roads = union_all(streets + [p for p in outlines('district.txt',1,{'road'}) if p.distance(area) < 12])
    existing = union_all([p for p in outlines('lots.txt',2) if p.distance(area)<10])
    footprints, records = [], []
    campus = Polygon([(610,-1555),(782,-1555),(782,-1110),(580,-1080)])
    for lot in [*parcels(area.difference(campus), roads, existing),
                *parcels(area.intersection(campus), roads, existing, pitch=42, depth=25)]:
        x,z = lot.centroid.coords[0]
        key = blake2s(f'{x:.1f},{z:.1f}'.encode(),digest_size=5).hexdigest()
        floors = (4,5,5,6,6,7)[int(key,16)%6]
        if z > -1018 and x < 165:
            floors += 2
        if -986 < z < -960 and 20 < x < 65:
            floors = 15
        if campus.contains(lot.centroid):
            floors = (4,5,6)[int(key,16)%3]
        footprints.append(lot)
        records.append(('F'+key, round(floors*(4.1 if campus.contains(lot.centroid) else 3.55),1)))
    with (target/'lots.txt').open('w') as plan, (target/'blocks.txt').open('w') as walls:
        write_buildings(plan, walls, terrain, footprints, records, roads, alleys, set(),
                        dict(custom=[],stone=[],glassAbove=68,shopBandsX=[]))
        trunks=[]
        obstacles=STRtree(footprints+[existing,roads])
        with (source/'bbtrees.csv').open(encoding='utf-8-sig') as file:
            for row in csv.DictReader(file):
                if not row['neighborhood'].startswith('Fenway') or not row['x_longitude']:
                    continue
                p=Point(local(row['x_longitude'],row['y_latitude']))
                if area.contains(p) and not len(obstacles.query(p,predicate='dwithin',distance=.45)):
                    trunks.append(p)
                    emit(walls,'tree',p.coords,round(min(5,2+.11*float(row['dbh'] or 0)),2))


    streetscape(terrain,routes,streets,footprints,trunks,box(*rules['streetBounds']))
    terrain.close()


if __name__ == '__main__':
    fenway(Path(sys.argv[1]))
