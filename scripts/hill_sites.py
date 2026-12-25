"""Fit service paving, stalls and residential boundaries to surveyed ground."""
from math import atan2, ceil, pi
from random import Random
from shapely import LineString, Point, Polygon, get_parts, union_all, prepare
from shapely.ops import nearest_points
from district import emit
from identity import match


def site(file, kind, p, angle=0, size=0):
    emit(file,'walksite',[p],kind,round(size,2),round(angle,5))


def parking(file, lines, lots, hospitals, limits, bus, obstacles):
    access, aisles, pads = [], [], []
    for key,line,service in lines:
        aisle = service=='parking_aisle'
        width = 2.85 if aisle else 1.62 if service=='driveway' else 2.35
        access.append(line.buffer(width,quad_segs=3))
        if aisle:
            aisles.append((key,line))
            # Hospital campuses often have aisle lines but no surface-lot ring.
            pads.append(line.buffer(8.1,cap_style='flat').intersection(hospitals))
    access = union_all(access)
    surface = union_all([*pads,*lots]).intersection(limits).difference(obstacles)
    room = surface.difference(access.buffer(-.18)).difference(bus)
    prepare(room)
    used = {}
    for key,line in aisles:
        for i,(a,b) in enumerate(zip(line.coords,list(line.coords)[1:])):
            length = Point(a).distance(Point(b))
            if length<5.4: continue
            u,v = (b[0]-a[0])/length,(b[1]-a[1])/length
            count = int(length/2.76)
            for side in (-1,1):
                angle = atan2(side*v,side*u)
                for j in range(count):
                    def at(s,d):
                        along = length/2+(j-(count-1)/2)*2.76+s
                        return a[0]+u*along+side*v*d,a[1]+v*along-side*u*d
                    stall = Polygon([at(s,d) for s,d in [(-1.36,2.8),(1.36,2.8),(1.36,8),(-1.36,8)]])
                    if not room.covers(stall): continue
                    x,z = at(0,5.4)
                    cell = int(x//8),int(z//8)
                    if any(stall.intersects(p) for m in range(-1,2) for n in range(-1,2)
                           for p in used.get((cell[0]+m,cell[1]+n),[])): continue
                    used.setdefault(cell,[]).append(stall)
                    site(file,'stall',(x,z),angle)
                    rand=Random(f'{key}:{i}:{j}:{side}')
                    if rand.random()<.69:
                        site(file,'lotCar',(x,z),angle+(pi if rand.random()<.27 else 0))
    print(sum(map(len,used.values())),'stalls')
    return surface.union(access.intersection(limits).difference(obstacles))


def backyards(file, houses, parcels, yards):
    # Node shared lot lines once. Clip away the street, walks and porch returns.
    boundaries, bins = [], []
    litter, dirt, trees = [], [], []
    prepare(yards)
    # Loose groups with unplanted gaps. Share clearance across adjacent lots.
    occupied={}
    def bed(base,end,rng,parcel=None,side=1):
        length=Point(base).distance(Point(end))
        u,v=(end[0]-base[0])/length,(end[1]-base[1])/length
        front=parcel is not None
        limit=length if front else min(length,8)
        along=rng.uniform(.4,1.7)
        while along<limit:
            kind=rng.choice(['shrub','shrub','yew','hedge'])
            depth=rng.uniform(.9,1.8)
            for _ in range(rng.randint(1,4)):
                if along>=limit: break
                offset=side*(depth+rng.uniform(-.31,.31))
                q=Point(base[0]+u*along+v*offset,base[1]+v*along-u*offset)
                along+=rng.uniform(.73,1.34)
                if front and not parcel.contains(q): continue
                if not yards.contains(q.buffer(.43)): continue
                cell=int(q.x//2),int(q.y//2)
                if any(q.distance(other)<.75 for m in range(-1,2) for n in range(-1,2)
                       for other in occupied.get((cell[0]+m,cell[1]+n),[])): continue
                occupied.setdefault(cell,[]).append(q)
                form=kind if rng.random()<.75 else 'shrub'
                size=rng.uniform(.64,1.08) if form=='yew' else rng.uniform(.78,1.55)
                angle=atan2(v,u) if form=='hedge' else rng.uniform(0,2*pi)
                site(file,form,q.coords[0],angle,size)
                dirt.append(q.buffer(.55+.38*size,quad_segs=2))
            along+=rng.uniform(1.1,3.2)

    for key,house in houses:
        a,b,c,d = list(house.exterior.coords)[:4]
        for j,(base,end) in enumerate([(b,c),(a,d)]):
            # Traverse both walls from the street with the normal facing out.
            rng=Random('foundation:'+key+str(j))
            wall=LineString([base,end])
            dirt.append(wall.buffer(rng.uniform(1.2,2.15),cap_style='flat'))
            if rng.random()<.57:
                bed(base,end,rng,side=1 if j==0 else -1)
        quality,scores = match(house,parcels)
        if quality!='matched': continue
        parcel = parcels.geometries[scores[0][1]]
        if parcel.area>1100: continue
        a,b,c,d = list(house.exterior.coords)[:4]
        front = LineString([a,b])
        boundary=parcel.boundary.difference(front.buffer(4))
        boundaries.append(boundary)
        litter.append(boundary.buffer(.78,quad_segs=2))
        rng=Random('hedge:'+key)
        if rng.random()<.61:
            bed(a,b,rng,parcel)
        rear = LineString([c,d])
        x,z = rear.interpolate(.24,normalized=True).coords[0]
        u,v = (d[0]-c[0])/rear.length,(d[1]-c[1])/rear.length
        p=Point(x+v*1.52,z-u*1.52)
        if parcel.contains(p.buffer(.95)) and yards.contains(p.buffer(.86)):
            bins.append(p)
            site(file,'carts',p.coords[0],atan2(u,v))
        # Project the back wall through the parcel. Side strips and front
        # gardens keep their own treatment even on narrow, angled lots.
        def behind(x, z, along, depth):
            return x+u*along+v*depth, z+v*along-u*depth
        rear_lot=Polygon([behind(*c,s,t) for s,t in [(-5,0),(rear.length+5,0),
                                                     (rear.length+5,36),(-5,36)]]).intersection(parcel)
        rng=Random('yard-ground:'+key)
        if rng.random()<.72:
            dirt.append(rear_lot)
        rng=Random('yard-tree:'+key)
        if rng.random()<.78:
            for _ in range(12):
                q=Point(behind(*c,rng.uniform(-1,rear.length+1),rng.uniform(3,14)))
                if not parcel.contains(q.buffer(1)) or not yards.contains(q.buffer(1.4)): continue
                if any(q.distance(other)<5 for other in trees): continue
                trees.append(q)
                radius=rng.uniform(2.1,3.65)
                site(file,'tree',q.coords[0],size=radius)
                litter.append(q.buffer(radius*1.45,quad_segs=3).intersection(rear_lot))
                break
        # Litter collects along boundaries and worn earth stays exposed by the door.
        if Random('yard-edge:'+key).random()<.66:
            litter.append(rear_lot.intersection(parcel.boundary.buffer(1.38,quad_segs=2)))
        rng=Random('yard-shrub:'+key)
        if rng.random()<.82:
            for i in range(9):
                q=Point(behind(*c,rng.uniform(-2,rear.length+2),rng.uniform(2.6,13)))
                if not parcel.contains(q) or not yards.contains(q.buffer(.66)): continue
                if parcel.boundary.distance(q)<1.8:
                    site(file,rng.choice(['shrub','shrub','yew']),q.coords[0],rng.random()*6.28,rng.uniform(.84,1.62))
    edges = union_all(boundaries).intersection(yards.buffer(-.27).difference(union_all(bins).buffer(1)))
    count=0
    for edge in get_parts(edges):
        if edge.length<2.4: continue
        for a,b in zip(edge.coords,list(edge.coords)[1:]):
            length=Point(a).distance(Point(b))
            if length<1.6: continue
            angle=atan2(b[0]-a[0],b[1]-a[1])
            panels=ceil(length/6)
            for i in range(panels):
                p=LineString([a,b]).interpolate(i/panels,normalized=True)
                site(file,'yardFence',p.coords[0],angle,length/panels)
                count+=1
    print(count,'yard panels',len(bins),'cart pairs',len(trees),'yard trees')
    return union_all(dirt),union_all(litter)


def street_tree(p,roads,buildings,excluded):
    # Correct offsets between inventory and the reconstructed curb. Reserve
    # 1.5 m behind the tree strip and discard pinches at narrow facades.
    gap=p.distance(roads)
    if gap<.05: return
    if gap<2.42:
        edge=nearest_points(roads,p)[0]
        p=Point(edge.x+(p.x-edge.x)*.54/gap,edge.y+(p.y-edge.y)*.54/gap)
        if p.distance(roads)<.46 or len(buildings.query(p,predicate='dwithin',distance=2.06)): return
    if not excluded.intersects(p) and not len(buildings.query(p,predicate='dwithin',distance=.75)):
        return p
