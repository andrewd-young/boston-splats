"""Compile the surveyed buildings and streets of East Fenway, offline."""
import csv
import json
import sys
from pathlib import Path
from math import atan2
from shapely import LineString, Point, Polygon, box, get_parts, union_all, STRtree
from shapely.affinity import rotate
from shapely.geometry.polygon import orient
from frontage import city_roofs, configuration, fit_frontage
from campus import extend_campus
from paved import surveyed
from district import avenue, centerline, replaced, separate, osm_geometry, emit, local, output, rules, street_area, write_buildings, streetscape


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


def aligned_block(part):
    corners = list(part.minimum_rotated_rectangle.exterior.coords)
    a,b = max(zip(corners,corners[1:]),key=lambda pair: LineString(pair).length)
    angle = atan2(b[1]-a[1],b[0]-a[0])
    center = part.centroid
    return rotate(part,-angle,center,use_radians=True), angle, center


def courts(terrain,boundary,roads,occupied):
    """Plant the unpaved ground behind buildings, with access around the perimeter."""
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
        line = centerline(item)
        if not extra.intersects(line):
            continue
        attrs = item['properties']
        if int(attrs['segment_id']) in omit or attrs['segment_id'] in replaced or separate(attrs):
            continue
        name = attrs['st_name']
        alley = attrs['cfcc'] in parking['serviceClasses']
        width = parking['serviceHalfWidth'] if alley else rules['streetHalfWidths'].get(name,5.6 if name else 3.2)
        for part in get_parts(line.intersection(extra)):
            if part.geom_type != 'LineString' or part.length < .1:
                continue
            street = street_area(line, part, attrs['segment_id'], width).simplify(.18)
            streets.append(street)
            emit(terrain,'road',list(street.exterior.coords)[:-1])
            if alley:
                alleys.append(part)
                routes.append((int(attrs['segment_id']),len(streets)-1,part,width,True,0))
            elif name and attrs['cfcc'] in parking['classes'] and width <= parking['maxHalfWidth']:
                flow = {'FT':1,'TF':-1}.get(attrs['oneway'],0)
                routes.append((f"fw{attrs['segment_id']}",len(streets)-1,part,width,False,flow))
    return streets, routes, alleys


# OSM ways: the Westland garage, Church Park and Dickson Park, then Krentzman
# Quadrangle, its oval lawn and the three halls facing it.
market, apartments, dickson = '536526399', '536526395', '815584959'
quad, oval, quad_halls = '546932354', '1074010418', ('N29944923','N29942264','N88150272')


def quadrangle(terrain, target, survey, footprints, records):
    """Lay the mapped quad and save the oval and hall fronts for its model."""
    ways, lines, _ = survey
    ground = Polygon(lines[quad])
    emit(terrain,'plaza',ground.exterior.coords[:-1])
    for key,line in lines.items():
        if ways[key][1].get('landuse')=='grass' and line.is_ring and ground.buffer(1).covers(line):
            emit(terrain,'lawn',line.coords[:-1])
    lawn = Polygon(lines[oval])
    center = lawn.centroid
    fronts = []
    for lot,(key,_) in zip(footprints,records):
        if key in quad_halls:
            coords = lot.exterior.coords
            # The entrance is in the wall whose midpoint is nearest the lawn.
            fronts.append(min(zip(coords,coords[1:]),
                              key=lambda wall: LineString(wall).interpolate(.5,normalized=True).distance(center)))
    if len(fronts)!=len(quad_halls):
        raise ValueError('A hall on the quad is missing or split')
    def rounded(points):
        return [[round(v,2) for v in p] for p in points]
    (target/'quad.json').write_text(json.dumps(dict(
        center=rounded(center.coords)[0],oval=rounded(orient(lawn).exterior.coords[:-1]),
        fronts=[rounded(wall) for wall in fronts]))+'\n')


fenway_area = Polygon([(-56,-952),(-56,-1080),(-118,-1260),(157,-1260),(182,-1308),
                    (249,-1375),(365,-1443),(425,-1513),(460,-1555),
                    (782,-1555),(782,-1110),(680,-1020),
                    (680,-850),(494,-902),(398,-949)])


def street_trees(source, area, blocked, neighborhood=''):
    """Yield the City's street trees standing clear of buildings and roads."""
    obstacles = STRtree(blocked)
    with (source/'bbtrees.csv').open(encoding='utf-8-sig') as file:
        for row in csv.DictReader(file):
            if not row['neighborhood'].startswith(neighborhood) or not row['x_longitude'] or not row['y_latitude']:
                continue
            p = Point(local(row['x_longitude'],row['y_latitude']))
            if area.contains(p) and not len(obstacles.query(p,predicate='dwithin',distance=.45)):
                yield p, round(min(5,2+.11*float(row['dbh'] or 0)),2)


def fenway(source):
    survey = osm_geometry([source / "nu-boston.osm"])
    target = output / 'fenway'
    area = fenway_area
    terrain = (target/'streets.txt').open('w')
    streets, routes, alleys = extend_streets(source, area.buffer(14), terrain)
    emit(terrain,'road',avenue['road'])
    roads = union_all(streets + [Polygon(avenue['road'])]
                      + [p for p in outlines('district.txt',1,{'road'}) if p.distance(area) < 12])
    existing = union_all([p for p in outlines('lots.txt',2) if p.distance(area)<60])
    footprints, records = [], []
    ways, lines, _ = survey
    # The round deck beside the market. The tower behind it is a separate roof.
    garage = Polygon(lines[market]).difference(roads.buffer(2.1)).simplify(.09)
    block = Polygon(lines[apartments])
    # The City has only the podium and roof structures of the long apartment
    # slab. Drop the narrow stair bays, which are thinner than a shopfront.
    podium = union_all([p for key,p,h,_ in city_roofs(configuration(target),source,area)
                        if h<10 and p.intersects(block)])
    slab = block.difference(podium.buffer(.5))
    slab = slab.buffer(-3,join_style='mitre').buffer(3,join_style='mitre')
    clear = union_all([roads.buffer(2.4),existing.buffer(.35)])
    slab = max(get_parts(slab),key=lambda p: p.area).simplify(1.6).difference(clear).simplify(.3)
    for name,height,shape in [('church-park-garage',int(ways[market][1]['building:levels'])*3.55,garage),
                              ('church-park-apartments',int(ways[apartments][1]['building:levels'])*3.,slab)]:
        if shape.geom_type!='Polygon' or shape.distance(roads)<2 or shape.intersects(existing):
            raise ValueError('Site clearance: '+name)
        footprints.append(orient(shape))
        records.append((name,height))
    island = max(get_parts(Polygon(lines[dickson]).difference(roads.buffer(.3))),key=lambda p: p.area)
    emit(terrain,'plaza',island.exterior.coords[:-1])
    emit(terrain,'lawn',[(331,-1047),(331,-1032),(340,-1032)])
    emit(terrain,'row',[(333,-1041),(333,-1034),(6.9,3.6)])
    reserve = union_all([Polygon(lines[quad]), island.buffer(2)])
    roads = fit_frontage(source,target,survey,area,reserve,terrain,existing,roads,footprints,records,rules,quad_halls)
    quadrangle(terrain,target,survey,footprints,records)
    built = union_all([existing,*footprints])
    open_ground = area.difference(reserve)
    courts(terrain,open_ground.difference(surveyed(open_ground,built,roads)),roads,built)
    # Doors of a building beyond reach of any street open onto the walks.
    pedestrian = {key for lot,(key,_) in zip(footprints,records) if lot.distance(roads)>18}
    with (target/'lots.txt').open('w') as plan, (target/'blocks.txt').open('w') as walls:
        write_buildings(plan, walls, terrain, footprints, records, roads, alleys, set(),
                        dict(pedestrian=pedestrian,custom=[],stone=[],glassAbove=68,shopBandsX=[]))
        trunks=[]
        for p, radius in street_trees(source,area,footprints+[existing,roads],'Fenway'):
            trunks.append(p)
            emit(walls,'tree',p.coords,radius)

    streetscape(terrain,routes,streets,footprints,trunks,box(*rules['streetBounds']))
    extend_campus(source, survey, target, area, terrain, roads, footprints, extend_streets)
    terrain.close()


if __name__ == '__main__':
    fenway(Path(sys.argv[1]))
