"""Fit OSM and MassGIS lane evidence to the same SAM paths as the asphalt."""
from collections import Counter
import json
from pathlib import Path
import sys
from shapely import Point, LineString, STRtree, box, get_parts, union_all
from shapely.ops import substring
from district import avenue, centerline, decks, replaced, separate, local, osm_geometry, output, rules, emit
from campus import coverage
from lansdowne import lansdowne_area
from infill import road_surface


def direction(line, distance):
    a = line.interpolate(max(0, distance-2))
    b = line.interpolate(distance+2)
    size = max(.01, a.distance(b))
    return (b.x-a.x)/size, (b.y-a.y)/size


def inventory(records):
    records = list(records)
    tree = STRtree([r[0] for r in records])

    def match(name, point, dx, dz):
        best = 10
        result = None, {}, False
        for i in tree.query(point, predicate='dwithin', distance=9):
            line, street, key, tags = records[i]
            if not (street+' ').startswith(name.upper()+' '):
                continue
            u, v = direction(line, line.project(point))
            dot = dx*u+dz*v
            score = line.distance(point)+12*(1-abs(dot))
            if abs(dot)>.85 and score<best:
                best, result = score, (key, tags, dot<0)
        return result
    return match


def count(value):
    return int(value) if str(value).isdigit() else 0


def layout(tags, reverse, dot, flow, width):
    one = tags.get('oneway', '')
    if one in ('yes','1','-1'):
        flow = -1 if reverse != (one=='-1') else 1
    elif one == 'no':
        flow = 0
    f = count(tags.get('lanes:forward'))
    b = count(tags.get('lanes:backward'))
    if reverse:
        f,b = b,f
    bus_f = count(tags.get('lanes:bus:forward', tags.get('lanes:bus') if flow else None))
    bus_b = count(tags.get('lanes:bus:backward'))
    if reverse:
        bus_f,bus_b = bus_b,bus_f
    n = count(tags.get('lanes')) or (f+b if f and b else 0)
    source = 'osm' if n else 'dot' if dot else 'fit'
    # Reserve both parking edges before inferring a second one-way lane.
    usable = 2*width - (4.4 if width<=rules['parking']['maxHalfWidth'] else 0)
    n = n or dot.get('NUM_LANES', 0) or (1 if flow and usable<6.2 else 2)
    n = min(max(1 if flow else 2, n), int(2*width/2.65))
    if flow:
        f,b = (n,0) if flow>0 else (0,n)
    else:
        f = min(n-1,max(1, n-b if b else f)) if f or b else (n+1)//2
        b = n-f
    def bike(side):
        value = tags.get('cycleway:'+side,tags.get('cycleway:both',tags.get('cycleway')))
        if value not in ('track','lane','opposite_lane','opposite_track'):
            return 0
        direction = tags.get('cycleway:'+side+':oneway')
        if direction=='no':
            return 2
        if direction in ('yes','-1'):
            return -1 if reverse != (direction=='-1') else 1
        if flow:
            return -flow if value.startswith('opposite') else flow
        return -1 if (side=='left') != reverse else 1
    left,right = bike('left'),bike('right')
    if reverse:
        left,right = right,left
    # Leave space for travel before keeping any inferred curb parking.
    spare = 2*width - 2.75*n
    bikes = bool(left)+bool(right)
    if spare < 1.45*bikes:
        left = right = bikes = 0
    cycle = min(2.05, spare/max(1,bikes))
    spare -= cycle*bikes
    park = spare>=2.2*(2-bikes) and width<=rules['parking']['maxHalfWidth']
    def edge(flag):
        return round(cycle,2) if flag else -2.2 if park else 0
    return source, f,b,edge(left),edge(right),left,right,bus_f,bus_b


def turns(tags, reverse, forward, lanes):
    if not lanes:
        return '-'
    key = 'forward' if forward!=reverse else 'backward'
    value = tags.get('turn:lanes:'+key, tags.get('turn:lanes','') if key=='forward' else '')
    codes = {'through':'T','left':'L','right':'R','through;right':'B','right;through':'B',
             'through;left':'A','left;through':'A'}
    parts = value.split('|')
    return ''.join(codes.get(p,'-') for p in parts) if len(parts)==lanes else '-'


def approach_codes(codes, approach, exits):
    # Shared movements often describe which turns are possible, not paint.
    # Only mark a lane group with a dedicated turn and matching departures.
    if not ('L' in codes or 'R' in codes):
        return '-'
    dx,dz = approach
    movements = set()
    for u,v in exits:
        along = dx*u+dz*v
        if along > .8:
            movements.add('T')
        elif along > -.65:
            movements.add('R' if dz*u-dx*v>0 else 'L')
    for code in codes:
        needed = {'A':'LT', 'B':'RT', '-':''}.get(code,code)
        if not movements.issuperset(needed):
            return '-'
    return codes


def compile_lanes(source, extra):
    ways, lines, _ = osm_geometry([source/f for f in ['bbw.osm','bbe.osm','nu-boston.osm','park-source.osm']]
                                  + [extra/'west.osm', extra/'east.osm'])
    osm = inventory((lines[k],t['name'].upper(),k,t) for k,(_,t) in ways.items()
                    if k in lines and 'name' in t and t.get('highway') in
                    ('residential','tertiary','secondary','primary','unclassified','trunk','living_street'))
    data = json.loads((extra/'mass-lanes.json').read_text())
    if data.get('properties',{}).get('exceededTransferLimit'):
        raise ValueError('Incomplete MassGIS extract')
    dot = inventory((LineString([local(*p[:2]) for p in item['geometry']['coordinates']]),
                     t['STREETNAME'].upper(),t['OBJECTID'],t) for item in data['features']
                    if (t:=item['properties']).get('STREETNAME') and item['geometry']['type']=='LineString')
    bounds = box(*rules['streetBounds']).union(box(-118,-1555,782,-850)).union(coverage).union(lansdowne_area)
    roads = road_surface(['district.txt','fenway/streets.txt','lansdowne/streets.txt'])
    paths = []
    # Streets meet at the source nodes, before any curb offset.
    nodes = {}
    for item in json.loads((source/'bb-sam.json').read_text())['features']:
        t=item['properties']
        surveyed = t['segment_id'] in avenue['replace']
        if (t['segment_id'] in replaced and not surveyed) or separate(t):
            continue
        if not item['geometry'] or not t['st_name'] or t['cfcc'] not in rules['surfaceClasses'] or t['f_zlev'] or t['t_zlev']:
            continue
        line = centerline(item)
        if bounds.intersects(line):
            ends = [local(*item['geometry']['coordinates'][i][:2]) for i in (0,-1)]
            nodes[t['segment_id']] = ends
            # The avenue still shapes the approaches to its side streets.
            paths.append((line,t,4.6 if surveyed else rules['streetHalfWidths'].get(t['st_name'],5.6)))
    departures = {}
    for line,t,_ in paths:
        for sign,blocked in [(1,'TF'),(-1,'FT')]:
            if t['oneway']==blocked:
                continue
            node = nodes[t['segment_id']][0 if sign==1 else -1]
            dx,dz = direction(line,0 if sign==1 else line.length)
            departures.setdefault(node,[]).append((sign*dx,sign*dz))
    network = STRtree([p[0] for p in paths])
    # Use the actual compiled crosswalk footprints, including authored overrides.
    crossings=[]
    for path in ['back-bay','fenway','lansdowne']:
        for row in (output/path/'crosswalks.txt').read_text().splitlines():
            _,x,z,u,v=row.split()
            crossings.append(LineString([(float(x),float(z)),(float(u),float(v))]))
    crossings.extend(LineString(pair) for pair in json.loads((output/'fenway/approaches.json').read_text()))
    # Grid crossings have priority over nearby surveyed stripes in the viewer.
    axes = [r.split() for r in (output/'back-bay/fixtures.txt').read_text().splitlines()]
    for _,x,w,_ in (r for r in axes if r and r[0]=='avenue'):
        for _,z,h,_ in (r for r in axes if r and r[0]=='cross'):
            for s in (-1,1):
                a,b=float(x)+s*(float(w)+2.5),float(z)+s*(float(h)+2.5)
                crossings.extend([LineString([(a,float(z)-float(h)),(a,float(z)+float(h))]),
                                  LineString([(float(x)-float(w),b),(float(x)+float(w),b)])])
    protected = union_all([c.buffer(2,cap_style='square') for c in crossings])
    stats=Counter()
    with (output/'lanes.txt').open('w') as out:
        for line,t,width in paths:
            name=t['st_name']
            if name=='Huntington' and line.centroid.x>400:
                continue # authored divided corridors
            conflicts=[other.buffer(w+.7) for i in network.query(line,predicate='dwithin',distance=11)
                       for other,attrs,w in [paths[i]] if attrs['st_name']!=name]
            available=line.intersection(bounds).intersection(roads).difference(union_all(conflicts)).difference(protected)
            for part in get_parts(available):
                if part.geom_type!='LineString' or part.length<9:
                    continue
                def sample(distance):
                    return name,part.interpolate(distance),*direction(part,distance)
                mid=sample(part.length/2)
                oid,tags,rev=osm(*mid)
                did,record,_=dot(*mid)
                flow={'FT':1,'TF':-1}.get(t['oneway'],0)
                origin,f,b,left,right,ld,rd,bus_f,bus_b=layout(tags,rev,record,flow,width)
                # No inferred yellow centre lines on quiet residential blocks.
                if f==b==1 and not max(left,right)>0 and t['cfcc']!='A31' and width<6:
                    continue
                if f+b==1 and max(left,right)<=0:
                    continue
                def arrows(forward,n):
                    node = nodes[t['segment_id']][-1 if forward else 0]
                    tip = line.coords[-1 if forward else 0]
                    point = part.coords[-1 if forward else 0]
                    if not n or Point(point).distance(Point(tip))>22:
                        return '-'
                    key,end,back=osm(*sample(part.length-3 if forward else 3))
                    if not key:
                        return '-'
                    codes = turns(end,back,forward,n)
                    dx,dz = direction(line,line.length if forward else 0)
                    return approach_codes(codes,(dx,dz) if forward else (-dx,-dz),departures.get(node,[]))
                emit(out,'lane',part.simplify(.12).coords,t['segment_id'],origin,oid or 0,did or 0,
                     width,f,b,left,right,ld,rd,bus_f,bus_b,arrows(True,f),arrows(False,b))
                stats[origin]+=1
        # Shared deck axes keep the buffered cycle lane and lane lines
        # continuous through the joints between elevated SAM segments.
        for deck in decks:
            axis = LineString(deck['axis'])
            for a,b in deck['intervals']:
                emit(out,'lane',substring(axis,a,b).coords,deck['segments'][0],'fit',0,0,
                     deck['halfWidth'],*deck['lanes'],0,0,'-','-')
                stats['fit'] += 1
    print(stats)


if __name__=='__main__':
    compile_lanes(Path(sys.argv[1]),Path(sys.argv[2]))
