"""Infer curb crossings from named, at-grade SAM junction arms."""
from collections import defaultdict
from pathlib import Path
import json
import sys
from shapely import LineString, Point, box, prepare, union_all
from infill import outlines
from campus import coverage
from district import emit, local, output, rules


def junctions(features, boundary):
    nodes = defaultdict(list)
    for item in features:
        attrs = item['properties']
        name = attrs['st_name']
        if not item['geometry'] or not name or attrs['cfcc'] not in rules['parking']['classes']:
            continue
        coords = [local(*p[:2]) for p in item['geometry']['coordinates']]
        for path,level in [(coords,attrs['f_zlev']), (coords[::-1],attrs['t_zlev'])]:
            if level or not boundary.contains(Point(path[0])):
                continue
            key = tuple(round(v,1) for v in path[0])
            nodes[key].append((name, LineString(path), rules['streetHalfWidths'].get(name,5.6)))
    for key,arms in sorted(nodes.items()):
        if len(arms)>=3 and len({name for name,_,_ in arms})>=2:
            yield arms


def crossings(features, roads, boundary):
    prepare(roads)
    used = []
    for arms in junctions(features,boundary):
        for name,line,w in arms:
            # Step past the flare until both ends meet a curb. A divided
            # carriageway or skew junction may need a larger setback.
            start = max(width for other,_,width in arms if name!=other)+2.5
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


if __name__=='__main__':
    features = json.loads((Path(sys.argv[1])/'bb-sam.json').read_text())['features']
    # Keep the two survey extents independent for the standalone Back Bay map.
    bounds = box(*rules['streetBounds'])
    roads = list(outlines('district.txt',1,{'road'}))
    for path,boundary in [('back-bay',bounds), ('fenway',box(-118,-1555,782,-850).union(coverage).difference(bounds))]:
        if path=='fenway':
            roads.extend(outlines('fenway/streets.txt',1,{'road'}))
        with (output/path/'crosswalks.txt').open('w') as out:
            for stripe in crossings(features,union_all(roads),boundary):
                emit(out,'crosswalk',stripe.coords)
