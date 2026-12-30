"""Compile the Huntington approach and the residential side of Parker Hill."""
from collections import Counter
from random import Random
from shapely import box, prepare, distance, points
from hill_sites import approach, parking, site, street_tree, backyards, worn_yard
import csv
import json
from math import atan2, ceil, pi
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import numpy as np
from shapely import set_precision, Polygon, LineString, Point, STRtree, get_parts, union_all
from identity import parcels, match, evidence
from details import business_points
from shapely.ops import nearest_points, substring
from shapely.geometry.polygon import orient
from shapely.affinity import affine_transform
from district import avenue, local, emit, polygon_rows as polygons, streetscape, write_buildings, osm_geometry, path_surface
import paved
from crowns import Crowns, hill, is_tree, tree_row
from infill import outlines
from elevation import terrain

out = Path('data/mission-hill')
area = Polygon(json.loads((out/'boundary.json').read_text()))
# The earlier campus owns the pavement and planting at the join.
infill = hill
source = Path(sys.argv[1])
cache = Path('target')
tracks = LineString([s['start'] for s in avenue['sections']]+[avenue['sections'][-1]['end']])


def grade(courts):
    sample = terrain()
    x,z = np.meshgrid(np.arange(544, 1857, 8), np.arange(-3456, -1727, 8))
    h = np.nanmedian([sample(x+i,z+j) for i in range(-6,7,3) for j in range(-6,7,3)],axis=0)
    # Suppress basement and canopy returns while retaining block-scale slopes.
    for _ in range(3):
        p = np.pad(h,1,mode='edge')
        h = (4*h+p[2:,1:-1]+p[:-2,1:-1]+p[1:-1,:-2]+p[1:-1,2:])/8
    for court in courts:
        # The sports terrace is level. Feather its edge into the DEM outside the fence.
        gap=distance(points(x,z),court)
        h += (np.median(h[gap==0])-h)*np.clip((19-gap)/7,0,1)
    assert np.isfinite(h).all()
    cm = np.rint((h-.54)*100).astype(int)
    (out/'grade.json').write_text(json.dumps(dict(left=544,bottom=-3456,width=x.shape[1],step=8,
        heights=cm.ravel().tolist()),separators=(',',':'))+'\n')


def assessment(index,groups):
    def lookup(key,roof,identities):
        quality, scores = match(roof, index)
        if quality != 'matched': return {}
        rows = groups[scores[0][1]]
        print(key,*evidence(rows),file=identities)
        def field(k):
            values = {str(row[k]).split(' ')[0] for row in rows if row.get(k)}
            return values.pop() if len(values)==1 else ''
        return {k: field(k) for k in ('bldg_type','ext_fnished','roof_structure','lu',
                                      'res_floor','roof_cover','ext_cond','yr_remodel','fireplaces')}
    return lookup


def network(file,lanes,crossings):
    routes, streets, paths = [], [], []
    # Close the seam between the reservation and split carriageways.
    throat=LineString([tracks.coords[-1],(825,-2795)]).buffer(4,cap_style='square')
    streets.append(throat)
    emit(file,'road',list(throat.exterior.coords)[:-1])
    for f in json.loads((source/'bb-sam.json').read_text())['features']:
        t = f['properties']
        if not f['geometry'] or t['f_zlev'] or t['t_zlev']: continue
        line = LineString([local(*p[:2]) for p in f['geometry']['coordinates']])
        if not area.intersects(line): continue
        name = t['st_name']
        # SAM carries Wait Street uphill over the public staircase.
        if t['segment_id'] in avenue['replace'] or t['segment_id']==27178: continue
        width = {'Tremont':7,'Parker':5.8,'Huntington':7.6,'Saint Alphonsus':5.2}.get(name,4.25)
        if t['cfcc']=='A35': width=6.1
        if t['cfcc'] in ('A73','A74','A60'): width=2.7
        for part in get_parts(line.intersection(area)):
            if part.length<1: continue
            if part.length>30 and width>=5.2 and t['cfcc']!='A35' and name!='Huntington':
                lane = substring(part,10,part.length-10)
                # Tremont east of the church. Bikes ride between through traffic
                # and parked cars. The church side opens up by the bus stop.
                segment = t['segment_id']
                edges = (-2.1,-2.1,0,0)
                if segment in (7688,7689,15643,11315,11714):
                    edges = (-3.8,2.1 if segment==11315 else -3.8,-1,1)
                emit(lanes,'lane',lane.coords,segment,'fit',0,0,width,1,1,*edges,0,0,'-','-')
                for d in (10,part.length-10):
                    a,b,p = [part.interpolate(d+i) for i in (-1,1,0)]
                    u,v = width*(b.y-a.y)/a.distance(b),width*(a.x-b.x)/a.distance(b)
                    emit(crossings,'crosswalk',[(p.x+u,p.y+v),(p.x-u,p.y-v)])
            # Judge narrows to a foot connection beyond the parking apron.
            if t['segment_id']==4394:
                paths.append(substring(part,27,part.length).buffer(1.65))
                part=substring(part,0,27)
                width=3.25
            # Stop the asphalt short of the bottom landing.
            if t['segment_id']==17371:
                part=substring(part,0,part.length-1.6)
                road=part.buffer(width,cap_style='flat')
            else:
                road = part.buffer(width,quad_segs=4)
            routes.append((t['segment_id'],len(streets),part,width,False,0))
            streets.append(road)
            emit(file,'road',list(road.exterior.coords)[:-1])
    return routes,streets,union_all(paths)


def curbside(file,roads):
    """Place mapped bike docks and bus stops at the nearest curb, facing it."""
    reach=area.union(tracks.buffer(45))
    seen,pads=set(),[]
    for path in (source/'nu-boston.osm',cache/'hill-north.osm',cache/'hill.osm'):
        for node in ET.parse(path).getroot().iter('node'):
            tags={t.get('k'):t.get('v') for t in node.findall('tag')}
            kind=('cycle' if tags.get('amenity')=='bicycle_rental' else
                  'bus' if tags.get('highway')=='bus_stop' else None)
            if not kind or node.get('id') in seen: continue
            seen.add(node.get('id'))
            p=Point(local(node.get('lon'),node.get('lat')))
            if not reach.contains(p): continue
            if kind=='bus' and tags.get('shelter')=='yes': kind='shelter'
            q=roads.boundary.interpolate(roads.boundary.project(p))
            gap=p.distance(q)
            if not .01<gap<14: continue
            # Local +Z faces the street from either side of the curb line.
            side=-1 if roads.contains(p) else 1
            u,v=side*(q.x-p.x)/gap,side*(q.y-p.y)/gap
            # Docks stand behind the street trees.
            back={'cycle':2.6,'shelter':1.7,'bus':.75}[kind]
            # Variant 1 leaves the route panel blank. The lettered one is Route 1.
            emit(file,'amenity',[],kind,round(q.x-u*back,2),round(q.y-v*back,2),
                 round(atan2(u,-v),4),0 if kind=='cycle' else 1)
            # Pave behind the dock or shelter so people can pass it.
            half={'cycle':5.2,'shelter':4.5,'bus':0}[kind]
            if half:
                pads.append(Polygon([(q.x-u*d-v*w,q.y-v*d+u*w) for w,d in
                                     [(-half,0),(half,0),(half,5),(-half,5)]]))
    return union_all(pads)


# As deep as shallowReturn in src/buildings/decker.ts.
shallow_return=1.75
def side_walls(roof,a,b,width,depth):
    # Slice the original roof across the house. Retain substantial returns
    # inside the walking envelope, even where the street clip cut the roof.
    x,z=a
    u,v=(b[0]-x)/width,(b[1]-z)/width
    plan=affine_transform(roof,[u,v,-v,u,-x*u-z*v,x*v-z*u])
    edges=[[],[]]
    for y in np.linspace(2.4,depth-.45,round(depth/.35)):
        section=plan.intersection(LineString([(-3,y),(width+3,y)]))
        if section.is_empty: continue
        lo,_,hi,_=section.bounds
        for edge,inset in zip(edges,[lo,width-hi]):
            edge.append((y,max(0,inset)))
    profiles={}
    for name,edge in zip(['leftWall','rightWall'],edges):
        # The front wall spans the whole house. A return that starts there stays shallow.
        for i,(y,inset) in enumerate(edge):
            if inset<=shallow_return: break
            edge[i]=(y,shallow_return)
        if len(edge)<4 or max(d for _,d in edge)<.45: continue
        chain=LineString([(1.6,0),*edge,(depth,0)]).simplify(.23)
        # Keep the explicit front and rear corners in the house generator.
        corners=[list(p) for p in chain.coords[1:-1]]
        # Sections 35 cm apart slant a deep return. Make it square again.
        for p,q in zip(corners,corners[1:]):
            if q[0]-p[0]<.5 and abs(q[1]-p[1])>shallow_return: p[0]=q[0]=(p[0]+q[0])/2
        profiles[name]=[round(n,2) for pair in corners for n in pair]
    return profiles


def buildings(roads,identities,existing,lookup,fronts,skyline):
    low_wings = json.loads((out/"storefronts.json").read_text())["lowWings"]
    # A stepped tower may have no single large roof. Keep the named returns
    # together even where the rear section straddles the district boundary.
    park = json.loads((out/'landmarks.json').read_text())['missionPark']
    wings = {tower['building']: tower['sections'] for tower in park['towers'].values()}
    roofs = {}
    for f in json.loads((cache/'hill-roofs.json').read_text()):
        t = f['attributes']
        poly = Polygon([local(*p) for p in f['geometry']['rings'][0]]).buffer(0)
        if poly.area<24: continue
        if not infill.contains(poly.centroid) and t["OBJECTID"] not in wings.get(t["BLD_ID"], ()):
            # Distant wings behind Mission Park and Brigham Circle stay out
            # of parcel matching, planting and the walkable boundary.
            if (t['BLD_ID'] in ('B014893','B014894','B014885') and poly.area>700 or
                    t['BLD_ID'] in park['skyline'] and poly.area>=95):
                skyline.append((orient(poly.simplify(1)),(f"{t['BLD_ID']}-{t['OBJECTID']}",
                                                        round(t['Bld_Height_Ft']*.3048,1))))
            continue
        if poly.intersection(existing).area > .2*poly.area: continue
        key = t['BLD_ID']
        if not key: continue
        roofs.setdefault(key,[]).append((poly,round((t['Bld_Height_Ft'] or 0)*.3048,1),t['OBJECTID']))
    # Keep distinct wings of large institutional and commercial buildings.
    # The primary section retains the building ID for the assessment join.
    parts=[]
    for key,sections in sorted(roofs.items()):
        # Catalogued towers keep the same assessment ID on their primary roof.
        primary = wings[key][0] if key in wings else None
        sections.sort(key=lambda r:(r[2]!=primary,-r[0].area))
        main,h,_=sections[0]
        parts.append((key,main,h))
        for poly,level,oid in sections[1:]:
            if main.area<400 and oid not in wings.get(key, ()): continue
            if poly.area>=95 and poly.intersection(main).area<.1*poly.area:
                parts.append((f'{key}-{oid}',poly,level))
    tenants = STRtree([Point(x,z) for x,z,_ in business_points([cache/'hill-north.osm',cache/'hill.osm']).values()])
    clearance = union_all([roads.buffer(1.55),tracks.buffer(16.85),existing.buffer(.08)])
    for key,roof,h in parts:
        shape = max(get_parts(roof.simplify(.52).difference(clearance)),key=lambda p:p.area,default=None)
        if not shape or shape.area<24: continue
        # Split a lower street wing between two existing footprint corners.
        # Retain the City height over the rear and keep the street ID in front.
        if key in low_wings:
            wing = low_wings[key]
            ring = list(orient(shape.simplify(.38)).exterior.coords)[:-1]
            a,b = [next(i for i,(x,z) in enumerate(ring)
                        if [round(x,2),round(z,2)] == wing[k]) for k in ('start','end')]
            ring = ring[a:]+ring[:a]
            b = (b-a)%len(ring)
            rear,front = Polygon(ring[:b+1]),Polygon(ring[b:]+ring[:1])
            assert rear.is_valid and front.is_valid and abs(rear.area+front.area-Polygon(ring).area)<.01
            yield key,front,wing['height'],None
            yield key+'-rear',rear,h,None
            continue
        info = lookup(key,roof,identities)
        kind,finish,pitch,use = (info.get(k,'') for k in ('bldg_type','ext_fnished','roof_structure','lu'))
        shape = orient(shape.simplify(.38))
        h = h or (10 if shape.area<300 else 16)
        rect = orient(shape.minimum_rotated_rectangle)
        pts = list(rect.exterior.coords)[:-1]
        def score(i):
            edge = LineString([pts[i],pts[(i+1)%4]])
            return edge.centroid.distance(roads)+.65*edge.length
        i = min(range(4),key=score)
        a,b,c,d = pts[i:]+pts[:i]
        width,depth = Point(a).distance(Point(b)),Point(b).distance(Point(c))
        # A split roof or corner lot can hide the long street elevation.
        # Use the fitted frontage and depth for walls, paths and obstacles.
        envelope=fronts.get(key,{}).get('envelope')
        if envelope:
            x,z,X,Z,depth=envelope
            a,b=(x,z),(X,Z)
            width=Point(a).distance(Point(b))
            u,v=(z-Z)*depth/width,(X-x)*depth/width
            rect=Polygon([a,b,(X+u,Z+v),(x+u,z+v)])
            if rect.intersects(roads): raise ValueError(key)
            yield key,rect,h,dict(floors=3,roof=pitch or 'F',finish=finish)
            continue
        wood = finish in ('M','F','W','09','C','A','10','P') or (not finish and kind in ('DK','TF','CV'))
        # A mapped ground-floor tenant needs a storefront instead of a porch.
        if (wood and not len(tenants.query(shape,predicate='contains')) and key[1:].isdigit() and 5.2<width<16 and 8<depth<33 and 5<h<17 and shape.area>.64*rect.area
                and rect.distance(roads)>1.35 and rect.distance(tracks)>16.65):
            floors = 3 if kind=='DK' or use=='R3' else min(3,max(2,round((h-1)/3.1)))
            # Condo unit floors do not describe the building. A half floor
            # occupies the pitched roof above the full wall storeys.
            reported=float(info.get('res_floor') or 0)
            if use in ('R1','R2','R3') and 2<=reported<=3.5 and h>=int(reported)*2.5:
                floors=int(reported)
            house=dict(floors=floors,roof=pitch or 'F',finish=finish,**side_walls(roof,a,b,width,depth))
            if info.get('roof_cover'): house['cover']=info['roof_cover']
            if int(info.get('fireplaces') or 0)>0: house['chimney']=True
            if info.get('ext_cond')=='F': house['weathered']=True
            if int(info.get('yr_remodel') or 0)>=2010: house['updated']=True
            yield key,Polygon([a,b,c,d]),h,house
        else:
            yield key,shape,h,None


def mission_playground(file,lines,courts):
    # The mapped play area includes the whole terrace. Fit the renovated court
    # across its downhill edge, with the ball screen on the first sideline.
    def at(u,d):
        return (1018+(u+d)*2**-.5,-2357+(u-d)*2**-.5)
    terrace=Polygon(lines['418998937'])
    court=[at(8,72),at(42,72),at(42,91),at(8,91)]
    emit(file,'turf',court[:3]+court,'418998937','basketball','sideline','ripple')
    diamond=Polygon(lines['418998938'])
    emit(file,'turf',[at(4,5),at(40,5),at(40,41)]+list(diamond.exterior.coords)[:-1],
         '418998938','baseball','open')
    outfield=Polygon([at(10,12),at(55,12),at(55,39),at(10,39)])
    courts.extend([diamond.union(outfield),terrace.union(Polygon(court))])
    # Smith path along the outfield and a fork around the Tremont lawn.
    def path(radius,*coords):
        return LineString([at(*p) for p in coords]).buffer(radius,quad_segs=3)
    apron=union_all([terrace,Polygon(court).buffer(1.6,quad_segs=3),
        path(1.55,(72,0),(71,34),(66,57),(59,70),(48,81)),
        path(1.65,(49,99),(55,116),(56,119)),
        path(1.8,(14,115),(17,125),(25,136),(25,148)),
        path(1.8,(44,115),(40,126),(25,136)),
        path(3.9,(20,142),(31,142))])
    polygons(file,'walkway',apron.simplify(.12))


def parkland(file,yards,roads,buildings,entries,houses,parcels,deep,ledges,crowns,paving):
    ways,lines,_ = osm_geometry([cache/'hill.osm',cache/'hill-north.osm'])
    parks,woods,play,paths = [],[],[],[]
    axes=[]
    public_steps={}
    # The upper loop and east entrance have a broad, step-free asphalt walk.
    summit={'354670424','354670425','354670426','1115313736','1115313737','1115313738'}
    gate=LineString([(1164.06,-2687.6),(1157.78,-2693.32)]).buffer(2.72,cap_style='flat')
    services,lots,hospitals,fields,bus,sidewalks = [],[],[],[],[],[]
    # Include the museum lots on the older side of Huntington.
    limits=infill.union(box(488,-2050,685,-1805))
    for key,line in lines.items():
        tags = ways[key][1]
        if not limits.intersects(line) or tags.get('tunnel') or tags.get('bridge'): continue
        highway=tags.get('highway')
        # Judge Street and the wider Brigham plaza stair have fitted geometry.
        if key in ('8641589','972938481'): continue
        if highway=='service':
            services.append((key,line,tags.get('service')))
        elif highway=='footway' and tags.get('footway')=='sidewalk' and line.distance(roads)>5:
            sidewalks.append(line)
        elif highway in ('path','footway','steps','cycleway') and tags.get('footway') not in ('sidewalk','crossing'):
            widths={'path':.78,'footway':1.1,'cycleway':1.65,'steps':1.42 if key=='469231857' else 1.2}
            if key=='835332907': widths['steps']=1.96
            if key in summit: widths['path']=1.32
            path=path_surface(line,tags,widths)
            paths.append(path)
            if (highway!='cycleway' and tags.get('area')!='yes' and tags.get('ramp')!='yes'
                    and tags.get('wheelchair')!='yes' and tags.get('bicycle')!='designated'
                    and tags.get('access') not in ('private','no')):
                radius=min(widths[highway],path.area/(2*line.length))
                axes.append((key,line,highway=='steps',radius))
                if highway=='steps' and line.length>=4 and not line.intersects(buildings):
                    public_steps[key]=path
        elif line.is_ring:
            poly=Polygon(line).buffer(0)
            if tags.get('leisure')=='park': parks.append(poly)
            if tags.get('natural')=='wood': woods.append(poly)
            if tags.get('amenity')=='hospital': hospitals.append(poly)
            if tags.get('amenity')=='parking' and tags.get('parking','surface')=='surface' and not tags.get('building'):
                lots.append(poly)
                if tags.get("bus")=="yes" or "Bus Parking" in tags.get("name",""): bus.append(poly)
            if tags.get('leisure') in ('playground','pitch','sports_centre'):
                play.append(poly)
                if tags.get('leisure')=='pitch' and infill.contains(poly):
                    fields.append((key,tags.get('sport'),poly))
    public=union_all(parks)
    forest=union_all(woods)
    hospital=union_all(hospitals)
    # A sidewalk along a lot has no street to supply its paving.
    lot_area=union_all(lots)
    paths+=[line.buffer(1.1,quad_segs=3) for line in sidewalks if line.distance(lot_area)<3]
    access=union_all([*paths,gate]).intersection(infill)
    hard=parking(file,services,lots,hospital,limits,union_all(bus),
                 union_all([roads,buildings.buffer(.25),forest,public,entries]),access)
    hard=set_precision(hard.simplify(.15),.01)
    polygons(file,'lotPaving',hard)
    yards=set_precision(yards.difference(hard.buffer(.08)).simplify(.16),.01)
    walks=access.intersection(public.union(forest).buffer(.8)).intersection(yards.buffer(.65))
    walks=set_precision(walks.simplify(.16),.01)
    yards=yards.difference(access.difference(public).simplify(.16))
    # Parks and mapped lots keep their own fitted surfaces.
    yards,asphalt,concrete=paved.fit_yards(paving,yards,union_all([public,forest,hard,access,entries,ledges]),roads)
    # Overlap the lawn slightly so no seam opens beside it. Ground left over
    # between lawns, lots and streets is already drawn as concrete.
    polygons(file,'lotPaving',set_precision(paved.resize(asphalt,.12).simplify(.06),.05))
    ground,wide=paved.reached(asphalt,hard,roads)
    taken=union_all([hard,entries])
    rows,parked=paved.fit_cars(asphalt,ground,wide,taken,roads,house_lots(houses,parcels))
    for x,z,angle in rows:
        site(file,'stall',(x,z),angle)
        if paved.occupied(x,z): site(file,'lotCar',(x,z),angle)
    for x,z,angle in parked: site(file,'lotCar',(x,z),angle)
    print(round(asphalt.area),'m2 surveyed asphalt',round(concrete.area),'concrete',len(rows),'stalls',len(parked),'cars in drives')
    courts=[]
    mission_playground(file,lines,courts)
    for key,sport,poly in fields:
        if sport not in ('basketball','soccer') or not public.contains(poly) or poly.intersects(roads): continue
        rect=list(poly.minimum_rotated_rectangle.exterior.coords)[:4]
        if Point(rect[0]).distance(Point(rect[1]))<Point(rect[1]).distance(Point(rect[2])):
            rect=rect[1:]+rect[:1]
        if sport=='basketball':
            if poly.area<440: continue
            courts.append(poly)
        emit(file,'turf',rect[:3]+list(poly.exterior.coords)[:-1],key,sport,*(['open'] if sport=='soccer' else []))
    planting=public.union(forest).intersection(yards).difference(union_all(play))
    # Hard play pads and fields must stay free of lawn infill.
    open_ground=yards.difference(planting).difference(walks)
    polygons(file,'lawn',open_ground.difference(union_all([p for _,s,p in fields if s=='basketball'])))
    polygons(file,'path',walks)
    # The inset between a stair flight and the end of its mapped way is
    # a concrete landing. Avoid extending asphalt over that short strip.
    landings=union_all(list(public_steps.values()))
    polygons(file,'walkConcrete',walks.intersection(landings).simplify(.04))
    polygons(file,'walkBlocks',gate.intersection(walks))
    # Preserve walk direction before the pavement union loses its centerlines.
    # Stop at junctions so rails never span an intersecting footway.
    nodes=Counter(node for key,_,_,_ in axes for node in ways[key][0])
    # Public flights can join two sidewalks outside a park. Keep concrete
    # approaches free of the rounded asphalt caps used for park trails.
    for key,line,mapped,radius in axes:
        surface=walks
        if key in public_steps:
            surface=public_steps[key].intersection(infill).difference(roads)
        start=0
        for i,node in enumerate(ways[key][0]):
            if i==0 or (nodes[node]<2 and i+1<len(line.coords)): continue
            run=LineString(line.coords[start:i+1])
            start=i
            for part in get_parts(run.intersection(surface)):
                if part.length<2 or key in summit: continue
                pts=list(part.simplify(.32).coords)
                for a,b in zip(pts,pts[1:]):
                    if Point(a).distance(Point(b))>=2:
                        emit(file,'pathAxis',[a,b],key,'divided' if key=='835332907' else int(mapped),round(radius,2))
    polygons(file,'park',public.intersection(yards))
    polygons(file,'grass',planting.difference(walks))
    residential=open_ground.difference(public).difference(entries.buffer(.4))
    soil,litter,fences=backyards(file,houses,parcels,residential,concrete,roads,deep,
                          union_all([buildings.buffer(.6),access,entries.buffer(.3),ledges]),ledges,crowns)
    soil=soil.union(landings.buffer(2.4,quad_segs=2))
    polygons(file,'yardSoil',soil.intersection(residential).simplify(.18))
    # Woods are where the measured crowns close over ground nobody mows. The
    # mapped woodland outlines are coarse, so they only help where crowns stand.
    tended=union_all([buildings.buffer(5),union_all(play),*house_lots(houses,parcels)])
    wooded=crowns.woods(forest).intersection(yards).difference(tended)
    # Clearing the lots leaves slivers too small to read as woods.
    wooded=union_all([p for p in get_parts(wooded.buffer(-1.5).buffer(1.5)) if p.area>300])
    canopy=wooded.difference(walks.buffer(1.3))
    # Parker Hill Avenue has a mown shoulder in front of the woodland.
    verge=roads.buffer(8).intersection(box(1240,-2995,1380,-2860))
    canopy=canopy.difference(verge)
    polygons(file,'litter',wooded.difference(verge).union(litter.intersection(residential)).simplify(.18))
    understory(file,canopy)
    return hard,asphalt,concrete,access,courts,canopy,union_all(play),fences
def house_lots(houses,parcels):
    seen=set()
    for _,house in houses:
        quality,scores=match(house,parcels)
        if quality!='matched' or scores[0][1] in seen: continue
        seen.add(scores[0][1])
        if parcels.geometries[scores[0][1]].area<=1100:
            yield parcels.geometries[scores[0][1]]


def understory(file,canopy):
    """Thickets thin out and close up over about 14 m, with no row or cluster size."""
    def cover(x,z):
        i,j=int(x//14),int(z//14)
        u,v=x/14-i,z/14-j
        a,b,c,d=[Random(f'thicket:{i+m}:{j+n}').random() for m,n in ((0,0),(1,0),(0,1),(1,1))]
        return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
    prepare(canopy)
    west,south,east,north=canopy.bounds
    for i in range(int(west//4),int(east//4)+1):
        for j in range(int(south//4),int(north//4)+1):
            rng=Random(f'understory:{i}:{j}')
            q=Point((i+rng.uniform(.05,.95))*4,(j+rng.uniform(.05,.95))*4)
            if rng.random()<1.7*cover(q.x,q.y)-.42 and canopy.contains(q):
                site(file,'shrub',q.coords[0],rng.uniform(0,2*pi),rng.uniform(.8,1.9))



def compile_map(streets,blocks,lots,lanes,crossings,identities):
    routes,pads,paths = network(streets,lanes,crossings)
    # Refuges where the mapped crossings pause at Brigham Circle (OSM ways
    # 1115313727 and 1303297957), and the plaza corner where the Tremont and
    # Calumet crossings land. Their outlines are inferred from those ends.
    raised=[LineString([(839.9,-2760.6),(838.7,-2756)]).buffer(1.8,cap_style='flat'),
            LineString([(803,-2785.7),(802.5,-2783.6)]).buffer(1.6,cap_style='flat'),
            Polygon([(849.9,-2773.9),(852.2,-2780.8),(858.5,-2783),(860,-2776),(856,-2768)])]
    for shape in raised: emit(streets,'cutroad',list(shape.exterior.coords)[:-1])
    raised=union_all(raised)
    # Clip against both sides of the seam, including the earlier curb returns.
    adjoining = [p for p in outlines('fenway/streets.txt',1,{'road'}) if area.intersects(p)]
    roads = union_all(pads + adjoining).difference(raised)
    # Carriageways, turn lanes and the track bed overlap at odd angles. Pave the
    # wedges left between them, which are too narrow for a curbed island.
    streetbed = union_all([roads,raised,tracks.buffer(4.5,cap_style='flat')])
    for part in get_parts(streetbed):
        for ring in part.interiors:
            hole = Polygon(ring)
            if hole.area<60 and hole.buffer(-1.3).is_empty:
                wedge = hole.buffer(.05,join_style='mitre').difference(raised)
                for piece in get_parts(wedge):
                    if piece.area>.05: emit(streets,'road',list(piece.exterior.coords)[:-1])
                roads = union_all([roads,wedge])
    stops=curbside(crossings,roads)
    # Observed parking patterns, not legal restrictions. Leave views across
    # the hospital grounds and the fenced side of Cherokee mostly open.
    for segment,left,right in [(13356,.18,.06),(1622,.56,.08),(17370,.12,.72),
                               (3138,.24,.14),(11315,.94,0),(7688,.9,.85)]:
        print("curbFill",segment,left,right,file=crossings)
    entries,drives,yarded = [],[],[]
    shapes,records,homes = [],[],{}
    fronts=json.loads((out/"fronts.json").read_text())
    parcel_index,groups = parcels(json.loads((cache/'hill-assessments.json').read_text()))
    existing = union_all([p for name in ('fenway/lots.txt','fenway/fens-lots.txt')
                          for p in outlines(name,2) if area.intersects(p) or box(488,-2050,685,-1805).intersects(p)])
    skyline=[]
    for key,poly,h,house in buildings(roads,identities,existing,assessment(parcel_index,groups),fronts,skyline):
        shapes.append(poly)
        records.append((key,h))
        if house:
            homes[key]=house
            a,b = list(poly.exterior.coords)[:2]
            length = Point(a).distance(Point(b))
            dx,dz = (b[0]-a[0])/length,(b[1]-a[1])/length
            def at(u,d,a=a,dx=dx,dz=dz):
                return a[0]+u*dx+d*dz,a[1]+u*dz-d*dx
            front=LineString([a,b])
            gap = min(front.distance(roads),front.distance(paths)+2.46)
            setback = round(max(0,min(6,gap-2.46)),2)
            house['setback']=setback
            # Resolve the entry side once for both the path and the porch.
            house['left']=int(key[1:])%2==0
            house.update({k:v for k,v in fronts.get(key,{}).items() if k not in ("envelope","yard")})
            center = (min(length*.44,4.5)+.12)/2
            if house.get('porch')=='paired': center=length/2
            if house.get('garage'):
                lo,hi=(2*center,length) if house['left'] else (0,length-2*center)
                drives.append(Polygon([at(u,d) for u,d in [(lo,0),(hi,0),(hi,gap+2),(lo,gap+2)]]))
            if not house['left']: center = length-center
            if setback>1.55:
                # Check these yards once every footprint is known.
                yarded.append((key,poly,at,center,length,gap))
                continue
            entries.append(LineString([at(center,0),at(center,min(15,gap+2))]).buffer(.98,cap_style='flat'))
    print(len(records),'buildings',len(homes),'houses',Counter(v['roof'] for v in homes.values()))
    write_buildings(lots,blocks,streets,shapes,records,roads,[],set(),
                            dict(custom=homes,stone=[],glassAbove=38,shopBandsX=[]))
    distant,ids=zip(*skyline)
    write_buildings(lots,blocks,streets,distant,ids,Polygon(),[],set(),
                    dict(custom={},stone=[],glassAbove=100,shopBandsX=[]))
    index = STRtree([*shapes,existing])
    built=union_all([*shapes,existing])
    around=built.buffer(.15)
    prepare(around)
    ledges,deep,loose,walks=[],set(),[],[]
    # The City surveyed drives, walks, patios and rear lots on every parcel.
    paving=paved.surveyed(infill,built,roads.buffer(2.5))
    # Each piece that meets a street gives a porch its way out.
    prepare(roads)
    routes_out=union_all([p for p in paved.areas(paving) if roads.dwithin(p,3)])
    prepare(routes_out)
    for key,poly,at,center,length,gap in yarded:
        ledge=LineString([at(0,homes[key]['setback']),at(length,homes[key]['setback'])])
        if gap-2.46<=6 and not ledge.intersects(built):
            ledges.append(ledge.buffer(.4))
            entries.append(LineString([at(center,0),at(center,min(15,gap+2))]).buffer(.98,cap_style='flat'))
            continue
        # A neighbor can stand between this porch and the street.
        deep.add(key)
        homes[key]['deep']=True
        quality,scores=match(poly,parcel_index)
        lot=parcel_index.geometries[scores[0][1]] if quality=='matched' else None
        # An observed entry side or a garage fixes the door.
        fixed='left' in fronts.get(key,{}) or homes[key].get('garage')
        doors=[center] if fixed else [center,length-center]
        observed=fronts.get(key,{}).get('yard')
        steps=[LineString([at(door,0),at(door,2.2)]) for door in doors]
        near=min(range(len(doors)),key=lambda i:steps[i].distance(routes_out))
        if observed!='worn' and steps[near].distance(routes_out)<3.2:
            door=doors[near]
            walk=LineString([at(door,0),at(door,2.2),nearest_points(routes_out,Point(at(door,2.2)))[0].coords[0]])
            walks.append(walk.buffer(.7,cap_style='flat',join_style='mitre'))
        else:
            # The yard is seen to be gravel, or no surveyed paving reaches the porch.
            fitted=approach(at,doors,lot,roads,around)
            if not fitted:
                print('no drive for',key)
                entries.append(LineString([at(center,0),at(center,4.5)]).buffer(.98,cap_style='flat'))
                continue
            door,route,drive=fitted
            loose.append(worn_yard(key,route,drive,lot,roads,around))
        if door!=center: homes[key]['left']=not homes[key]['left']
    (out/'houses.json').write_text(json.dumps(homes,separators=(',',':'))+'\n')
    # Paved forecourt inside the Tremont/Calumet fork and Judge parking court.
    plaza=Polygon([(853,-2785),(872,-2796),(895,-2765),(879,-2739),(862,-2749)]).union(raised.intersection(box(848,-2790,870,-2760)).buffer(2.4))
    apron=Polygon([(1354,-2776),(1377,-2795),(1386,-2785),(1363,-2766)])
    paving_court=plaza.union(apron).difference(built).difference(roads)
    emit(streets,'pathAxis',[(880,-2764),(907,-2776.4)],'brigham',1,2.72)
    polygons(streets,'walkway',plaza.difference(built))
    polygons(streets,'walkBlocks',plaza.difference(built).difference(roads))
    polygons(streets,'lotPaving',apron.difference(built).difference(roads))
    polygons(streets,'walkway',paths)
    polygons(streets,'walkGravel',paths.difference(roads))
    # The sidewalk crosses in front of these drives. Tuck each surface under
    # the simplified lawn edge so no sidewalk shows between.
    crossed=union_all([roads.buffer(2.5),built,paths,paving_court])
    worn=union_all(loose).buffer(.25,join_style='mitre').difference(crossed)
    polygons(streets,'walkway',worn)
    polygons(streets,'walkGravel',worn)
    paving=union_all([paving,*walks]).difference(union_all([crossed,worn]))
    # Shrubs along the wooded edge of the Judge footway.
    rng=Random('judge:understory')
    for x,z,spacing,kind in [(1367,-2790,2.34,'shrub'),(1385,-2794,1.36,'hedge')]:
        along=0
        while along<spacing*(13 if kind=='shrub' else 8):
            q=Point(x+.77*along+rng.uniform(-.52,.52),z-.64*along+rng.uniform(-.52,.52))
            along+=spacing*rng.uniform(.62,1.66)
            if q.distance(built)>1.3 and q.distance(paths)>.65:
                site(streets,kind,q.coords[0],rng.random()*6.28,rng.uniform(.94,1.94))
    forecourt=paved.forecourts([p for (key,_),p in zip(records,shapes) if key not in homes],roads)
    entries=union_all(entries+drives+loose+[paths,paving_court,forecourt.intersection(paving)])
    yards=infill.buffer(-4).difference(union_all([roads.buffer(2.6),built.buffer(.48),entries,stops]))
    houses=[(key,poly) for (key,_),poly in zip(records,shapes) if key in homes]
    crowns=Crowns(infill)
    hard,asphalt,concrete,access,courts,woodland,play,fences=parkland(streets,yards,roads,built,entries,houses,parcel_index,deep,union_all(ledges),crowns,paving)
    grade(courts)
    # Street trees stand in pits cut through the surveyed concrete.
    excluded=union_all([union_all([hard,access,entries]).buffer(.5),paved.resize(asphalt,.3)])
    prepare(excluded)
    trunks = []
    for t in csv.DictReader((source/'bbtrees.csv').open(encoding='utf-8-sig')):
        if not t['x_longitude'] or not t['y_latitude']: continue
        p = Point(local(t['x_longitude'],t['y_latitude']))
        if not infill.contains(p): continue
        surveyed=p
        p=street_tree(p,roads,index,excluded)
        if p:
            size=round(min(5,max(1.65,float(t['dbh'] or 9)*.2)),2)
            empty=any(w in t['spp_com'].lower() for w in ('vacant','empty pit','scheduled','stump'))
            crown=None if empty else crowns.claim(surveyed)
            print(tree_row(p,*crown) if crown else f'tree {round(size,2)} {round(p.x,2)} {round(p.y,2)}',file=blocks)
            trunks.append(p)
    street=len(trunks)
    open_ground=infill.difference(union_all([roads.buffer(.5),built.buffer(.7),excluded,concrete,stops.buffer(.9),
                                                union_all(courts).buffer(1),fences.buffer(.45)]))
    known=json.loads((out/'trees.json').read_text())
    prepare(woodland)
    prepare(play)
    # Collect first. The search reads the trunk list while it runs.
    for p,radius,height,kind,wild in list(crowns.plant(trunks,open_ground,woodland,play,known)):
        if not is_tree(radius,height):
            site(streets,'shrub',p.coords[0],size=min(1.9,radius))
            continue
        print(tree_row(p,radius,height,kind,wild),file=blocks)
        trunks.append(p)
    print(street,'surveyed trees',len(trunks)-street,'more from crowns')
    streetscape(streets,routes,pads,shapes,trunks+drives+loose+list(get_parts(hard))+paved.areas(asphalt)+paved.mouths(asphalt,roads),existing)
    for key,_,line,width,_,_ in routes:
        if width>5.3 or line.length<25: continue
        last = None
        for s in np.linspace(10,line.length-10,ceil((line.length-20)/34)+1):
            a,b,p = [line.interpolate(s+i) for i in (-1,1,0)]
            dx,dz = (b.x-a.x)/a.distance(b),(b.y-a.y)/a.distance(b)
            q = Point(p.x+dz*(width+.56),p.y-dx*(width+.56))
            if q.distance(roads)<.44 or excluded.intersects(q) or len(index.query(q,predicate='dwithin',distance=1.68)): continue
            emit(streets,'pole',q.coords,round(atan2(-dx,dz),5))
            # Stop each service run inside the first tall residential shell.
            # The surveyed outline can overhang the visible wall.
            for side in (-1,1):
                ray=LineString([q, (q.x+side*dz*23+dx*2,q.y-side*dx*23+dz*2)])
                hits=index.query(ray,predicate='intersects')
                if not len(hits): continue
                j=min(hits,key=lambda j:q.distance(index.geometries[j].intersection(ray)))
                if j>=len(records) or records[j][0] not in homes or records[j][1]<8: continue
                span=max(get_parts(ray.intersection(shapes[j])),key=lambda part:part.length)
                if span.length<6 or q.distance(span)<3: continue
                emit(streets,'drop',[q.coords[0],span.interpolate(3).coords[0]])
            if last and not len(index.query(LineString([last,q]),predicate='intersects')):
                emit(streets,'wire',[last.coords[0],q.coords[0]])
            last = q
with ((out/'streets.txt').open('w') as s, (out/'blocks.txt').open('w') as b,
      (out/'lots.txt').open('w') as l, (out/'lanes.txt').open('w') as lanes,
      (out/'crosswalks.txt').open('w') as crossings,
      (out/'identity.txt').open('w') as identities):
    compile_map(s,b,l,lanes,crossings,identities)
