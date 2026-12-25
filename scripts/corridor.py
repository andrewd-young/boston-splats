"""Fit a street with a median track reservation to City curbs and OSM routes.

Usage: corridor.py SNAPSHOTS [NAME]. Each entry in data/corridors.json names the
street, one OSM route relation per direction and the authored tunnel approach.
Tracks, platforms, stations, stops and street running follow from the relations.
"""
import json
import sys
from pathlib import Path
from statistics import median
from shapely import LineString, Point, Polygon, STRtree
from shapely.ops import linemerge
from map_inputs import local, osm_geometry, osm_routes, output

cache = Path('target')
# Half width of the paired track bed.
bed = 4.5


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


def surface_track(route, ways, lines, portal):
    """Join a route's running rails outside the tunnel, starting at the portal."""
    rails = [ref for kind, ref, role in route if kind == 'way' and not role and ref in lines]
    tunnel = [k for k in rails if ways[k][1].get('tunnel')]
    track = linemerge([lines[k] for k in rails if k not in tunnel])
    track = min(getattr(track, 'geoms', [track]), key=Point(portal).distance)
    if Point(portal).distance(Point(track.coords[0])) > Point(portal).distance(Point(track.coords[-1])):
        track = track.reverse()
    # The authored portal has to stay near the mapped end of the tunnel.
    mouth = Point(track.coords[0])
    assert Point(portal).distance(mouth) < 15 and min(lines[k].distance(mouth) for k in tunnel) < .1
    return track


def compile_corridor(corridor, source):
    site = json.loads((output/'corridors.json').read_text())[corridor]
    street_name, portal, mall, incline = (site[k] for k in ('street', 'portal', 'approach', 'incline'))
    files = [source/'nu-boston.osm', cache/'hill-north.osm', cache/'hill.osm']
    ways, lines, _ = osm_geometry(files)
    nodes, routes, areas = osm_routes(files)
    pair = [routes[str(k)] for k in site['routes']]
    first, second = (surface_track(r, ways, lines, portal) for r in pair)
    region = Polygon(json.loads((output/site['boundary']).read_text()))
    center = []
    for s in range(0, int(first.length), 3):
        p = first.interpolate(s)
        q = second.interpolate(second.project(p))
        center.append(((p.x+q.x)/2, (p.y+q.y)/2))
    # Follow the tracks until they leave the last neighborhood on the route.
    inside = [region.contains(Point(p)) for p in center]
    entry = inside.index(True)
    center = center[:next(i for i in range(entry, len(center)) if not inside[i])]

    curbs = [LineString([local(*p[:2]) for p in f['geometry']['coordinates']])
             for f in json.loads((cache/'sidewalks/6.json').read_text())]
    index = STRtree(curbs)
    def hits(line, u, side, lo, hi):
        ray = LineString([line.at(u, side*lo), line.at(u, side*hi)])
        origin = Point(line.at(u, 0))
        found = [origin.distance(ray.intersection(curbs[i])) for i in index.query(ray, predicate='intersects')]
        return min(found, default=None)

    # The reservation ends at the junction beyond its last inner curb.
    # A stop without a platform is a street stop.
    tracks = Axis(center)
    last = max(u for u in range(0, int(tracks.length), 2)
               if any(hits(tracks, u, side, 3.2, 9.4) for side in (-1, 1)))
    own = {n for refs, t in ways.values() if t.get('highway') and t.get('name') == street_name for n in refs}
    cross = {n for refs, t in ways.values() if t.get('highway') and t.get('footway') is None
             and t.get('name') not in (None, street_name) for n in refs}
    # Side streets meet the two carriageways at different points. Wait for both.
    met = {-1: [], 1: []}
    for n in own & cross:
        u, d = tracks.locate(nodes[n][0])
        if u > last and abs(d) < 20:
            met[1 if d > 0 else -1].append(u)
    junction = max(min(us) for us in met.values())
    split = next(i for i, p in enumerate(center) if tracks.line.project(Point(p)) > junction)
    print('street running from', [round(v) for v in center[split]], 'last inner curb', round(last), 'junction', round(junction))
    axis = Axis([portal, *center[:split+1]])

    served = {ref for route in pair for _, ref, _ in route}
    stations, stops = {}, {}
    for title, members in areas:
        title = site.get('signs', {}).get(title, title)
        halts = [ref for kind, ref, role in members if kind == 'node' and not role]
        keys = sorted(ref for kind, ref, role in members if role == 'platform' and ref in served and ref in lines)
        if not any(ref in served for _, ref, _ in members) or not halts or halts[0] not in nodes:
            continue
        place = Point(nodes[halts[0]][0])
        if tracks.line.distance(place) > 20 or not 0 < tracks.line.project(place) < tracks.length:
            continue
        if keys:
            stations[title] = keys
        else:
            stops[title] = place
    stations = dict(sorted(stations.items(), key=lambda s: axis.line.project(lines[s[1][0]].centroid)))
    stops = dict(sorted(stops.items(), key=lambda s: tracks.line.project(s[1])))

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
        if not t.get('highway') or t.get('tunnel') or t.get('name') == street_name or not line.crosses(axis.line):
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
    # Replace the SAM segments that this surface covers.
    run = LineString([mall, *axis.line.coords])
    surface = Polygon(road)
    segments = []
    for f in json.loads((source/'bb-sam.json').read_text())['features']:
        t = f['properties']
        if f['geometry'] and t['st_name'] == street_name.rsplit(' ', 1)[0]:
            segments.append((t, LineString([local(*p[:2]) for p in f['geometry']['coordinates']])))
    replace = [t['segment_id'] for t, line in segments if not t['f_zlev'] and not t['t_zlev']
               and line.intersection(surface).length > line.length/2]

    # North of the mall each carriageway keeps its SAM line. Measure the curb on
    # its right, past the inner walls of the Massachusetts Avenue underpass.
    outer = {}
    for t, line in segments:
        if t['segment_id'] in replace or run.project(line.centroid) or line.length < 20:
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
    street = LineString([vertex[-1], *center[split+1:]])
    halts = {name: street.project(p) for name, p in stops.items()}
    marks = [0, *sorted(halts.values()), street.length]
    route = [vertex[-1]]
    for a, b in zip(marks, marks[1:]):
        part = LineString([street.interpolate(a), *[Point(p) for p in street.coords
                           if a < street.project(Point(p)) < b], street.interpolate(b)]).simplify(.2)
        route += [[r2(v) for v in p] for p in part.coords[1:]]
    # The carriageways merge where the one-way pair ends.
    merged = min(min(tracks.line.project(Point(p)) for p in lines[k].coords) for k, (_, t) in ways.items() if k in lines and t.get('highway') and t.get('name') == street_name
                 and t.get('oneway') != 'yes')
    divided = sum(tracks.line.project(Point(p)) < merged for p in route)
    data = dict(replace=sorted(replace), outer=outer, road=road, sections=sections, street=route, divided=divided,
                stops={name: [r2(v) for v in street.interpolate(u).coords[0]] for name, u in halts.items()})
    (output/f'{corridor}.json').write_text(json.dumps(data, indent=1)+'\n')
    print('largest offset from the tracks', round(max(LineString(vertex).distance(axis.line.interpolate(u)) for u in range(10, int(axis.length))), 2))
    print(len(sections), 'sections', len(replace), 'segments', len(road), 'curb points', len(route), 'street points')
    print('openings', [(round(a), round(b), round(axis.line.interpolate((a+b)/2).y)) for a, b in openings])
    for p in platforms:
        print('platform', p[0], p[1], [round(v) for v in axis.at(p[2], 0)], [round(v) for v in axis.at(p[3], 0)])


if __name__ == '__main__':
    for corridor in sys.argv[2:] or json.loads((output/'corridors.json').read_text()):
        compile_corridor(corridor, Path(sys.argv[1]))
