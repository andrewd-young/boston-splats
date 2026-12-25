"""Attach public inventory evidence to existing streets, trees and buildings."""
import csv
import json
import sys
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from math import hypot
from pathlib import Path
from district import local
from identity import footprints
from shapely import STRtree, Point, Polygon
from urllib.parse import quote


def tree_records(source, report):
    coords = set()
    for layer in ['blocks', 'fenway/blocks', 'lansdowne/blocks', 'mission-hill/blocks', 'trees']:
        for line in Path('data', layer + '.txt').read_text().splitlines():
            if layer == 'trees' or line.startswith('tree '):
                fields = line.split()
                x, z = fields[1:3] if layer == 'trees' else fields[2:4]
                coords.add((float(x), float(z)))
    families = {'gleditsia': 'locust', 'zelkova': 'zelkova', 'tilia': 'linden', 'pyrus': 'pear',
                'acer': 'maple', 'ulmus': 'elm', 'ginkgo': 'ginkgo', 'quercus': 'oak',
                'platanus': 'plane', 'liquidambar': 'sweetgum', 'fraxinus': 'ash',
                'celtis': 'hackberry', 'prunus': 'cherry', 'malus': 'crab', 'crataegus': 'crab',
                'syringa': 'crab', 'amelanchier': 'crab', 'cornus': 'crab', 'carpinus': 'hornbeam',
                'ostrya': 'hornbeam', 'gymnocladus': 'coffee', 'liriodendron': 'tulip',
                'ailanthus': 'heaven', 'betula': 'birch', 'robinia': 'locust', 'sophora': 'locust'}
    with (source / 'bbtrees.csv').open(encoding='utf-8-sig') as file:
        rows = [row for row in csv.DictReader(file) if row['x_longitude']]
    surveyed = [tuple(round(v, 2) for v in local(row['x_longitude'], row['y_latitude'])) for row in rows]
    placed = {}
    for i, p in enumerate(surveyed):
        if p in coords:
            coords.remove(p)
            placed[i] = p
    # The street compilers nudge a trunk back from the curb. Pair each moved
    # trunk with its nearest unclaimed survey row so the species still applies.
    cells = {}
    for i, (x, z) in enumerate(surveyed):
        if i not in placed:
            cells.setdefault((x // 3, z // 3), []).append(i)
    pairs = sorted((hypot(surveyed[i][0] - x, surveyed[i][1] - z), i, (x, z))
                   for x, z in coords for u in (-1, 0, 1) for v in (-1, 0, 1)
                   for i in cells.get((x // 3 + u, z // 3 + v), []))
    for gap, i, p in pairs:
        if gap > 2.5:
            break
        if i not in placed and p in coords:
            coords.remove(p)
            placed[i] = p
    for i, (x, z) in sorted(placed.items()):
        row = rows[i]
        name = row['spp_com'].lower()
        genus = row['spp_bot'].lower().partition(' ')[0]
        empty = any(t in name for t in ['vacant', 'empty pit', 'scheduled planting', 'stump'])
        group = 'empty' if empty else 'crimson' if 'crimson king' in name else families.get(genus, 'other')
        report['trees'][group] += 1
        yield 'tree', x, z, group, float(row['dbh'] or 0)


def tagged(obj):
    return {t.get('k'): t.get('v') for t in obj.findall('tag')}


def fixture_records(source, report):
    fixtures = {('amenity', 'bench'): 'bench', ('amenity', 'waste_basket'): 'bin',
                ('amenity', 'bicycle_parking'): 'rack', ('emergency', 'fire_hydrant'): 'hydrant',
                ('highway', 'street_lamp'): 'globe'}
    nodes = {}
    for name in ['bbw', 'bbe', 'bbm', 'park-source', 'nu-boston', 'fens', 'west', 'east',
                 'hill-north', 'hill']:
        for obj in ET.parse(source / (name + '.osm')).getroot().iter('node'):
            x, z = local(obj.get('lon'), obj.get('lat'))
            tags = tagged(obj)
            if tags and -1308 <= x <= 1740 and -3360 <= z <= 594:
                nodes[obj.get('id')] = (round(x, 2), round(z, 2), tags)
    for key, (x, z, tags) in nodes.items():
        if tags.get('access') in ('private', 'no') or tags.get('indoor') == 'yes' or tags.get('level', '0') != '0':
            continue
        for (tag, value), kind in fixtures.items():
            if tags.get(tag) == value:
                report['fixtures'][kind] += 1
                yield 'fixture', x, z, kind, key


def business_points(paths):
    # Ground-floor food, drink and retail tenants. Banks and services keep
    # the ordinary facade because no local storefront describes them.
    places = {}
    for path in paths:
        for obj in ET.parse(path).getroot().iter('node'):
            tags = tagged(obj)
            trade = tags.get('shop') or tags.get('amenity')
            if (('shop' in tags or trade in ('restaurant', 'cafe', 'fast_food', 'bar', 'pub'))
                    and trade not in ('no', 'vacant') and tags.get('indoor') != 'yes'
                    and tags.get('access') not in ('private', 'no')
                    and '0' in tags.get('level', '0').split(';')):
                x, z = local(obj.get('lon'), obj.get('lat'))
                places[obj.get('id')] = (round(x, 2), round(z, 2), trade)
    return places


def business_records(source, report):
    # Mission Hill shops occupy ordinary rowhouses that parcel use calls homes.
    lots = dict(footprints(['mission-hill/lots']))
    keys = list(lots)
    index = STRtree(list(lots.values()))
    for node, (x, z, trade) in business_points(source / (n + '.osm') for n in ['hill-north', 'hill']).items():
        hits = index.query(Point(x, z), predicate='within')
        if len(hits) == 1:
            report['buildings']['businesses'] += 1
            yield 'business', keys[hits[0]], x, z, trade, node


def osm_records(source, report):
    nodes, buildings = {}, {}
    for name in ['bbw', 'bbe', 'bbm', 'park-source', 'nu-boston', 'fens', 'west', 'east']:
        coords = {}
        for obj in ET.parse(source / (name + '.osm')).getroot():
            tags = tagged(obj)
            if obj.tag == 'node':
                x, z = local(obj.get('lon'), obj.get('lat'))
                coords[obj.get('id')] = (x, z)
                if tags and -1308 <= x <= 1240 and -2330 <= z <= 594:
                    nodes[obj.get('id')] = (round(x, 2), round(z, 2), tags)
            elif obj.tag == 'way' and 'building' in tags:
                ring = [coords.get(n.get('ref')) for n in obj.findall('nd')]
                if len(ring) >= 4 and ring[0] == ring[-1] and None not in ring:
                    buildings[obj.get('id')] = (tags, Polygon(ring).buffer(0))

    yield from building_records(nodes, buildings, report['buildings'])


def building_records(nodes, buildings, counts):
    lots = dict(footprints())
    keys = list(lots)
    index = STRtree(list(lots.values()))
    doors, numbers = defaultdict(list), defaultdict(set)

    def address(key, tags):
        n = tags.get('addr:housenumber', '')
        if n.isdecimal() and 0 < int(n) <= 9999:
            numbers[key].add(int(n))

    for node, (x, z, tags) in nodes.items():
        if (tags.get('amenity') == 'restaurant' and tags.get('indoor') != 'yes'
                and tags.get('access') not in ('private', 'no')
                and {'0', '-1'}.intersection(tags.get('level', '0').split(';'))):
            # Only bind to a containing Back Bay roof, never across the street.
            point = Point(x, z)
            hits = [keys[i] for i in index.query(point, predicate='within')
                    if keys[i].startswith('B')]
            if len(hits) == 1:
                seating = tags.get('outdoor_seating', '-')
                yield 'restaurant', hits[0], x, z, seating if seating in ('yes', 'no') else '-', node
                counts['restaurants'] += 1
        entrance = tags.get('entrance')
        public = (entrance in ('main', 'yes', 'residential', 'shop', 'staircase')
                  and tags.get('access') not in ('private', 'no')
                  and tags.get('level', '0') == '0' and tags.get('indoor') != 'yes')
        if not public and 'addr:housenumber' not in tags:
            continue
        pt = Point(x, z)
        nearby = [keys[i] for i in index.query(pt.buffer(1.5))]
        if 'addr:housenumber' in tags:
            matches = [key for key in nearby if lots[key].distance(pt) <= .5]
            if len(matches) == 1:
                address(matches[0], tags)
        if public:
            hits = sorted((lots[k].boundary.distance(pt), k) for k in nearby)
            if not hits or hits[0][0] > 1.5 or (len(hits) > 1 and hits[1][0] - hits[0][0] < .45):
                counts['unmatched_or_ambiguous_doors'] += 1
                continue
            distance, key = hits[0]
            doors[key].append((entrance != 'main', distance, x, z))

    # The City roof IDs differ from OSM. Require substantial overlap in
    # both directions so a single rowhouse cannot describe an entire block.
    matches = defaultdict(list)
    for osm_id, (tags, shape) in buildings.items():
        direct = next((prefix + osm_id for prefix in ('NW', 'Fens') if prefix + osm_id in lots), None)
        if direct:
            matches[direct].append(tags)
            continue
        if shape.area < 10:
            continue
        for i in index.query(shape):
            key = keys[i]
            lot = lots[key]
            if not key.startswith(('NW', 'Fens')) and lot.intersection(shape).area >= .8 * max(lot.area, shape.area):
                matches[key].append(tags)
    for key, lot in lots.items():
        tags = matches[key][0] if len(matches[key]) == 1 else {}
        address(key, tags)
        levels = tags.get('building:levels', '')
        levels = int(levels) if levels.isdecimal() else 0
        number = next(iter(numbers[key])) if len(numbers[key]) == 1 else 0
        if levels or number or doors[key]:
            x, z = min(doors[key])[2:] if doors[key] else ('-', '-')
            counts['levels'] += bool(levels)
            counts['numbers'] += bool(number)
            counts['doors'] += bool(doors[key])
            yield 'building', key, levels, number, x, z
        name = tags.get('name', '').strip()
        if name and len(name) <= 60 and not lot.is_empty:
            pt = lot.representative_point()
            counts['labels'] += 1
            yield 'label', round(pt.x, 2), round(pt.y, 2), quote(name)


def compile_details(source):
    report = {'buildings': Counter(), 'trees': Counter(), 'fixtures': Counter()}
    records = list(tree_records(source, report))
    records.extend(osm_records(source, report))
    records.extend(fixture_records(source, report))
    records.extend(business_records(source, report))
    Path('data/details.txt').write_text(''.join(' '.join(map(str, row)) + '\n' for row in sorted(records)))
    Path('target').mkdir(exist_ok=True)
    Path('target/details-audit.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    compile_details(Path(sys.argv[1]))
