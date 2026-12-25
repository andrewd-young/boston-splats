"""Read geographic inputs without depending on compiled neighborhood files."""
import json
from pathlib import Path
import xml.etree.ElementTree as ET
from shapely import LineString


output = Path('data')
rules = json.loads((output / 'back-bay.json').read_text())
scale = rules['scale']
lon0, lat0 = rules['origin']
axis_x, axis_z = rules['axis']


def local(lon, lat):
    east = (float(lon) - lon0) * 82390
    north = (float(lat) - lat0) * 111100
    return (scale * (axis_x * east - axis_z * north), scale * (axis_z * east + axis_x * north))


def osm_geometry(files):
    nodes, ways, relations = {}, {}, {}
    for path in files:
        for obj in ET.parse(path).getroot():
            key = obj.get('id')
            if obj.tag == 'node':
                nodes[key] = local(obj.get('lon'), obj.get('lat'))
                continue
            tags = {t.get('k'): t.get('v') for t in obj.findall('tag')}
            if obj.tag == 'way':
                ways[key] = ([n.get('ref') for n in obj.findall('nd')], tags)
            elif obj.tag == 'relation' and tags.get('type') == 'multipolygon':
                relations[key] = ([(m.get('ref'), m.get('role')) for m in obj.findall('member')
                                   if m.get('type') == 'way'], tags)
    lines = {k: LineString([nodes[n] for n in refs]) for k, (refs, _) in ways.items()
             if len(refs) > 1 and all(n in nodes for n in refs)}
    return ways, lines, relations


def osm_routes(files):
    """Read nodes, route relations by ID and the stop areas that name stations."""
    nodes, routes, areas = {}, {}, {}
    for path in files:
        for obj in ET.parse(path).getroot():
            key = obj.get('id')
            tags = {t.get('k'): t.get('v') for t in obj.findall('tag')}
            if obj.tag == 'node':
                nodes[key] = local(obj.get('lon'), obj.get('lat')), tags
            elif obj.tag == 'relation':
                members = [(m.get('type'), m.get('ref'), m.get('role')) for m in obj.findall('member')]
                if tags.get('type') == 'route':
                    routes[key] = members
                elif tags.get('public_transport') == 'stop_area':
                    areas[key] = tags.get('name'), members
    return nodes, routes, list(areas.values())
