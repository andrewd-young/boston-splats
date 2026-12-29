"""Cache public Mission Hill building records without owner or occupant fields."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from assessments import fetch

url = 'https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15/query'


def roofs():
    params = dict(geometry='-71.114,42.323,-71.09,42.34',geometryType='esriGeometryEnvelope',
                  inSR=4326,outSR=4326,f='json')
    def query(**fields):
        with urlopen(url+'?'+urlencode({**params,**fields}),timeout=120) as response:
            result = json.load(response)
        if 'error' in result: raise ValueError(result['error'])
        return result

    ids = sorted(query(returnIdsOnly='true')['objectIds'])
    records = {}
    for offset in range(0,len(ids),900):
        batch = ids[offset:offset+900]
        page = query(where=f'OBJECTID BETWEEN {batch[0]} AND {batch[-1]}',
                     outFields='OBJECTID,BLD_ID,Bld_Height_Ft,Name')
        for feature in page['features']:
            records[feature['attributes']['OBJECTID']] = feature
    if not ids or records.keys()!=set(ids):
        raise ValueError(f'Expected {len(ids)} roofs, received {len(records)}')
    return [records[i] for i in ids]


if __name__=='__main__':
    cache = Path('target')
    cache.mkdir(exist_ok=True)
    (cache/'hill-roofs.json').write_text(json.dumps(roofs(),separators=(',',':')))
    if not (cache/'hill-assessments.json').exists() or 'heat_type' not in json.loads((cache/'hill-assessments.json').read_text())[0]['properties']:
        fetch('-71.112,42.325,-71.093,42.337',cache/'hill-assessments.json', ('res_floor','roof_cover','ext_cond','yr_remodel','fireplaces',
              'cd_floor','unit_num','bed_rms','full_bth','hlf_bth','tt_rms',
              'kitchen_style1','kitchen_style2','kitchen_style3','bthrm_style1','bthrm_style2','bthrm_style3','int_cond','heat_type'))
