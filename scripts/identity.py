"""Join Boston FY25 assessment evidence to whole buildings in district metres."""
from collections import defaultdict, Counter
import json
from pathlib import Path
from shapely import Polygon, STRtree, union_all
from shapely.geometry import shape
from shapely.affinity import affine_transform
from assessments import snapshot
from district import axis_x, axis_z, scale, lon0, lat0


def parcels(rows):
    # Repeated condo units share a single parcel. Never let their count vote.
    groups = defaultdict(list)
    a, b = scale * axis_x * 82390, -scale * axis_z * 111100
    d, e = scale * axis_z * 82390, scale * axis_x * 111100
    transform = [a, b, d, e, -a * lon0 - b * lat0, -d * lon0 - e * lat0]
    for row in rows:
        if row['geometry']:
            groups[shape(row['geometry']).normalize()].append(row['properties'])
    shapes = [affine_transform(g, transform).buffer(0) for g in groups]
    return STRtree(shapes), list(groups.values())


def footprints(layers=('lots', 'back-bay/air-rights', 'fenway/lots', 'fenway/fens-lots', 'lansdowne/lots')):
    parts = defaultdict(list)
    for name in layers:
        for line in Path('data', name + '.txt').read_text().splitlines():
            if not line.strip():
                continue
            key, _, *coords = line.split()
            points = iter(map(float, coords))
            parts[key].append(Polygon(zip(points, points)).buffer(0))
    for key, rings in parts.items():
        yield key, union_all(rings)


def match(lot, tree):
    scores = sorted(((lot.intersection(tree.geometries[i]).area / lot.area, int(i))
                     for i in tree.query(lot)), reverse=True)
    if not scores or scores[0][0] < .75:
        return 'weak', scores
    if len(scores) > 1 and scores[1][0] > .20:
        return 'ambiguous', scores
    if lot.area < .12 * tree.geometries[scores[0][1]].area:
        return 'secondary', scores
    return 'matched', scores


def evidence(rows):
    # Resolve each characteristic independently. An unknown value cannot
    # outvote a known value and a conflict cannot select a random unit.
    def agreed(values):
        known = set(values) - {None}
        return known.pop() if len(known) == 1 else '-'

    def use(row):
        kind = (row['bldg_type'] or '').upper()
        if 'OFFICE' in kind or 'COLLEGE (ACADEMIC)' in kind:
            return 'office'
        if row['lu'] in {'CD', 'A', 'R1', 'R2', 'R3', 'R4'} or 'DORMITORY' in kind:
            return 'home'

    roof = agreed((r['roof_structure'] or '').split(' - ')[0] or None for r in rows)
    era = agreed('early' if r['yr_built'] < 1940 else 'later'
                 for r in rows if 1700 < (r['yr_built'] or 0) <= 2025)
    finish = agreed((r['ext_fnished'] or '').split(' - ')[0] or None for r in rows)
    year = agreed(str(int(r['yr_built'])) for r in rows if 1700 < (r['yr_built'] or 0) <= 2025)
    kind = agreed(r['bldg_type'] for r in rows)
    row = {'RM - Row Middle':'middle', 'RE - Row End':'end'}.get(kind, '-')
    trade = 'mixed' if agreed(r['lu'] for r in rows) == 'RC' else (
        'retail' if kind == '320 - RET/WHSL/SERVICE' else '-')
    return (roof if roof in {'M', 'F', 'H', 'G', 'S', 'L'} else '-',
            agreed(use(r) for r in rows), era,
            {'01': 'brick', '02': 'stone', '07': 'stone', '03': 'concrete',
             '04': 'precast', 'K': 'concrete', '06':'glazing', 'B':'masonry'}.get(finish, '-'),
            year, row, trade)


if __name__ == '__main__':
    tree, groups = parcels(json.loads(snapshot.read_text()))
    audit = {}
    records = []
    for key, lot in footprints():
        reason, scores = match(lot, tree)
        audit[key] = dict(reason=reason, candidates=[
            [groups[i][0]['objectid'], round(score, 3)] for score, i in scores[:2]])
        if reason == 'matched':
            values = evidence(groups[scores[0][1]])
            if any(v != '-' for v in values):
                records.append(' '.join((key, *values)))
            else:
                audit[key]['reason'] = 'unknown'
    Path('data/identity.txt').write_text('\n'.join(sorted(records)) + '\n')
    Path('target/identity-audit.json').write_text(json.dumps(audit))
    print(Counter(r['reason'] for r in audit.values()))
