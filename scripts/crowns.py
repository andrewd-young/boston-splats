"""Place trees at the crowns the City measured from 2024 leaf-on LiDAR.

Run `crowns.py fetch [BOUNDS]` to save the snapshot. The Mission Hill compiler
plants its own crowns. Then save the city ground with `node scripts/ground.ts`
and run `crowns.py plant` for every other neighborhood.
"""
import json
import sys
from pathlib import Path
from random import Random
from urllib.parse import urlencode
from urllib.request import urlopen
import numpy as np
from shapely import LineString, MultiLineString, MultiPoint, Point, Polygon, STRtree, clip_by_rect, get_parts, prepare, union_all
from shapely.geometry import GeometryCollection
from shapely.ops import nearest_points
from map_inputs import local

service = ('https://gisportal.boston.gov/arcgis/rest/services/BPRD/'
           'Tree_Canopy_Data_2024/FeatureServer/12/query')
snapshot = Path('target/tree-crowns.json')
foot = .3048
# Mission Hill below the campus that owns the pavement and planting at the join.
hill = Polygon(json.loads(Path('data/mission-hill/boundary.json').read_text())).intersection(
    Polygon([(600, -1840), (850, -1840), (1000, -1780), (1300, -1820), (1850, -1840), (1850, -3500), (600, -3500)]))
nowhere = GeometryCollection()
# Likely species where no survey names one, by mature height. Estimates.
tall = ['maple']*5+['elm']*4+['oak']*4+['heaven']*3+['locust']*2+['ash', 'hackberry', 'linden']
middle = ['maple']*4+['crimson']*2+['cherry']*3+['heaven']*3+['elm']*2+['birch', 'hackberry', 'linden', 'pear']
small = ['crab']*4+['cherry']*3+['hornbeam']*2+['birch', 'maple']
parks = ['maple']*4+['linden']*4+['oak']*4+['elm']*3+['locust']*2+['plane']*2+['zelkova', 'sweetgum', 'cherry']
woods = ['oak']*5+['maple']*4+['cherry']*2+['heaven']*2+['locust']*2+['birch', 'ash', 'elm']


def is_tree(radius, height):
    """Smaller crowns are shrubs."""
    return radius >= 1.6 and height >= 3.6


def tree_row(p, radius, height, kind=None, wild=False):
    """Write the row `treeSite` reads. The nominal size keeps spacing and shade
    rules, and the measured crown sets the form."""
    return ' '.join(map(str, ['tree', round(min(6, max(1.2, radius/1.7)), 2), round(p.x, 2), round(p.y, 2),
                              round(radius, 1), round(height, 1), kind or '-', *(['wild'] if wild else [])]))


def fetch(bounds='-71.1202,42.3240,-71.0598,42.3735'):
    def query(**params):
        area = dict(geometry=bounds, inSR=4326, geometryType='esriGeometryEnvelope',
                    spatialRel='esriSpatialRelIntersects')
        with urlopen(service+'?'+urlencode({**area, **params}), timeout=60) as response:
            page = json.load(response)
        if 'error' in page:
            raise ValueError(page['error'])
        return page
    listed = set(query(where='1=1', returnIdsOnly='true', f='json')['objectIds'])
    rows, last = {}, -1
    # Offset paging repeats some rows and skips others. Continue from the last ID.
    while batch := query(where=f'objectid>{last}', orderByFields='objectid', resultRecordCount=1000,
                         outFields='objectid,height,radius', outSR=4326, f='geojson')['features']:
        rows.update((f['properties']['objectid'], f) for f in batch)
        last = batch[-1]['properties']['objectid']
    # The service lists about one percent of IDs that it never returns.
    print(len(rows), 'crowns', len(listed-set(rows)), 'listed without a record')
    if len(listed-set(rows)) > .02*len(listed):
        raise ValueError('Incomplete crown download')
    snapshot.write_text(json.dumps(dict(type='FeatureCollection', features=[rows[k] for k in sorted(rows)])))


def tiles(shape, size=64):
    """Cut a large outline into pieces a nearest-point search can index."""
    left, low, right, high = shape.bounds
    columns = [clip_by_rect(shape, x, low, x+size, high) for x in np.arange(left, right, size)]
    pieces = [clip_by_rect(c, c.bounds[0], z, c.bounds[2], z+size)
              for c in columns if not c.is_empty for z in np.arange(low, high, size)]
    return STRtree([p for p in pieces if p.area > 0])


class Crowns:
    def __init__(self, area):
        self.items = []
        for f in json.loads(snapshot.read_text())['features']:
            p = Point(local(*f['geometry']['coordinates'][:2]))
            height, radius = float(f['properties']['height'])*foot, f['properties']['radius']*foot
            # Taller or needle-thin returns come from roofs, walls and masts.
            if height < min(32, 6+6*radius) and area.contains(p):
                self.items.append((p, radius, height))
        self.index = STRtree([p for p, _, _ in self.items])
        self.free = set(range(len(self.items)))

    def woods(self, mapped):
        """Outline closed canopy at least 14 m across, and any over mapped woodland."""
        crowns = [p.buffer(r+3, quad_segs=3) for p, r, h in self.items if is_tree(r, h)]
        # Bridge the gaps between crowns, then drop street rows and lone trees.
        cover = union_all(crowns).buffer(-3, quad_segs=3)
        closed = cover.buffer(-7, quad_segs=3).buffer(7, quad_segs=3)
        return union_all([p for p in get_parts(closed) if p.area > 900]).union(mapped.intersection(cover))

    def claim(self, p, reach=3.5):
        """Take the crown over a surveyed trunk."""
        near = [i for i in self.index.query(p, predicate='dwithin', distance=reach) if i in self.free]
        if near:
            i = min(near, key=lambda i: self.items[i][0].distance(p))
            self.free.discard(i)
            return self.items[i][1:]

    def plant(self, trunks, open_ground, woodland, play=nowhere, known=(), grounds=nowhere):
        """Yield the crowns no survey covers, stepping trunks off walls and paving."""
        placed = [*trunks]
        taken = STRtree(placed)
        fresh = {}
        ground = tiles(open_ground)
        # The largest crown keeps its spot where several crowd together.
        for i in sorted(self.free, key=lambda i: (-self.items[i][1], i)):
            p, radius, height = self.items[i]
            # Hoops and climbing frames also return small crowns.
            if radius < 2.6 and play.intersects(p):
                continue
            q = nearest_points(ground.geometries[ground.nearest(p)], p)[0]
            if q.distance(p) > min(3, .6*radius+.8) or len(taken.query(q, predicate='dwithin', distance=1.8)):
                continue
            cell = int(q.x//2), int(q.y//2)
            if any(q.distance(o) < 1.8 for a in (-1, 0, 1) for b in (-1, 0, 1)
                   for o in fresh.get((cell[0]+a, cell[1]+b), [])):
                continue
            fresh.setdefault(cell, []).append(q)
            wild = woodland.intersects(q)
            named = next((kind for x, z, kind in known if p.distance(Point(x, z)) < 2), None)
            rng = Random(f'crown:{p.x:.1f},{p.y:.1f}')
            choices = (woods if wild else small if height <= 7.5 else parks if grounds.intersects(q)
                       else tall if height > 14 else middle)
            yield q, radius, height, named or rng.choice(choices), wild


def plant_city(target=Path('data/crowns.txt')):
    ground = json.loads(Path('target/ground.json').read_text())
    def layer(name):
        return union_all([Polygon(rings[0], rings[1:]).buffer(0) for rings in ground[name]])
    roads, walks, roofs = layer('roads'), layer('walks'), layer('roofs')
    city = union_all([layer('coverage'), layer('grass'), roofs.buffer(15)]).difference(hill)
    prepare(city)
    crowns = Crowns(city)
    # Take the reach of the survey from its own points. Gaps under 180 m are
    # treeless ground, and the river and city limits stay outside.
    reach = MultiPoint([p for p, _, _ in crowns.items]).buffer(90, quad_segs=3).union(hill.buffer(90))
    reach = reach.buffer(-75, quad_segs=3).simplify(4)
    solid = [roads.buffer(.5), roofs.buffer(.7), layer('water').buffer(.4), walks.buffer(.35),
             layer('parking').buffer(.3), layer('pitches').buffer(1),
             *[LineString([a, b]).buffer(width/2+1) for a, b, width in ground['spans']],
             MultiPoint(ground['doors']).buffer(2.2), MultiLineString(ground['fences']).buffer(.45)]
    open_ground = city.difference(union_all(solid))
    prepare(open_ground)
    # Crews keep the limbs over streets and park walks high.
    pruned = union_all([roads.buffer(4), walks.buffer(1.5)])
    grounds = layer('parks')
    prepare(pruned)
    prepare(grounds)
    trunks, claims, count = [Point(p) for p in ground['planted']+ground['surveyed']+ground['designed']], 0, 0
    with target.open('w') as file:
        for part in getattr(reach, 'geoms', [reach]):
            print('measured', *[round(v) for p in part.exterior.coords[:-1] for v in p], file=file)
        # A planned row is drawn regularly, so its crowns stand further off.
        for (x, z), near in [*[(p, 3.5) for p in ground['surveyed']], *[(p, 7) for p in ground['designed']]]:
            crown = None if hill.contains(Point(x, z)) else crowns.claim(Point(x, z), near)
            if crown:
                claims += 1
                print('claim', x, z, *[round(v, 1) for v in crown], file=file)
        for q, radius, height, kind, _ in list(crowns.plant(trunks, open_ground, nowhere, grounds=grounds)):
            if not is_tree(radius, height):
                continue
            count += 1
            print(tree_row(q, radius, height, kind, pruned.intersects(q)), file=file)
    print(claims, 'surveyed trees measured', count, 'more from', len(crowns.items), 'crowns')


if __name__ == '__main__':
    {'fetch': fetch, 'plant': plant_city}[sys.argv[1]](*sys.argv[2:])
