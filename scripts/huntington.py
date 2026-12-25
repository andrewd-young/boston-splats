"""Fit Huntington Avenue and its track reservation to City curbs and OSM."""
import json
import sys
from pathlib import Path
from statistics import median
from shapely import LineString, Point, STRtree
from shapely.ops import linemerge
from map_inputs import local, osm_geometry

out = Path('data/huntington.json')
cache = Path('target')
# Tracks from the portal to the local boundary, one list for each direction.
inbound = ['832390269', '832390270', '832390273', '218004436']
outbound = ['832390268', '832390271', '832390272', '9267575']
portal = (600, -1150)
# The planted mall between the Symphony underpass and the portal.
mall = (553, -1040)
join = -2778
boundary = -3297
bed = 4.5
# The tracks climb out of the tunnel here, so nothing crosses them.
incline = 141
stations = {
    'Northeastern University': ['117737230', '117737240'],
    'Museum of Fine Arts': ['534711751', '534711754'],
    'Longwood Medical Area': ['534708149', '534708150'],
    'Brigham Circle': ['534708146', '534708147'],
}
stops = {'Fenwood Road': '69483568', 'Mission Park': '1176681869'}


class Axis:
    # Distances along the line, with positive offsets to the left of the
    # corridor frame used by the viewer.
    def __init__(self, points):
        self.line = LineString(points)
        self.length = self.line.length

    def frame(self, u):
        a, b = (self.line.interpolate(max(0, min(self.length, u+d))) for d in (-1.5, 1.5))
        n = a.distance(b)
        p = self.line.interpolate(u)
        return p.x, p.y, (b.x-a.x)/n, (b.y-a.y)/n

    def at(self, u, d):
        x, z, dx, dz = self.frame(u)
        return x+dz*d, z-dx*d

    def locate(self, p):
        u = self.line.project(Point(p))
        x, z, dx, dz = self.frame(u)
        return u, (p[0]-x)*dz-(p[1]-z)*dx


def fill(values, window=2):
    """Interpolate gaps, then reject isolated hits on bays and refuges."""
    known = [i for i, v in enumerate(values) if v is not None]
    clean = {}
    for i in known:
        near = [values[j] for j in known if abs(i-j) <= window]
        if abs(values[i]-median(near)) < .9:
            clean[i] = values[i]
    known = sorted(clean)
    result = []
    for i in range(len(values)):
        lo = max((k for k in known if k <= i), default=known[0])
        hi = min((k for k in known if k >= i), default=known[-1])
        t = (i-lo)/(hi-lo) if hi > lo else 0
        result.append(clean[lo]*(1-t)+clean[hi]*t)
    return result


def merge(ranges, gap=6):
    result = []
    for a, b in sorted(ranges):
        if result and a-result[-1][1] < gap:
            result[-1][1] = max(b, result[-1][1])
        else:
            result.append([a, b])
    return result


def straights(axis, blocked, tolerance=.2, step=4):
    """Few straight sections near the axis, keeping platforms and crossings whole."""
    count = round(axis.length/step)
    at = [axis.length*i/count for i in range(count+1)]
    points = [axis.line.interpolate(u) for u in at]
    joints = [i for i, u in enumerate(at) if i in (0, count) or not any(a < u < b for a, b in blocked)]
    best = {0: (0, None)}
    for j in joints[1:]:
        def cost(i):
            chord = LineString([points[i], points[j]])
            error = max((chord.distance(points[k]) for k in range(i+1, j)), default=0)
            return best[i][0]+1+(error/tolerance)**2, i
        best[j] = min(cost(i) for i in joints if i < j)
    cuts = [count]
    while cuts[-1]:
        cuts.append(best[cuts[-1]][1])
    return [at[i] for i in reversed(cuts)]


def reduce(rows, tolerance=.12):
    """Drop samples that both edges can interpolate."""
    if len(rows) < 3:
        return rows
    a, b = rows[0], rows[-1]
    def error(row):
        t = (row[0]-a[0])/(b[0]-a[0])
        return max(abs(row[k]-a[k]-t*(b[k]-a[k])) for k in (1, 2))
    i = max(range(1, len(rows)-1), key=lambda i: error(rows[i]))
    if error(rows[i]) < tolerance:
        return [a, b]
    return reduce(rows[:i+1], tolerance)[:-1]+reduce(rows[i:], tolerance)


def compile_avenue(source):
    ways, lines, _ = osm_geometry([source/'nu-boston.osm', cache/'hill-north.osm', cache/'hill.osm'])
    pair = [linemerge([lines[k] for k in keys]) for keys in (inbound, outbound)]
    pair[1] = lines['9267575'].union(pair[1])
    first = pair[0]
    if first.coords[0][1] < first.coords[-1][1]:
        first = first.reverse()
    center = []
    for s in range(0, int(first.length), 3):
        p = first.interpolate(s)
        q = pair[1].interpolate(pair[1].project(p)) if pair[1].geom_type == 'LineString' else min(
            (g.interpolate(g.project(p)) for g in pair[1].geoms), key=p.distance)
        if p.y < boundary-12:
            break
        center.append(((p.x+q.x)/2, (p.y+q.y)/2))
    split = next(i for i, p in enumerate(center) if p[1] < join)
    axis = Axis([portal, *center[:split+1]])

    curbs = [LineString([local(*p[:2]) for p in f['geometry']['coordinates']])
             for f in json.loads((cache/'sidewalks/6.json').read_text())]
    index = STRtree(curbs)
    def hits(line, u, side, lo, hi):
        ray = LineString([line.at(u, side*lo), line.at(u, side*hi)])
        origin = Point(line.at(u, 0))
        found = [origin.distance(ray.intersection(curbs[i])) for i in index.query(ray, predicate='intersects')]
        return min(found, default=None)

    # The mall has a single road edge on each side. The reservation also has
    # an inner curb, which stops at every opening for cross traffic.
    approach = Axis([mall, portal])
    step = 2
    edge = {}
    for name, line in [('approach', approach), ('axis', axis)]:
        n = int(line.length//step)
        edge[name] = {side: fill([hits(line, i*step, side, 9.8, 17.2) for i in range(n+1)], 4)
                      for side in (-1, 1)}
    n = int(axis.length//step)
    raw = {side: [hits(axis, i*step, side, 3.2, 9.4) for i in range(n+1)] for side in (-1, 1)}
    inner = {side: [max(bed+.05, v) for v in fill(raw[side], 4)] for side in (-1, 1)}

    openings = []
    for i in range(n+1):
        if raw[-1][i] is None and raw[1][i] is None:
            openings.append((i*step-1, i*step+1))
    openings = [(a, b) for a, b in merge(openings, 5) if b-a > 9]
    walks = []
    for key, line in lines.items():
        t = ways[key][1]
        if not t.get('highway') or t.get('tunnel') or t.get('name') == 'Huntington Avenue' or not line.crosses(axis.line):
            continue
        for p in getattr(line.intersection(axis.line), 'geoms', [line.intersection(axis.line)]):
            u, along = axis.line.project(p), line.project(p)
            if u < incline:
                continue
            a, b = (axis.locate(line.interpolate(max(0, min(line.length, along+d))).coords[0]) for d in (-4, 4))
            skew = max(-1.2, min(1.2, (b[0]-a[0])/(b[1]-a[1])))
            if t.get('footway') == 'crossing':
                walks.append((u, skew))
                reach = 1.9+abs(skew)*bed
            else:
                reach = 4.6 if t['highway'] == 'service' else 7
            openings.append((max(.5, u-reach), min(axis.length, u+reach)))
    # Turning traffic uses the whole circle beyond the last crossing.
    openings.append((max(u for u, _ in walks)-2.6, axis.length))
    openings = merge(openings)

    platforms = []
    for name, keys in stations.items():
        for key in keys:
            ends = [axis.locate(p) for p in lines[key].coords]
            side = 1 if median(d for _, d in ends) > 0 else -1
            a, b = min(u for u, _ in ends), max(u for u, _ in ends)
            # Mapped ends can overlap the walk that serves them.
            for lo, hi in openings:
                if lo < a+8 and hi > a:
                    a = hi
                if hi > b-8 and lo < b:
                    b = lo
            platforms.append((name, side, a, b, (a+b)/2))

    # Keep the boarding area usable where the curb pinches in beside a platform.
    for _, side, a, b, _ in platforms:
        for i in range(n+1):
            if a-2 <= i*step <= b+2:
                inner[side][i] = max(inner[side][i], 5.3)

    # A joint may bend the flush panels where cross traffic passes.
    blocked = [(u-3.5, u+3.5) for u, _ in walks]
    # Platforms bend with the track, but ramps, signs and shelters stay straight.
    for _, _, a, b, shelter in platforms:
        blocked += [(a-.1, a+16), (b-16, b+.1), (shelter-7, shelter+7)]
    blocked += [(0, incline+1), (axis.length-24, axis.length)]
    cuts = straights(axis, blocked)
    r1 = lambda v: round(v, 1)
    r2 = lambda v: round(v, 2)
    vertex = [[r2(v) for v in axis.line.interpolate(u).coords[0]] for u in cuts]
    vertex[0] = list(portal)
    centers = {name: sum(p[4] for p in platforms if p[0] == name)/2 for name in stations}
    sections = []
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        chord = Axis([vertex[i], vertex[i+1]])
        def place(u, d=0):
            return chord.locate(axis.at(u, d))
        rows = {}
        samples = [a, *[k*step for k in range(n+1) if a < k*step < b], b]
        for label, values in [('median', inner), ('curbs', edge['axis'])]:
            table = []
            for u in samples:
                k = min(n, round(u/step))
                row = [r1(place(u)[0])]
                for side in (-1, 1):
                    row.append(r2(abs(place(u, side*values[side][k])[1])))
                table.append(row)
            rows[label] = reduce(table)
        section = dict(start=vertex[i], end=vertex[i+1],
                       crossings=[[r1(max(0, place(l)[0])), r1(min(chord.length, place(r)[0]))]
                                  for l, r in openings if l < b and r > a],
                       walks=[[r1(place(u)[0]), r2(k)] for u, k in sorted(walks) if a <= u <= b], **rows)
        here = []
        for name, side, l, r, shelter in platforms:
            lo, hi = max(a, l), min(b, r)
            if hi-lo < .1:
                continue
            span = sorted(inner[side][k] for k in range(n+1) if lo <= k*step <= hi)
            piece = dict(side=side, range=[r1(place(lo)[0]), r1(place(hi)[0])],
                         ends=[lo == l, hi == r],
                         outer=r2(min(abs(place(u, side*span[len(span)//10])[1]) for u in (lo, (lo+hi)/2, hi))))
            if lo <= shelter <= hi:
                piece['shelter'] = r1(place(shelter)[0])
                section['sign'] = name
            here.append(piece)
            # Bring a crossing up to a ramp that ends just short of it.
            for gate in section['crossings']:
                if piece['ends'][1] and 0 < gate[0]-piece['range'][1] < 2:
                    gate[0] = piece['range'][1]
                if piece['ends'][0] and 0 < piece['range'][0]-gate[1] < 2:
                    gate[1] = piece['range'][0]
        if here:
            section['platforms'] = here
        for name, u in centers.items():
            if a <= u < b:
                section.update(station=name, stop=r1(place(u)[0]))
        sections.append(section)

    # One surveyed surface replaces both buffered SAM carriageways.
    ring = {}
    for side in (-1, 1):
        ring[side] = [line.at(i*step, side*v) for name, line in [('approach', approach), ('axis', axis)]
                      for i, v in enumerate(edge[name][side])]
        ring[side] = LineString(ring[side]).simplify(.1).coords
    road = [[r2(v) for v in p] for p in [*ring[1], *reversed(ring[-1])]]
    replace = []
    for f in json.loads((source/'bb-sam.json').read_text())['features']:
        t = f['properties']
        if t['st_name'] != 'Huntington' or not f['geometry'] or t['f_zlev'] or t['t_zlev']:
            continue
        line = LineString([local(*p[:2]) for p in f['geometry']['coordinates']])
        if join < line.centroid.y < mall[1]:
            replace.append(t['segment_id'])

    # North of the mall each carriageway keeps its SAM line. Measure the curb on
    # its right, past the inner walls of the Massachusetts Avenue underpass.
    outer = {}
    for f in json.loads((source/'bb-sam.json').read_text())['features']:
        t = f['properties']
        if t['st_name'] != 'Huntington' or not f['geometry'] or t['segment_id'] in replace:
            continue
        line = LineString([local(*p[:2]) for p in f['geometry']['coordinates']])
        if line.centroid.y < mall[1] or line.length < 20:
            continue
        reach = 5 if t['cfcc'] == 'A60' else 11.6
        rows = []
        for u in range(2, int(line.length)-1, 4):
            p, q = line.interpolate(u), line.interpolate(u+.5)
            ray = LineString([p, (p.x+(q.y-p.y)*2*reach, p.y-(q.x-p.x)*2*reach)])
            found = [p.distance(ray.intersection(curbs[i])) for i in index.query(ray, predicate='intersects')]
            if found and max(found) > 1:
                rows.append((u, max(found)))
        if len(rows) < 3:
            continue
        middle = sorted(d for _, d in rows)[len(rows)//2]
        rows = [(u, d) for u, d in rows if abs(d-middle) < 2.5]
        kept = LineString(rows).simplify(.12).coords if len(rows) > 1 else rows
        outer[str(t['segment_id'])] = [[r2(u), r2(d)] for u, d in kept]

    # Beyond the circle both tracks share the carriageway. Stops stay vertices.
    street = LineString([vertex[-1], *[p for p in center[split+1:] if p[1] >= boundary]])
    nodes = {}
    import xml.etree.ElementTree as xml
    for path in (cache/'hill-north.osm', cache/'hill.osm'):
        for e in xml.parse(path).getroot().iter('node'):
            if e.get('id') in stops.values():
                nodes[e.get('id')] = local(float(e.get('lon')), float(e.get('lat')))
    halts = {name: street.project(Point(nodes[key])) for name, key in stops.items()}
    marks = [0, *sorted(halts.values()), street.length]
    route = [vertex[-1]]
    for a, b in zip(marks, marks[1:]):
        part = LineString([street.interpolate(a), *[Point(p) for p in street.coords
                           if a < street.project(Point(p)) < b], street.interpolate(b)]).simplify(.2)
        route += [[r2(v) for v in p] for p in part.coords[1:]]
    data = dict(replace=sorted(replace), outer=outer, road=road, sections=sections, street=route,
                stops={name: [r2(v) for v in street.interpolate(u).coords[0]] for name, u in halts.items()})
    out.write_text(json.dumps(data, indent=1)+'\n')
    print('largest offset from the tracks', round(max(LineString(vertex).distance(axis.line.interpolate(u)) for u in range(10, int(axis.length))), 2))
    print(len(sections), 'sections', len(replace), 'segments', len(road), 'curb points', len(route), 'street points')
    print('openings', [(round(a), round(b), round(axis.line.interpolate((a+b)/2).y)) for a, b in openings])
    for p in platforms:
        print('platform', p[0], p[1], [round(v) for v in axis.at(p[2], 0)], [round(v) for v in axis.at(p[3], 0)])


if __name__ == '__main__':
    compile_avenue(Path(sys.argv[1]))
