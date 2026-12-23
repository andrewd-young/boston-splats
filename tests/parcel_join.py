"""Run with python3 -B tests/parcel_join.py and Shapely 2."""
import sys
from pathlib import Path
from shapely import box, STRtree

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from identity import evidence, match, parcels

lot = box(0, 0, 10, 10)
assert match(lot, STRtree([lot]))[0] == 'matched'
assert match(lot, STRtree([box(0, 0, 7, 10)]))[0] == 'weak'
assert match(lot, STRtree([lot, box(7, 0, 10, 10)]))[0] == 'ambiguous'
assert match(lot, STRtree([box(-20, -20, 20, 20)]))[0] == 'secondary'

unit = dict(lu='CD', bldg_type='RM - Row Middle', yr_built=1881,
            roof_structure='M - Mansard', ext_fnished='B - Brick/Stone')
rows = [dict(geometry=polygon.__geo_interface__, properties=unit) for polygon in (lot, lot.reverse())]
tree, groups = parcels(rows)
assert len(groups) == 1
assert evidence(groups[0]) == ('M', 'home', 'early', 'masonry', '1881', 'middle', '-')
assert evidence([unit, unit, dict(unit, roof_structure='F - Flat')]) == ('-', 'home', 'early', 'masonry', '1881', 'middle', '-')

# A shared party wall cannot locate a door. Conflicting addresses are omitted.
from collections import Counter
from unittest.mock import patch
import details

counts = Counter()
with patch.object(details, 'footprints', return_value=[('A', lot), ('B', box(10, 0, 20, 10))]):
    nodes = {'1': (10, 5, {'entrance': 'main'}),
             '2': (5, 0, {'entrance': 'yes', 'addr:housenumber': '2'}),
             '3': (15, 0, {'entrance': 'yes', 'access': 'private'})}
    ways = {'4': ({'building:levels': '4', 'addr:housenumber': '3'}, lot),
            '5': ({'building:levels': '9'}, box(10, 0, 26, 10))}
    assert list(details.building_records(nodes, ways, counts)) == [('building', 'A', 4, 0, 5, 0)]
    assert counts['unmatched_or_ambiguous_doors'] == 1
