"""Reconcile surveyed roofs with the authored buildings and street widths."""
import json
import xml.etree.ElementTree as ET
from shapely import LineString, Polygon, box, get_parts, union_all
from shapely.geometry.polygon import orient
from district import avenue, emit, local, multipolygon, split_holes
from map_inputs import project


def configuration(target):
    return json.loads((target/'frontage.json').read_text())


def city_roofs(config, source, area):
    """Yield the City roof sections centred in the area."""
    for path in [source/name for name in config['roofs']]:
        data = json.loads(path.read_text())
        if data.get('exceededTransferLimit'):
            raise ValueError(f'Incomplete City roof inventory in {path}')
        for feature in data['features']:
            t = feature['attributes']
            roof = Polygon([local(*p) for p in feature['geometry']['rings'][0]]).buffer(0)
            if area.contains(roof.centroid):
                yield t['BLD_ID'],roof,round((t['Bld_Height_Ft'] or 0)*.3048,1),t['Name']


def osm_buildings(survey, area):
    """Yield the OSM building ways (N) and relations (NR) centred in the area."""
    ways,lines,relations = survey
    outlines = [('N'+key,ways[key][1],Polygon(line)) for key,line in lines.items() if line.is_ring]
    outlines += [('NR'+key,tags,multipolygon(lines,parts)) for key,(parts,tags) in relations.items()
                 if tags.get('building') and all(k in lines for k,_ in parts)]
    for key,tags,shape in outlines:
        if not tags.get('building') or tags.get('layer')=='-1' or not area.contains(shape.centroid):
            continue
        height = tags.get('height','').removesuffix(' m')
        levels = tags.get('building:levels','')
        h = float(height) if height.replace('.','',1).isdigit() else int(levels)*3.55 if levels.isdigit() else 0
        yield key,shape.buffer(0),round(h,1),tags.get('name')


def surveyed_extent(config, source):
    """Return the ground the snapshots cover. Inside it, no roof means open ground."""
    boxes = config['roofBounds'] + [
        [float(bounds.get(k)) for k in ('minlon','minlat','maxlon','maxlat')]
        for path in config['buildings'] for bounds in ET.parse(source/path).getroot().iter('bounds')]
    return union_all([project(box(*b)) for b in boxes])


def unbuilt(roof, height, mapped, attributes):
    """Return the part of an OSM building the City roofs miss, and its height.

    Some halls have a City outline for one wing only. Offsets between the two
    surveys leave slivers around a roof both of them have.
    """
    pairs = [(p,top) for p,(_,top) in zip(mapped,attributes) if p.intersects(roof)]
    rest = roof.difference(union_all([p for p,_ in pairs]).buffer(.5))
    rest = rest.buffer(-2).buffer(2,join_style='mitre').intersection(rest)
    if rest.area < max(55,.3*roof.area):
        return None, 0
    return rest, height or measured(roof,pairs)


def measured(roof, sections):
    """Return the height of the section sharing most of a roof, or 0 below 15% of it."""
    shared,top = max(((p.intersection(roof).area,top) for p,top in sections), default=(0,0))
    return top if shared>.15*roof.area else 0


def pavement(streets, area, rules):
    # Preserve travel space even where a roof overhangs a mapped centreline.
    # An underground segment cannot establish the width of a surface street, nor
    # can a centreline that the surveyed avenue replaced.
    cores = []
    for item in json.loads(streets.read_text())['features']:
        t = item['properties']
        if not item['geometry'] or t['f_zlev'] or t['t_zlev'] or t['segment_id'] in avenue['replace']:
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


def fit_frontage(source, target, survey, area, reserve, terrain, existing, roads, footprints, records, rules, separate):
    """Add every surveyed building clear of the authored ones and their reserved
    ground. The separate OSM halls keep their own outlines where the City joins
    them to a neighbour. Return the fitted roads."""
    config = configuration(target)
    if not surveyed_extent(config,source).covers(area):
        raise ValueError('The roof and building snapshots do not cover the whole area')
    ground = existing.union(reserve)
    occupied = union_all([ground,*footprints])
    authored = [(p,h) for p,(_,h) in zip(footprints,records)]
    cores = pavement(source/config['streets'],area.buffer(85),rules)
    keep = cores.buffer(1.85)
    mapped, attributes, evidence = [], [], []
    city = list(city_roofs(config,source,area))
    surveyed = [*city,*osm_buildings(survey,area)]
    sections = [(roof,h) for _,roof,h,_ in city]
    halls = {key: (key,roof,measured(roof,sections) or h,name)
             for key,roof,h,name in surveyed if key in separate}
    # City sections under a separate hall are already accounted for.
    taken = occupied.union(union_all([roof for _,roof,_,_ in halls.values()]))
    for key,roof,h,name in [*halls.values(), *(row for row in surveyed if row[0] not in halls)]:
        # A roof structure stands on the lower authored building around it.
        raised = any(top<h and p.covers(roof) for p,top in authored)
        obstacles = ground if raised else occupied
        blocked = obstacles if raised or key in halls else taken
        if roof.area<55 or blocked.intersection(roof).area>roof.area*.4:
            continue
        if key.startswith('N') and key not in halls:
            roof,h = unbuilt(roof,h,mapped,attributes)
            if roof is None:
                continue
        point = roof.representative_point()
        evidence.append([key,round(point.x,2),round(point.y,2),h,round(roof.area),name])
        free = roof.simplify(.48).difference(keep).difference(obstacles)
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
            for piece in split_holes(lot):
                if piece.area>=45 and not piece.buffer(-1.7).is_empty:
                    mapped.append(orient(piece))
                    attributes.append((key,h if h>=3 else 12))
    (target/'survey.txt').write_text(''.join(json.dumps(row)+'\n' for row in evidence))
    # Expand the sidewalk only where a frontage pinches it. Preserve the
    # individual original street records. The same cuts reach the viewer.
    edge = union_all([*mapped,existing.intersection(area.buffer(60))])
    cuts = roads.intersection(edge.buffer(3.25,quad_segs=3)).difference(cores)
    cuts = [c for c in split_holes(cuts) if c.area>.1]
    for cut in cuts:
        emit(terrain,'cutroad',list(cut.exterior.coords)[:-1])
    footprints.extend(mapped)
    records.extend(attributes)
    return roads.difference(union_all(cuts))
