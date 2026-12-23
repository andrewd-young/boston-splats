"""Fetch only public building fields. Keep the parcel geometry out of the browser."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

service = ('https://gisportal.boston.gov/arcgis/rest/services/Assessing/'
           'ASG_PROPERTY_ASSESSMENT_PARCEL_JOIN_FY25/FeatureServer/0/query')
snapshot = Path('target/assessments.json')


def query(**params):
    with urlopen(service + '?' + urlencode(params), timeout=90) as response:
        page = json.load(response)
    if 'error' in page:
        raise ValueError(page['error'])
    return page


def fetch(bounds='-71.106,42.334,-71.070,42.356', snapshot=snapshot, extra_fields=()):
    area = dict(geometry=bounds, inSR=4326,
                geometryType='esriGeometryEnvelope', spatialRel='esriSpatialRelIntersects')
    fields = dict(outFields='objectid,lu,bldg_type,yr_built,roof_structure,ext_fnished' + ''.join(',' + name for name in extra_fields),
                  outSR=4326, geometryPrecision=7, f='geojson')
    expected = set(query(**area, returnIdsOnly='true', f='json')['objectIds'])
    rows = {}
    last = -1
    while True:
        batch = query(**area, **fields, orderByFields='objectid', where=f'objectid>{last}',
                      resultRecordCount=1500)['features']
        if not batch:
            break
        for feature in batch:
            current = feature['properties']['objectid']
            if current <= last:
                raise ValueError('Unordered assessment page')
            last = current
            rows[current] = feature

    # The spatial index can return extra boundary IDs in the count query.
    # Resolve them explicitly, then let the precise footprint join decide.
    missing = sorted(expected - rows.keys())
    for i in range(0, len(missing), 120):
        ids = ','.join(map(str, missing[i:i + 120]))
        for feature in query(**fields, objectIds=ids)['features']:
            rows[feature['properties']['objectid']] = feature
    if not expected or expected != rows.keys():
        raise ValueError('Incomplete assessment snapshot')
    snapshot.parent.mkdir(exist_ok=True)
    snapshot.write_text(json.dumps([rows[i] for i in sorted(rows)], separators=(',', ':')))


if __name__ == '__main__':
    fetch()
