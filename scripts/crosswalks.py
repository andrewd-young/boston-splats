"""Infer curb crossings from named, at-grade SAM junction arms."""
from collections import defaultdict
from pathlib import Path
import json
import sys
from shapely import LineString, Point, box, prepare
from infill import road_surface
from campus import coverage, surface_tracks
from lansdowne import lansdowne_area
from district import avenue, centerline, emit, local, output, rules, osm_geometry


def junctions(features, boundary):
    nodes = defaultdict(list)
    for item in features:
        attrs = item['properties']
        name = attrs['st_name']
        if not item['geometry'] or not name or attrs['cfcc'] not in rules['parking']['classes'] + ['A25']:
            continue
        coords = [local(*p[:2]) for p in item['geometry']['coordinates']]
        center = list(centerline(item).coords)
        surveyed = attrs['segment_id'] in avenue['replace']
        width = 4.6 if surveyed else rules['streetHalfWidths'].get(name,5.6)
        for node,path,level in [(coords[0],center,attrs['f_zlev']), (coords[-1],center[::-1],attrs['t_zlev'])]:
            if level or not boundary.contains(Point(node)):
                continue
            # Streets meet at the source node, before any curb offset.
            key = tuple(round(v,1) for v in node)
            nodes[key].append((name, LineString(path), width, surveyed))
    for key,arms in sorted(nodes.items()):
        if len(arms)>=3 and len({arm[0] for arm in arms})>=2:
            yield arms


def crossings(features, roads, boundary):
    prepare(roads)
    used = []
    for arms in junctions(features,boundary):
        for name,line,w,surveyed in arms:
            if surveyed:
                continue  # Its own crossings come with the track reservation.
            # Step past the flare until both ends meet a curb. A divided
            # carriageway or skew junction may need a larger setback.
            # Measure from the crossing street's own centerline.
            tip = line.interpolate(1)
            x,z = line.coords[0]
            start = max(width+(path.coords[0][0]-x)*(tip.x-x)+(path.coords[0][1]-z)*(tip.y-z)
                        for other,path,width,_ in arms if name!=other)+2.5
            for step in range(10):
                u = start+step
                if u>line.length/2:
                    break
                a,b,p = [line.interpolate(d) for d in (u-1,u+1,u)]
                if a.distance(b)<1:
                    continue
                nx,nz = (b.y-a.y)/a.distance(b),(a.x-b.x)/a.distance(b)
                def at(v):
                    return (p.x+nx*v,p.y+nz*v)
                if any(roads.contains(Point(at(sign*(w+.9)))) for sign in (-1,1)):
                    continue
                stripe = LineString([at(-w+.18),at(w-.18)])
                if not roads.covers(stripe.buffer(1.25,cap_style='flat')):
                    continue
                if all(stripe.distance(prior)>3.1 for prior in used):
                    used.append(stripe)
                    yield stripe
                break


def side_streets(source, roads, used):
    # Divided roads split a SAM junction into separate nodes. Recover the
    # walks beside the tracks from OSM. The corridor owns the rail crossings.
    ways, lines, _ = osm_geometry([source/'nu-boston.osm'])
    tracks = surface_tracks(ways, lines)
    for key, line in lines.items():
        tags = ways[key][1]
        if tags.get('footway')!='crossing' or tags.get('bridge') or tags.get('tunnel'):
            continue
        if not coverage.contains(line) or not 10 < line.distance(tracks) < 25 or line.length < 8:
            continue
        a,b = line.coords[0],line.coords[-1]
        dx,dz = (b[0]-a[0])/line.length,(b[1]-a[1])/line.length
        # Move away from the avenue until the full paint width fits between
        # two sidewalk landings, allowing for offsets between surveys.
        def probe(offset):
            return LineString([(x+offset*dz+t*dx,z-offset*dx+t*dz)
                               for (x,z),t in [(a,-7),(b,7)]])
        side = 1 if probe(1).distance(tracks)>probe(-1).distance(tracks) else -1
        for step in range(10):
            ray = probe(step*side)
            span = ray.intersection(roads)
            if span.geom_type!='LineString' or span.is_empty or not 6 < span.length < 32:
                continue
            if min(Point(p).distance(span) for p in ray.coords)<1:
                continue
            if not all(probe(step*side+d).intersection(roads).length < span.length+3 for d in (-1.5,1.5)):
                continue
            if all(span.distance(other)>3.1 for other in used):
                used.append(span)
            break


if __name__=='__main__':
    features = json.loads((Path(sys.argv[1])/'bb-sam.json').read_text())['features']
    # Keep the two survey extents independent for the standalone Back Bay map.
    bounds = box(*rules['streetBounds'])
    paths = ['district.txt']
    for path,boundary in [('back-bay',bounds), ('fenway',box(-118,-1555,782,-850).union(coverage).difference(bounds)),
                          ('lansdowne',lansdowne_area.difference(bounds))]:
        if path!='back-bay':
            paths.append(path+'/streets.txt')
        with (output/path/'crosswalks.txt').open('w') as out:
            roads = road_surface(paths)
            stripes = list(crossings(features,roads,boundary))
            if path=='fenway':
                side_streets(Path(sys.argv[1]), roads, stripes)
            for stripe in stripes:
                emit(out,'crosswalk',stripe.coords)
