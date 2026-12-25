"""Read geographic inputs without depending on compiled neighborhood files."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import xml.etree.ElementTree as ET
from shapely import LineString, Polygon, union_all
from shapely.affinity import affine_transform


output = Path('data')
rules = json.loads((output / 'back-bay.json').read_text())
scale = rules['scale']
lon0, lat0 = rules['origin']
axis_x, axis_z = rules['axis']


def local(lon, lat):
    east = (float(lon) - lon0) * 82390
    north = (float(lat) - lat0) * 111100
    return (scale * (axis_x * east - axis_z * north), scale * (axis_z * east + axis_x * north))


def project(geometry):
    """Convert a longitude and latitude shape to local metres."""
    (x, z), (a, b), (c, d) = local(0, 0), local(1, 0), local(0, 1)
    return affine_transform(geometry, [a-x, c-x, b-z, d-z, x, z])


def saved_ground(name='ground'):
    """Read the ground saved by ground.ts and a function that joins one of its layers."""
    saved = json.loads(Path(f'target/{name}.json').read_text())
    return saved, lambda layer: union_all([Polygon(rings[0], rings[1:]).buffer(0) for rings in saved[layer]])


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


def city_layer(service, target, key, fields, bounds, missing=0):
    """Save one ArcGIS layer inside the bounds as GeoJSON. Accept at most the
    given share of listed records that the service fails to return."""
    def query(**params):
        area = dict(geometry=bounds, inSR=4326, geometryType='esriGeometryEnvelope',
                    spatialRel='esriSpatialRelIntersects')
        with urlopen(service+'/query?'+urlencode({**area, **params}), timeout=60) as response:
            page = json.load(response)
        if 'error' in page:
            raise ValueError(page['error'])
        return page
    listed = set(query(where='1=1', returnIdsOnly='true', f='json')['objectIds'])
    rows, last = {}, -1
    # Offset paging repeats some rows and skips others. Continue from the last ID.
    while batch := query(where=f'{key}>{last}', orderByFields=key, resultRecordCount=1000,
                         outFields=','.join([key, *fields]), outSR=4326, f='geojson')['features']:
        rows.update((f['properties'][key], f) for f in batch)
        last = batch[-1]['properties'][key]
    lost = len(listed-set(rows))
    print(len(rows), 'records', lost, 'listed without a record')
    if lost > missing*len(listed):
        raise ValueError('Incomplete download')
    target.write_text(json.dumps(dict(type='FeatureCollection', features=[rows[k] for k in sorted(rows)])))
