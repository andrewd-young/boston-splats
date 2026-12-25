"""Rank non-junction SAM crossings and fit open highway cuts to compiled streets."""
import argparse
import json
from pathlib import Path

from shapely import LineString, STRtree, box, get_parts, union_all
from campus import coverage
from lansdowne import lansdowne_area
from district import highways, local, output, replaced, rules, separate
from infill import fenway_area, outlines, road_surface


def audit(source):
    bounds = box(*rules['streetBounds']).union(fenway_area.buffer(14)).union(coverage).union(lansdowne_area)
    paths, records = [], []
    for item in json.loads((source/'bb-sam.json').read_text())['features']:
        if item['geometry']:
            line = LineString([local(*p[:2]) for p in item['geometry']['coordinates']])
            if bounds.intersects(line):
                paths.append(line)
                records.append(item['properties'])
    # Exit and entrance ramps can meet the network only at shared endpoints.
    ramps = []
    for line, t in zip(paths, records):
        levels = (t['f_zlev'], t['t_zlev'])
        if t['cfcc'] not in highways['rampClasses'] or min(levels) >= 0 or max(levels) < 0:
            continue
        key = t['segment_id']
        corridor = next((c['id'] for c in highways['corridors'] if key in c['replace']), None)
        treatment = corridor or ('covered' if key in highways['covered'] else 'review')
        ramps.append(dict(segment=key, treatment=treatment,
                          streetView=panorama(*line.coords[0 if levels[0] == 0 else -1])))
    index = STRtree(paths)
    groups = []
    for i, line in enumerate(paths):
        # A shared endpoint is an ordinary junction, not an overpass.
        for j in index.query(line, predicate='crosses'):
            if j >= i:
                continue
            pair = [records[i], records[j]]
            if not any(t['f_zlev'] or t['t_zlev'] or separate(t) for t in pair):
                continue
            ids = sorted(t['segment_id'] for t in pair)
            handled = any(separate(t) or t['segment_id'] in replaced
                          or t['segment_id'] in highways['existing'] for t in pair)
            for pt in get_parts(line.intersection(paths[j])):
                if pt.geom_type != 'Point' or not bounds.contains(pt):
                    continue
                near = [g for g in groups if any(pt.distance(p) < 48 for p in g['points'])]
                group = dict(points=[pt], pairs=[ids], review=[] if handled else [ids])
                for g in near:
                    groups.remove(g)
                    for key in group:
                        group[key].extend(g[key])
                groups.append(group)
    for g in groups:
        points = g.pop('points')
        x,z = union_all(points).centroid.coords[0]
        g['location'] = [round(x,1),round(z,1)]
        g['streetView'] = panorama(x,z)
    return ramps, sorted(groups,key=lambda g: -len(g['pairs']))


def panorama(x,z):
    lon,lat = rules['origin']
    a,b = rules['axis']
    return ('https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='
            f'{lat+(a*z-b*x)/111100:.7f},{lon+(a*x+b*z)/82390:.7f}')


def openings():
    # Reserve actual bridge sidewalks and foundations before excavating.
    streets = road_surface(['district.txt','fenway/streets.txt','lansdowne/streets.txt'])
    lots = union_all([lot for name in ['lots.txt','back-bay/air-rights.txt','fenway/lots.txt','lansdowne/lots.txt']
                      for lot in outlines(name,2)])
    reserve = streets.buffer(3.7).union(lots.buffer(1.6))
    for trench in highways['trenches']:
        axis = LineString(trench['axis'])
        space = axis.buffer(trench['width'],cap_style='flat').difference(reserve)
        # Discard narrow slivers left at angled bridge abutments.
        for p in get_parts(space.buffer(-1.3).buffer(1.3).simplify(.45)):
            if p.area > 150 and not p.interiors:
                yield dict(route=trench['id'],ring=[[round(x,2),round(z,2)]
                           for x,z in list(p.exterior.coords)[:-1]])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--write',action='store_true',help='rebuild the highway openings')
    args = parser.parse_args()
    ramps, groups = audit(args.source)
    report = Path('target/grade-audit.json')
    report.parent.mkdir(exist_ok=True)
    report.write_text(json.dumps(dict(crossings=groups,ramps=ramps),indent=2)+'\n')
    print(sum(len(g['pairs']) for g in groups),'crossings in',len(groups),'groups,',
          sum(len(g['review']) for g in groups),'unassigned,', len(ramps),'ramps,',
          sum(r['treatment']=='review' for r in ramps),'to review')
    if args.write:
        (output/'back-bay/cuts.json').write_text(json.dumps(list(openings()))+'\n')
