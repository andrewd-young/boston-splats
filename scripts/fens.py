"""Compile the Back Bay Fens from an OSM XML map after East Fenway infill."""
import sys
from pathlib import Path
from math import atan2, ceil
from shapely import box, LineString, Point, Polygon, get_parts, union_all
from shapely.geometry.polygon import orient
from district import walk_surfaces, emit, multipolygon, osm_geometry, path_surface, write_buildings
from pitches import playing_area


def patches(out, kind, shape, simplify=True):
    # Cut records subtract from the entire district layer. Split loops through
    # their holes so an enclosed island (a court or path) survives that union.
    pending = list(get_parts(shape.simplify(.12) if simplify else shape))
    while pending:
        p = pending.pop()
        if p.geom_type != 'Polygon' or p.area < .4:
            continue
        if p.interiors:
            x,z,u,v = p.bounds
            mid = Polygon(p.interiors[0]).representative_point().x
            for half in [box(x,z,mid,v),box(mid,z,u,v)]:
                pending.extend(get_parts(p.intersection(half)))
            continue
        emit(out, kind, p.exterior.coords[:-1])


def plots(out, area, walks):
    # Keep a common orientation within each allotment, with shared aisles.
    for part in get_parts(area.difference(walks.buffer(.6))):
        for x in range(int(part.bounds[0]), int(part.bounds[2]), 8):
            for z in range(int(part.bounds[1]), int(part.bounds[3]), 6):
                strip = LineString([(x-3,z),(x+3,z)])
                if not part.contains(strip.buffer(2.3)):
                    continue
                # Vary the opening side and the working space independently of neighbours.
                gate = -1 if (x*17+z*31)%13<6 else 1
                # A shared narrow entrance on the working side leaves the aisles unobstructed.
                emit(out, 'walksite', [(x,z)], 'allotment', 3, gate*1.570796)
                for d in (-1,1):
                    emit(out,'walksite',[(x-3,z+d*2.16)],'wirepanel',6,1.570796)
                emit(out,'walksite',[(x-gate*3,z-2.16)],'wirepanel',4.32,0)
                for dz in (-2.16,.68):
                    emit(out,'walksite',[(x+gate*3,z+dz)],'wirepanel',1.48,0)
                for d in (-1,1):
                    length = 1.6 + ((x*7+z*17+d*3)%11)*.1
                    emit(out,'walksite',[(x+gate*(2.65-length),z+d*.94)],'border',round(length,2),0)
                if (x*13+z*7)%9<3:
                    emit(out,'walksite',[(x-gate*2.5,z+.9)],'yew',1.9,0)


def compile_park(source):
    ways, lines, relations = osm_geometry([source])
    park = multipolygon(lines, relations['17488385'][0])
    water = union_all([multipolygon(lines, relations[k][0]) for k in ('7261831','19121065')])
    water = water.intersection(park.buffer(4))
    field = Polygon(lines['327880251'])
    track = Polygon(lines['327880250'])
    infield = Polygon(lines['29078531'])
    stands = Polygon(lines['327880899'])
    assert field.equals(infield) and track.contains(infield)
    gardens = union_all([Polygon(lines[str(i)]) for i in range(814025980,814025985)])
    rose = Polygon(lines['29078412'])
    memorial = Polygon(lines['546932362'])
    courts = Polygon(lines['29078562'])
    paths, roads, bridges = [], [], []
    for key,line in lines.items():
        tags = ways[key][1]
        kind = tags.get('highway')
        if not kind or line.distance(park)>18 or tags.get('tunnel'):
            continue
        if kind in ('footway','path','cycleway','steps','pedestrian','track'):
            if line.intersects(park.buffer(3)):
                path = path_surface(line,tags,{'cycleway':1.65,'footway':1.05})
                paths.append((path,tags.get('surface')))
                if tags.get('bridge') and line.intersects(water):
                    bridges.append(line)
        elif tags.get('name') in ('Fenway','Park Drive','Agassiz Road','Agassiz Bridge','Boylston Street'):
            roads.append(line.buffer(4.6 if tags.get('oneway')=='yes' else 6.3))
    streets = union_all(roads).intersection(park.buffer(19)).difference(water)
    # Continue the tagged fine-gravel rings along the inferred arbor axis.
    paths.extend([(LineString([(289,-1709),(350,-1712)]).buffer(1.55),'fine_gravel'),
                  (Point(289,-1709).buffer(5),'fine_gravel')])
    walks = union_all([p for p,_ in paths]+[courts,stands.buffer(.5)]).intersection(park.buffer(5))
    # Replace inferred parcels on public land. Retain surveyed buildings.
    base = Path('data/fenway')
    removed, existing = set(), []
    for row in (base/'lots.txt').read_text().splitlines():
        key,_,*v = row.split()
        p = Polygon(list(zip(map(float,v[::2]),map(float,v[1::2])))).buffer(0)
        if key.startswith('F') and p.intersection(park).area>1:
            removed.add(key)
        elif not key.startswith('Fens'):
            existing.append(p)
    occupied = union_all(existing)
    streets = streets.difference(occupied.buffer(2))
    footprints, records = [], []
    for key,line in lines.items():
        tags = ways[key][1]
        if not tags.get('building') or not line.is_ring or line.distance(park)>128:
            continue
        shape = Polygon(line).simplify(.55)
        if not shape.is_valid or shape.area<25 or shape.distance(occupied)<1 or shape.intersects(streets):
            continue
        height = tags.get('building:levels','')
        h = float(height)*3.4 if height.isdecimal() else (5 if park.intersects(shape) else 16)
        footprints.append(orient(shape))
        records.append(('Fens'+key,round(h,1)))
    clear = union_all(footprints).buffer(.8)
    with (base/'fens.txt').open('w') as out:
        patches(out,'basin',water)
        patches(out,'road',streets)
        paving = walks.difference(clear).simplify(.12)
        patches(out,'walkway',paving,simplify=False)
        # The final ground clips these masks against turf and roads. Extend
        # them past the walk edge to avoid coincident cuts at the grade mesh.
        masks = paving.buffer(.04, quad_segs=1)
        for kind, surface in walk_surfaces(masks, paths):
            patches(out,kind,surface,simplify=False)
        patches(out,'park',park)
        patches(out,'lawn',park.difference(clear))
        formal = union_all([rose.buffer(2),memorial,gardens,field.buffer(4),Point(386,-1679).buffer(6)])
        patches(out,'grass',park.difference(formal.union(clear)))
        # The two survey rings share stations. Keep these pairs for lane paint.
        outer,inner = track.exterior.coords[:-1],infield.exterior.coords[:-1]
        assert len(outer)==len(inner) and all(Point(a).distance(Point(b))<5 for a,b in zip(outer,inner))
        corners = playing_area(field,'soccer').exterior.coords[1:4]
        emit(out,'track',outer,'327880251',3)
        emit(out,'turf',corners+inner,'327880251','soccer_softball','open')
        for line in bridges:
            emit(out,'span',[line.coords[0],line.coords[-1]],1.65,.14,.14)
        plots(out,gardens,walks)
        # Ironwork follows the actual garden outline, interrupted at entries.
        for run in get_parts(rose.boundary.difference(walks.buffer(.45))):
            count = ceil(run.length/2.1)
            for i in range(count):
                a,b = (run.interpolate(t/count,normalized=True) for t in (i,i+1))
                emit(out,'walksite',a.coords,'fence',round(a.distance(b),3),
                     round(atan2(b.x-a.x,b.y-a.y),5))
        # Leave alternating stretches of open water and planted banks.
        banks = park.difference(union_all([water,walks,streets,clear]))
        for ring in get_parts(water.boundary):
            for i in range(0,int(ring.length),2):
                if i%37>24:
                    continue
                a,b = ring.interpolate(i),ring.interpolate(i+1)
                for side in (-1,1):
                    p = Point(a.x+side*(b.y-a.y),a.y-side*(b.x-a.x))
                    if banks.contains(p.buffer(.42)):
                        emit(out,'walksite',p.coords,'tuft' if i%6 else 'shrub',1.3+i%7*.15,0)
        with (base/'fens-lots.txt').open('w') as lots, (base/'fens-blocks.txt').open('w') as walls:
            write_buildings(lots,walls,out,footprints,records,streets,[],set(),
                            dict(custom=[],stone=[],glassAbove=45,shopBandsX=[]))
    for name,index in [('lots',0),('blocks',1)]:
        path = base/(name+'.txt')
        rows = path.read_text().splitlines(True)
        path.write_text(''.join(row for row in rows if row.split()[index] not in removed))


if __name__ == '__main__':
    compile_park(sys.argv[1])
