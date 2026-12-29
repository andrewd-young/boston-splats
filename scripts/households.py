"""Record the homes and rooms the City assesses in each Mission Hill house.

Run after mission.py. It needs only the cached assessments and the standard library.
"""
import json
from collections import Counter, defaultdict
from pathlib import Path

folder = Path('data/mission-hill')
units = {'R1': 1, 'R2': 2, 'R3': 3}
rules = json.loads(Path('data/back-bay.json').read_text())


def local(lon, lat):
    # The projection in map_inputs.py, which needs shapely to load.
    (x, z), scale, (lon0, lat0) = rules['axis'], rules['scale'], rules['origin']
    east, north = (lon - lon0) * 82390, (lat - lat0) * 111100
    return scale * (x * east - z * north), scale * (z * east + x * north)


def outlines(geometry):
    parts = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
    return [[local(*p[:2]) for p in part[0]] for part in parts]


def contains(ring, x, z):
    odd = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > z) != (d > z) and x < a + (z - b) * (c - a) / (d - b):
            odd = not odd
    return odd


def samples(corners, count=8):
    (a, b), (c, d), _, (e, f) = corners
    steps = [(i + .5) / count for i in range(count)]
    return [(a + (c - a) * u + (e - a) * v, b + (d - b) * u + (f - b) * v) for u in steps for v in steps]


def whole(value):
    return int(value) if value == int(value) else value


def rooms(row):
    # Kitchens count as rooms here. Baths and halls do not.
    half = int(row['hlf_bth'] or 0)
    return dict(bedrooms=int(row['bed_rms'] or 0), baths=int(row['full_bth'] or 0) + half,
                **(dict(half=half) if half else {}), rooms=int(row['tt_rms'] or 0))


def styles(row, room):
    # One letter a flat: not remodeled, semi-modern, modern or luxury.
    return ''.join((row[f'{room}_style{i}'] or '')[:1] for i in (1, 2, 3))


def upkeep(row):
    """How the City describes the inside. Each value keeps only its code."""
    found = dict(kitchen=styles(row, 'kitchen'), bath=styles(row, 'bthrm'),
                 condition=(row['int_cond'] or '')[:1], heat=(row['heat_type'] or '')[:1])
    return {k: v for k, v in found.items() if v}


def homes(rows):
    """What one parcel records: a whole house, or each of its condo units."""
    condos = [r for r in rows if r['lu'] == 'CD']
    if condos:
        # Unit floors start at 1. A unit on floor 0 begins in the basement.
        if any(r['cd_floor'] is None or not r['res_floor'] or not r['tt_rms'] for r in condos):
            return
        condos.sort(key=lambda r: (r['cd_floor'], r['unit_num'] or ''))
        return dict(households=len(condos), units=[
            dict(floor=int(r['cd_floor']), storeys=whole(r['res_floor']), **rooms(r), **upkeep(r)) for r in condos])
    if len(rows) == 1 and rows[0]['lu'] in units:
        row = rows[0]
        found = dict(households=units[row['lu']], **upkeep(row))
        if row['tt_rms'] and row['res_floor']:
            found.update(storeys=whole(row['res_floor']), **rooms(row))
        return found


if __name__ == '__main__':
    houses = json.loads((folder / 'houses.json').read_text())
    # The units of a condo building repeat its parcel outline.
    parcels = defaultdict(list)
    for row in json.loads(Path('target/hill-assessments.json').read_text()):
        if row['geometry']:
            for ring in outlines(row['geometry']):
                parcels[tuple(ring)].append(row['properties'])
    boxes = []
    for ring, rows in parcels.items():
        xs, zs = zip(*ring)
        boxes.append((min(xs), max(xs), min(zs), max(zs), ring, rows))
    matched, tally = {}, Counter()
    for line in (folder / 'lots.txt').read_text().splitlines():
        key, _, *values = line.split()
        if key not in houses:
            continue
        numbers = list(map(float, values))
        spots = samples(list(zip(numbers[::2], numbers[1::2])))
        # As in identity.py, most of the footprint must stand on one parcel.
        hits = [rows for left, right, low, high, ring, rows in boxes
                if sum(left <= x <= right and low <= z <= high and contains(ring, x, z)
                       for x, z in spots) >= .75 * len(spots)]
        if len(hits) == 1:
            matched[key] = hits[0]
    # A parcel's rooms cannot be divided between two houses that stand on it.
    shared = Counter(id(rows) for rows in matched.values())
    found = {}
    for key, rows in matched.items():
        record = homes(rows)
        if record and shared[id(rows)] > 1:
            record = dict(households=record['households']) if 'units' not in record else None
        tally['units' if record and 'units' in record else 'house' if record else 'none'] += 1
        if record:
            found[key] = record
    lines = ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(found.items()))
    (folder / 'households.json').write_text('{\n' + lines + '\n}\n')
    print(tally)
