"""Extend East Fenway with surveyed campus parcels beyond the inferred blocks."""
import csv
import json
from pathlib import Path
from math import atan2
from pitches import write_pitch
from shapely import Point, Polygon, STRtree, get_parts, union_all, line_merge, LineString
from shapely.geometry.polygon import orient
from shapely.ops import substring
from hill_sites import street_tree
from district import walk_surfaces, emit, local, multipolygon, path_surface, rules, streetscape, write_buildings

# Leave a belt of context outside the last walkable block.
# The southern edge meets Mission Hill so the Southwest Corridor stays continuous.
coverage = Polygon([(520,-1550),(595,-1880),(875,-1880),(992,-1764),(1200,-1734),(1322,-1836),
                    (1350,-1700),(1280,-1620),(1220,-1310),(1100,-810),(935,-708),(675,-710),(630,-810),(620,-1120)])


# Include the older inferred blocks but leave the authored Krentzman garden intact.
courts = Polygon([(600,-1550),(660,-1785),(858,-1810),(1000,-1620),(991,-1410),
                  (886,-1200),(806,-1090),(638,-1100),(638,-1230),(778,-1230),
                  (778,-1370),(607,-1370)])
science = Polygon([(917,-1304),(977,-1360),(1042,-1296),(1010,-1220),(942,-1210)])


def paved_walks(terrain, routes, cycles, obstacles, lawns, posts):
    """Fit furnishing strips to the outside edges of unobstructed public paths."""
    # Bike paths continue past the campus courts to the next neighborhood.
    paving = union_all([path for path, _ in routes]).intersection(courts.union(science))
    paving = paving.union(union_all([path for path, _ in cycles])).difference(obstacles)
    routes = routes+cycles
    paving = paving.simplify(.12)
    for patch in get_parts(paving):
        if patch.area < 1:
            continue
        emit(terrain,'walkway',patch.exterior.coords[:-1])
        for hole in patch.interiors:
            emit(terrain,'cutwalkway',hole.coords[:-1])

    for kind, surface in walk_surfaces(paving, routes):
        for patch in get_parts(surface):
            if patch.area < .15:
                continue
            emit(terrain, kind, patch.exterior.coords[:-1])
            for hole in patch.interiors:
                emit(terrain, 'cut'+kind, hole.coords[:-1])

    clear = courts.difference(union_all([obstacles.buffer(1.8),paving.buffer(.25),lawns]))
    for edge in get_parts(paving.boundary):
        for d in range(5,int(edge.length)-3,10):
            a,b = edge.interpolate(d-2),edge.interpolate(d+2)
            dx,dz = (b.x-a.x)/4,(b.y-a.y)/4
            if dx*dx+dz*dz < .96:
                continue
            mid = edge.interpolate(d)
            for side in (-1,1):
                x,z = mid.x+side*dz*1.65,mid.y-side*dx*1.65
                center = Point(x,z)
                if not clear.contains(center) or any(center.distance(q)<5 for q in posts):
                    continue
                # Choose from location, so unrelated edits do not shift a whole row.
                seed = (round(x*10)*31+round(z*10)*17)%11
                kind = 'tree' if seed<5 else 'border' if seed<9 else 'bench'
                radius = 2.6 if kind=='tree' else 2.15 if kind=='border' else 1.2
                half = .86 if kind=='tree' else radius
                pad = LineString([(x-dx*half,z-dz*half),(x+dx*half,z+dz*half)]).buffer(1.1,cap_style='flat')
                if not clear.contains(pad):
                    continue
                angle = atan2(dz,dx) if kind=='border' else atan2(-side*dx,-side*dz)
                emit(terrain,'walksite',center.coords,kind,radius,round(angle,4))
                posts.append(center)
                break


def surface_tracks(ways, lines):
    return union_all([line for key,line in lines.items()
                        if ways[key][1].get('railway')=='light_rail' and not ways[key][1].get('tunnel')])


def science_crossing(lines, terrain):
    # End the steel screens at the fork. The raised garden connects both
    # lab entrances to the separate flight down to the lower plaza.
    west = lines['667495958']
    east = lines['693356996']
    main = lines['667495959']
    fork = lines['1134062606']
    deck = substring(main, 0, main.project(fork.interpolate(0))).simplify(1)
    screened = [*deck.coords, fork.coords[-1]]
    rise = json.loads(Path("data/fenway/science-grade.json").read_text())["rise"]
    def approach(a, b, descending):
        line = LineString([a,b])
        # Two flights and a landing. Keep both bends on the level deck.
        breaks = [0,5.4,7.6,13,line.length]
        heights = [0,rise/2,rise/2,rise,rise]
        if descending:
            breaks = [line.length-t for t in reversed(breaks)]
            heights.reverse()
        for l,r,y,h in zip(breaks,breaks[1:],heights,heights[1:]):
            if descending and y == h == rise:
                continue
            emit(terrain,'screened',substring(line,l,r).coords,2.4,y,h)

    approach(west.coords[0], screened[0], False)
    emit(terrain,'screened',screened,2.4,rise,rise)
    approach(east.coords[-1], east.coords[0], True)
    # The first 16 m of the downhill walk are on the common upper terrace.
    ramp = substring(lines['667495960'], 15.7, lines['667495960'].length)
    emit(terrain, 'ramp', ramp.simplify(.15).coords, 1.55, rise, 0)
    return LineString([west.coords[0], *screened, *reversed(east.coords)])


def extend_campus(source, survey, target, old, terrain, streets, buildings, extend_streets):
    ways, lines, relations = survey
    area = coverage.difference(old)
    # The SAM Field and Tavern alignments traverse pedestrian courts. Retain
    # only the short mapped service approach at Ruggles, without parking.
    extra, routes, alleys = extend_streets(source, coverage.difference(old.buffer(14)), terrain,
                                           omit={26369,26368,26529})
    service = lines['1227867359'].buffer(2.9,quad_segs=3)
    emit(terrain,'road',list(service.exterior.coords)[:-1])
    extra.append(service)
    roads = union_all([streets, *extra])
    bridge = science_crossing(lines, terrain)

    turf = []
    field_setback = 4.6
    roofs, lawns, paths, fields = [], [], [bridge.buffer(3.5)], []
    widths = rules['waterfront']['pathHalfWidths']
    campus_paths, cycles = [], []
    sidewalks = []
    for key,line in lines.items():
        if not coverage.intersects(line):
            continue
        tags = ways[key][1]
        if tags.get('building') and line.is_ring and tags.get('layer') != '-1':
            roofs.append(('NW'+key, Polygon(line).buffer(0), tags))
        elif tags.get('highway') in widths and not tags.get('bridge') and not tags.get('tunnel'):
            if tags.get('access') in ('private','no') or tags.get('indoor')=='yes':
                continue
            path = path_surface(line,tags,widths).buffer(0)
            if tags.get('footway') in ('sidewalk','crossing'):
                sidewalks.append(line)
            paths.append(path)
            if 'crossing' in (tags.get('footway'), tags.get('cycleway')):
                continue
            (cycles if tags['highway'] == 'cycleway' else campus_paths).append((path, tags.get('surface')))
        elif line.is_ring:
            if tags.get('leisure')=='pitch':
                field = Polygon(line).buffer(0)
                if tags.get('surface') == 'artificial_turf':
                    # Keep the fence behind the curbside tree pits and walking
                    # strip. Fit the markings and lawn to the same setback.
                    if field.distance(roads) < field_setback:
                        field = field.difference(roads.buffer(field_setback))
                    for part in get_parts(field):
                        turf.append((key,tags.get('sport'),part))
                fields.append(field)
            elif tags.get('landuse')=='grass' or tags.get('leisure') in ('garden','park'):
                lawns.append(Polygon(line).buffer(0))
    # Formal lawns often have untagged outer ways, including the central
    # oval at Centennial. Keep these clear of automatic grove planting.
    formal = union_all([multipolygon(lines, parts) for parts, tags in relations.values()
                        if tags.get('landuse') == 'grass' and all(k in lines for k,_ in parts)])
    # West Village A and several Columbus blocks have split exterior ways.
    for key,(parts,tags) in relations.items():
        if not tags.get('building'):
            continue
        outer = [lines[k] for k,role in parts if role=='outer' and k in lines]
        for ring in get_parts(line_merge(union_all(outer))):
            if ring.is_ring and area.contains(ring.centroid):
                roofs.append(('NR'+key, Polygon(ring).buffer(0),tags))

    occupied = union_all(buildings).buffer(1.8)
    railway = LineString([(750,-990),(990,-1446)]).buffer(11.6,cap_style='flat')
    # OSM walks can fall inside the wider SAM pavement. Reserve the walk
    # from the generated curb even where the source path disappears.
    beside_rail = surface_tracks(ways, lines).buffer(36)
    walk = roads.buffer(3.4).intersection(union_all(sidewalks).buffer(9)).intersection(beside_rail)
    reserve = union_all([roads.buffer(1.5),occupied,bridge.buffer(3),railway])
    lots, records = [], []
    for key,shape,tags in sorted(roofs, key=lambda row: row[0]):
        if shape.area < 65 or not area.contains(shape.centroid):
            continue
        free = shape.difference(reserve)
        if free.intersects(walk):
            free = free.difference(walk)
        for lot in lots:
            if free.intersects(lot):
                free = free.difference(lot.buffer(.08))
        lot = max(get_parts(free), key=lambda p:p.area, default=None)
        if lot is None or lot.area < 60 or lot.buffer(-1.6).is_empty:
            continue
        outline = Polygon(lot.exterior)
        lot = outline.simplify(.28)
        if lot.intersects(roads) or any(lot.intersects(other) for other in lots):
            lot = outline
        if lot.intersects(roads) or any(lot.intersects(other) for other in lots):
            raise ValueError('Campus overlap: '+key)
        levels = tags.get('building:levels','')
        floors = int(levels) if levels.isdigit() else (5 if lot.area>540 else 3)
        height = float(tags.get('height','').removesuffix(' m') or 0)
        lots.append(orient(lot))
        records.append((key,round(height or max(1,floors)*3.8,1)))

    obstacles = union_all([*lots,roads,occupied,railway]).buffer(.8)
    for key, sport, pitch in turf:
        write_pitch(terrain, key, sport, pitch, area, obstacles)
    walks = union_all(paths).intersection(area)
    pitches = union_all(fields).union(formal.difference(walks)).intersection(area).difference(obstacles)
    grass = union_all(lawns).intersection(area).difference(obstacles.union(pitches).union(walks).union(walk))
    for kind,shape in [('grass',grass),('lawn',pitches)]:
        for patch in get_parts(shape.simplify(.35)):
            if patch.area<5 or patch.buffer(-.5).is_empty:
                continue
            emit(terrain,kind,list(patch.exterior.coords)[:-1])
            for hole in patch.interiors:
                emit(terrain,'cut'+kind,list(hole.coords)[:-1])

    # Frame the open oval with trees on the outer lawn panels.
    for a,b in [((893,-1580),(899,-1537)),((939,-1594),(942,-1532)),
                ((905,-1596),(930,-1586)),((903,-1519),(945,-1508))]:
        emit(terrain,'row',[a,b,(9.5,4.6)])

    # Place pedestrian lamps beside long walks, keeping the centreline clear.
    posts = []
    clear = obstacles.union(bridge.buffer(4)).union(pitches)
    for path in paths[1:]:
        if path.area < 75:
            continue
        for segment in get_parts(path.buffer(.45).boundary):
            for d in range(12,int(segment.length),24):
                p = segment.interpolate(d)
                if area.contains(p) and not walks.contains(p) and clear.distance(p)>1.1 and all(p.distance(q)>16 for q in posts):
                    posts.append(p)
                    emit(terrain,'globe',p.coords)
    paved_walks(terrain,campus_paths,cycles,obstacles.union(bridge.buffer(2.45)),grass.union(pitches),posts)
    passages = {
        'NR11777452': (lines['588769373'].buffer(2.85,cap_style='flat'), 4.2),
        'NR11777451': (lines['861231769'].buffer(2.85,cap_style='flat'), 4.2),
    }
    with (target/'lots.txt').open('a') as plan, (target/'blocks.txt').open('a') as walls:
        write_buildings(plan,walls,terrain,lots,records,roads,alleys,set(),
                        dict(passages=passages,pedestrian={k for (k,_),lot in zip(records,lots)
                            if lot.centroid.x < 935 - .37*(lot.centroid.y+1005) and lot.centroid.y < -990},custom=[],stone=[],glassAbove=68,shopBandsX=[]))
        # Mission Hill places the surveyed trees south of this seam.
        hill = Polygon([(600,-1840),(850,-1840),(1000,-1780),(1300,-1820),(1300,-1900),(600,-1900)])
        planted = area.difference(hill)
        index = STRtree(lots+buildings)
        excluded = union_all([union_all(paths), pitches, bridge.buffer(3), railway])
        trunks = []
        with (source/'bbtrees.csv').open(encoding='utf-8-sig') as file:
            for row in csv.DictReader(file):
                if not row['x_longitude'] or not row['y_latitude']:
                    continue
                p = Point(local(row['x_longitude'],row['y_latitude']))
                p = planted.contains(p) and street_tree(p,roads,index,excluded)
                if p:
                    trunks.append(p)
                    emit(walls,'tree',p.coords,round(min(5,2+.11*float(row['dbh'] or 0)),2))
        print(len(trunks),'campus street trees')
    streetscape(terrain,[row for row in routes if not row[4]],extra,lots+buildings,posts+trunks,old)
