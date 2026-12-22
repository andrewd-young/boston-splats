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
from frontage import fit_frontage
from campus import extend_campus
from district import separate, osm_geometry, emit, local, output, rules, write_buildings, streetscape


def outlines(name, skip, kinds=None):
    for row in (output / name).read_text().splitlines():
        fields = row.split()
        if not fields or (kinds and fields[0] not in kinds):
            continue
        values = list(map(float, fields[skip:]))
        yield Polygon(zip(values[::2], values[1::2])).buffer(0)


def road_surface(paths):
    roads = union_all([p for f in paths for p in outlines(f,1,{'road'})])
    return roads.difference(union_all([p for f in paths for p in outlines(f,1,{'cutroad'})]))


def parcels(boundary, roads, existing, pitch=24, depth=19):
    # Cut each block along its long axis, leaving light courts in deep blocks.
    # Erode and reopen to discard alley slivers before fitting any facade.
    blocks = boundary.difference(roads.buffer(3.7).union(existing.buffer(1.5)))
    for block in get_parts(blocks.buffer(-4).buffer(4, join_style='mitre').intersection(blocks)):
        if block.geom_type != 'Polygon' or block.area < 160:
            continue
        block = block.simplify(1.05)
        aligned, angle, origin = aligned_block(block)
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


def chamfer(lot, roads, neighbors):
    """Shorten exposed acute tips so a corner entrance has a real facade."""
    ring = list(lot.exterior.coords)[:-1]
    result = []
    for i,p in enumerate(ring):
        a,b = ring[i-1],ring[(i+1)%len(ring)]
        l,r = LineString([p,a]),LineString([p,b])
        cos = (a[0]-p[0])*(b[0]-p[0])+(a[1]-p[1])*(b[1]-p[1])
        if min(l.length,r.length)>7 and cos>.28*l.length*r.length and Point(p).distance(roads)<11 and (
            len(neighbors.query(Point(p),predicate='dwithin',distance=.1)) == 1
        ):
            trim = min(4.6,.41*l.length,.41*r.length)
            result.extend([seg.interpolate(trim).coords[0] for seg in (l,r)])
        else:
            result.append(p)
    shape=Polygon(result)
    return shape if shape.is_valid and lot.buffer(.001).covers(shape) else lot


def aligned_block(part):
    corners = list(part.minimum_rotated_rectangle.exterior.coords)
    a,b = max(zip(corners,corners[1:]),key=lambda pair: LineString(pair).length)
    angle = atan2(b[1]-a[1],b[0]-a[0])
    center = part.centroid
    return rotate(part,-angle,center,use_radians=True), angle, center


def interior_wings(boundary,roads,occupied):
    """Large campus blocks can fit freestanding halls facing pedestrian paths."""
    free = boundary.difference(roads.buffer(10).union(occupied.buffer(9)))
    for part in get_parts(free):
        if part.area<4000:
            continue
        aligned, angle, center = aligned_block(part)
        x,z=center.coords[0]
        for offset in [-32,32]:
            for width in [48,40,32]:
                hall=box(x+offset-width/2,z-10,x+offset+width/2,z+10)
                if aligned.covers(hall):
                    yield orient(rotate(hall,angle,center,use_radians=True))
                    break


def block_gaps(boundary, roads, occupied, depth=21):
    """Fit short returns along missing street edges, including diagonal blocks."""
    front = roads.buffer(depth + 4, quad_segs=3).difference(roads.buffer(3.9))
    free = boundary.intersection(front).difference(occupied.buffer(2.6))
    for gap in get_parts(free.buffer(-4.2).buffer(4.2, join_style='mitre').intersection(free)):
        if gap.geom_type != 'Polygon' or gap.area < 134 or gap.interiors:
            continue
        gap = gap.simplify(.65)
        if gap.distance(roads) < 3 or gap.distance(occupied) < 2:
            continue
        aligned, angle, origin = aligned_block(gap)
        l,t,r,u = aligned.bounds
        n = max(1,round((r-l)/24))
        for i in range(n):
            cell = box(l+(r-l)*i/n,t-1,l+(r-l)*(i+1)/n,u+1)
            for part in get_parts(aligned.intersection(cell)):
                if part.area < 115 or part.buffer(-3.5).is_empty:
                    continue
                lot = rotate(part,angle,origin,use_radians=True)
                if lot.distance(roads)<6 and lot.buffer(2).intersection(roads.buffer(3)).area>5:
                    yield orient(lot)


def courts(terrain,boundary,roads,occupied):
    """Leave service access around the perimeter and a through walk on deep sites."""
    free = boundary.buffer(-4).difference(roads.buffer(6).union(occupied.buffer(3.4)))
    for gap in get_parts(free.buffer(-3.5).buffer(3.5).intersection(free)):
        if gap.geom_type != 'Polygon' or gap.area < 135 or gap.distance(occupied)>5:
            continue
        lawn, angle, origin = aligned_block(gap)
        l,t,r,u = lawn.bounds
        if u-t>17:
            lawn = lawn.difference(box(l-1,origin.y-1.6,r+1,origin.y+1.6))
        if r-l>55:
            lawn = lawn.difference(box(origin.x-1.6,t-1,origin.x+1.6,u+1))
        for part in get_parts(rotate(lawn,angle,origin,use_radians=True)):
            if part.area<56 or part.buffer(-2).is_empty:
                continue
            shape=part.simplify(.72)
            emit(terrain,'grass',list(shape.exterior.coords)[:-1])
            for hole in shape.interiors:
                emit(terrain,'cutgrass',list(hole.coords)[:-1])


def extend_streets(source, boundary, terrain, omit=()):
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
        if int(attrs['segment_id']) in omit or separate(attrs):
            continue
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
                routes.append((int(attrs['segment_id']),len(streets)-1,part,width,True,0))
            elif name and attrs['cfcc'] in parking['classes'] and width <= parking['maxHalfWidth']:
                flow = {'FT':1,'TF':-1}.get(attrs['oneway'],0)
                routes.append((f"fw{attrs['segment_id']}",len(streets)-1,part,width,False,flow))
    return streets, routes, alleys


def quadrangle(terrain, footprints, records, roads):
    """Fit the inferred halls and approach to a local street-aligned frame."""
    def at(u,d):
        return (600 + .15132*u + .98848*d, -1150 - .98848*u + .15132*d)
    def rect(a,b,c,d):
        return [at(a,c),at(b,c),at(b,d),at(a,d)]
    for name,h,a,b,c,d in [
        ('dodge',18.8,99,129,28,84), ('richards',18.8,191,221,28,84),
        ('ell',21.4,133,187,88,107), ('west',20.5,245,301,30,57),
        ('south',16.4,238,297,76,101)]:
        lot=orient(Polygon(rect(a,b,c,d)))
        if lot.distance(roads)<2 or any(lot.intersects(p) for p in footprints):
            raise ValueError('Campus clearance: '+name)
        footprints.append(lot)
        records.append(('quad-'+name,h))
    # Keep the circular lawn free of automatic park planting. Leave a
    # continuous ring walk and clear approaches to the three staircases.
    emit(terrain,'plaza',rect(129,191,21,88))
    center = Point(at(160,56))
    emit(terrain,'lawn',list(center.buffer(13,quad_segs=24).exterior.coords)[:-1])
    for side in [-1,1]:
        for near,far in [(27,48),(64,83)]:
            bed = Polygon(rect(160+side*8,160+side*26,near,far))
            turf = bed.difference(center.buffer(18,quad_segs=24))
            emit(terrain,'lawn',list(turf.exterior.coords)[:-1])
        for depth in [31,76]:
            emit(terrain,'row',[at(160+side*13,depth),at(160+side*23,depth), (9.96,5.4)])
        for depth in [36,56,79]:
            emit(terrain,'globe',[at(160+side*16,depth)])
    emit(terrain,'lawn',rect(153,167,22,25))


def reserve_sidewalks(source, target, terrain):
    # Work after both surveys have contributed roofs and road polygons.
    # Cut back excess asphalt at existing walls, preserving the roof IDs.
    config = json.loads((target/'frontage.json').read_text())
    routes = {name: [] for name in config['sidewalks']}
    for item in json.loads((source/config['streets']).read_text())['features']:
        t = item['properties']
        name = t['st_name']
        if name in routes and item['geometry'] and not t['f_zlev'] and not t['t_zlev']:
            routes[name].append(LineString([local(*p[:2]) for p in item['geometry']['coordinates']]))
    # Include the full curb return at angled corners so no thin strips of
    # asphalt survive between the sidewalk and a building.
    terrain.flush()
    roads = road_surface(['district.txt','fenway/streets.txt'])
    for name,lines in routes.items():
        width = config['sidewalks'][name]
        strip = union_all(lines).buffer(rules['streetHalfWidths'][name]+width)
        walls = union_all([p for path in ['lots.txt','fenway/lots.txt']
                           for p in outlines(path,2) if p.distance(strip)<width])
        cuts = roads.buffer(.08).intersection(strip).intersection(walls.buffer(width,quad_segs=3))
        for part in get_parts(cuts):
            if part.area>.2 and not part.interiors:
                emit(terrain,'cutroad',list(part.simplify(.05).exterior.coords)[:-1])


fenway_area = Polygon([(-56,-952),(-56,-1080),(-118,-1260),(157,-1260),(182,-1308),
                    (249,-1375),(365,-1443),(425,-1513),(460,-1555),
                    (782,-1555),(782,-1110),(680,-1020),
                    (680,-850),(494,-902),(398,-949)])

def fenway(source):
    survey = osm_geometry([source / "nu-boston.osm"])
    target = output / 'fenway'
    area = fenway_area
    terrain = (target/'streets.txt').open('w')
    streets, routes, alleys = extend_streets(source, area.buffer(14), terrain)
    roads = union_all(streets + [p for p in outlines('district.txt',1,{'road'}) if p.distance(area) < 12])
    existing = union_all([p for p in outlines('lots.txt',2) if p.distance(area)<60])
    footprints, records = [], []
    campus = Polygon([(610,-1555),(782,-1555),(782,-1110),(580,-1080)])
    def add(lot):
        x,z = lot.centroid.coords[0]
        key = blake2s(f'{x:.1f},{z:.1f}'.encode(),digest_size=5).hexdigest()
        floors = (4,5,5,6,6,7)[int(key,16)%6]
        if z > -1018 and x < 165:
            floors += 2
        if -986 < z < -960 and 20 < x < 65:
            floors = 15
        # Four and five storey rows in the Symphony Road residential core.
        if 255<x<470 and -1345<z<-1020:
            floors = 4 + int(key,16)%2
        if campus.contains(lot.centroid):
            floors = (4,5,6)[int(key,16)%3]
        footprints.append(lot)
        records.append(('F'+key, round(floors*(4.1 if campus.contains(lot.centroid) else 3.55),1)))
    for lot in parcels(area.difference(campus), roads, existing):
        add(lot)
    for lot in parcels(area.intersection(campus), roads, existing, pitch=42, depth=25):
        add(lot)
    # Keep the apartment and garage on opposite sides of Edgerly. The
    # angled retail entry faces the triangular island across New Edgerly.
    garage = Polygon([(243,-1094),(305,-1094),(314,-1054),(314,-1045),
                      (299,-1030),(262,-1030),(259,-1048)])
    garage = garage.difference(roads.buffer(3.3)).simplify(.55)
    garage = garage.buffer(-8).buffer(8,quad_segs=8).simplify(.09)
    apartments = Polygon([(311,-983),(372,-983),(382,-965),(311,-965)])
    for name,height,shape in [('church-park-garage',17.8,garage),
                              ('church-park-apartments',36.5,apartments)]:
        if shape.geom_type!='Polygon' or shape.distance(roads)<2 or shape.intersects(existing):
            raise ValueError('Site clearance: '+name)
        for i in reversed(range(len(footprints))):
            if footprints[i].intersects(shape):
                footprints.pop(i)
                records.pop(i)
        footprints.append(orient(shape))
        records.append((name,height))
    roads = fit_frontage(source,target,survey,area,terrain,existing,roads,footprints,records,rules)
    island = Polygon([(329,-1052),(329,-1029),(347,-1029)])
    emit(terrain,'plaza',list(island.exterior.coords)[:-1])
    emit(terrain,'lawn',[(331,-1047),(331,-1032),(340,-1032)])
    emit(terrain,'row',[(333,-1041),(333,-1034),(6.9,3.6)])
    quadrangle(terrain,footprints,records,roads)
    # Preserve the quad approach and its axial view toward the central doors.
    reserve = Polygon([(628,-1232),(716,-1220),(741,-1384),(648,-1398)])
    buildable = area.difference(reserve).difference(island.buffer(2))
    for lot in block_gaps(buildable,roads,union_all([existing,*footprints])):
        add(lot)
    halls = interior_wings(buildable, roads, union_all([existing,*footprints]))
    pedestrian = set()
    for lot in halls:
        add(lot)
        pedestrian.add(records[-1][0])
    neighbors = STRtree(footprints)
    footprints = [chamfer(p,roads,neighbors) if key.startswith('F') else p
                  for p,(key,h) in zip(footprints,records)]
    courts(terrain,buildable,roads,union_all([existing,*footprints]))
    with (target/'lots.txt').open('w') as plan, (target/'blocks.txt').open('w') as walls:
        write_buildings(plan, walls, terrain, footprints, records, roads, alleys, set(),
                        dict(pedestrian=pedestrian,custom=[],stone=[],glassAbove=68,shopBandsX=[]))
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
    extend_campus(source, survey, target, area, terrain, roads, footprints, extend_streets)
    reserve_sidewalks(source, target, terrain)
    terrain.close()


if __name__ == '__main__':
    fenway(Path(sys.argv[1]))
