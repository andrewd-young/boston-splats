"""Reconcile surveyed roofs and street widths before filling gaps."""
import json
from shapely import LineString, Polygon, box, get_parts, union_all
from shapely.geometry.polygon import orient
from district import local, emit


def inventory(roof_files, survey, area):
    for path in roof_files:
        data = json.loads(path.read_text())
        if data.get('exceededTransferLimit'):
            raise ValueError(f'Incomplete City roof inventory in {path}')
        for feature in data['features']:
            t = feature['attributes']
            roof = Polygon([local(*p) for p in feature['geometry']['rings'][0]]).buffer(0)
            if area.contains(roof.centroid):
                yield t['BLD_ID'],roof,round((t['Bld_Height_Ft'] or 0)*.3048,1),t['Name']
    ways,lines,_ = survey
    for key,line in lines.items():
        tags = ways[key][1]
        if not tags.get('building') or not line.is_ring or not area.contains(line.centroid):
            continue
        height = tags.get('height','').removesuffix(' m')
        levels = tags.get('building:levels','')
        h = float(height) if height.replace('.','',1).isdigit() else int(levels)*3.55 if levels.isdigit() else 0
        yield 'N'+key,Polygon(line).buffer(0),round(h,1),tags.get('name')


def pavement(streets, area, rules):
    # Preserve travel space even where a roof overhangs a mapped centreline.
    # An underground segment cannot establish the width of a surface street.
    cores = []
    for item in json.loads(streets.read_text())['features']:
        t = item['properties']
        if not item['geometry'] or t['f_zlev'] or t['t_zlev']:
            continue
        line = LineString([local(*p[:2]) for p in item['geometry']['coordinates']])
        if not area.intersects(line):
            continue
        width = rules['streetHalfWidths'].get(t['st_name'],5.6)
        radius = min(5.8,width*.65)
        if t['cfcc'] in rules['parking']['serviceClasses']:
            radius = 1.9
        elif t['cfcc']=='A60':
            radius = 4.2
        cores.append(line.buffer(radius,quad_segs=3))
    return union_all(cores)


def fit_frontage(source, target, survey, boundary, terrain, existing, roads, footprints, records, rules):
    config = json.loads((target/'frontage.json').read_text())
    area = boundary.intersection(box(*config['bounds']))
    roof_files = [source/path for path in config['roofs']]
    inferred = config['inferredPrefix']
    protected = [p for p,(key,_) in zip(footprints,records) if not key.startswith(inferred)]
    occupied = union_all([existing,*protected])
    cores = pavement(source/config['streets'],area.buffer(85),rules)
    keep = cores.buffer(1.85)
    mapped, attributes, evidence = [], [], []
    for key,roof,h,name in inventory(roof_files,survey,area):
        if roof.area<55 or occupied.intersection(roof).area>roof.area*.4:
            continue
        # Do not build a second copy of a City roof from its OSM way.
        if key.startswith('N') and any(roof.intersection(p).area>roof.area*.15 for p in mapped):
            continue
        point = roof.representative_point()
        evidence.append([key,round(point.x,2),round(point.y,2),h,round(roof.area),name])
        free = roof.simplify(.48).difference(keep).difference(occupied)
        for part in get_parts(free):
            if part.area<45 or part.buffer(-1.7).is_empty:
                continue
            lot = Polygon(part.exterior)
            for p,(_,top) in zip(mapped,attributes):
                # A taller penthouse enclosed by a lower roof has exposed
                # walls only above the slab. write_buildings clips their base.
                if top < h and p.contains(lot):
                    continue
                if lot.intersects(p):
                    lot = lot.difference(p)
            for piece in get_parts(lot):
                if piece.area>=45 and not piece.buffer(-1.7).is_empty and not piece.interiors:
                    mapped.append(orient(piece))
                    attributes.append((key,h if h>=3 else 12))
    (target/'survey.txt').write_text(''.join(json.dumps(row)+'\n' for row in evidence))
    # Expand the sidewalk only where a frontage pinches it. Preserve the
    # individual original street records. The same cuts reach the viewer.
    edge = union_all([*mapped,existing.intersection(area.buffer(60))])
    cuts = roads.intersection(edge.buffer(3.25,quad_segs=3)).difference(cores)
    cuts = [c for c in get_parts(cuts) if c.area>.1 and not c.interiors]
    for cut in cuts:
        emit(terrain,'cutroad',list(cut.exterior.coords)[:-1])
    reserve = union_all(mapped).buffer(.25)
    for i in reversed(range(len(records))):
        if records[i][0].startswith(inferred) and reserve.intersects(footprints[i]):
            records.pop(i)
            footprints.pop(i)
    footprints.extend(mapped)
    records.extend(attributes)
    return roads.difference(union_all(cuts))
