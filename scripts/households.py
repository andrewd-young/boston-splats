"""Record how many households the City assesses in each Mission Hill house.

Run after mission.py. It needs only the cached assessments and the standard library.
"""
import json
from collections import Counter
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


if __name__ == '__main__':
    houses = json.loads((folder / 'houses.json').read_text())
    parcels = []
    for row in json.loads(Path('target/hill-assessments.json').read_text()):
        if row['geometry']:
            for ring in outlines(row['geometry']):
                xs, zs = zip(*ring)
                parcels.append((min(xs), max(xs), min(zs), max(zs), ring, row['properties']['lu']))
    found, tally = {}, Counter()
    for line in (folder / 'lots.txt').read_text().splitlines():
        key, _, *values = line.split()
        if key not in houses:
            continue
        numbers = list(map(float, values))
        spots = samples(list(zip(numbers[::2], numbers[1::2])))
        # As in identity.py, most of the footprint must stand on one kind of parcel.
        shares = Counter()
        for left, right, low, high, ring, use in parcels:
            inside = sum(left <= x <= right and low <= z <= high and contains(ring, x, z) for x, z in spots)
            if inside >= .75 * len(spots):
                shares[use] += 1
        use = next(iter(shares)) if len(shares) == 1 else None
        tally[use] += 1
        if use in units:
            found[key] = units[use]
    lines = ',\n'.join(f'  "{k}": {v}' for k, v in sorted(found.items()))
    (folder / 'households.json').write_text('{\n' + lines + '\n}\n')
    print(tally)
