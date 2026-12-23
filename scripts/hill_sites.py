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
    # Foundation beds fit the actual leftover strip, even where the whole
    # front setback is concrete. Leave the middle of wider side yards open.
    occupied={}
    for key,house in houses:
        a,b,c,d = list(house.exterior.coords)[:4]
        for j,(base,end) in enumerate([(b,c),(d,a)]):
            rng=Random('foundation:'+key+str(j))
            length=Point(base).distance(Point(end))
            u,v=(end[0]-base[0])/length,(end[1]-base[1])/length
            kind=rng.choice(['shrub','shrub','yew','hedge'])
            for i in range(9):
                along=(i*.76-.54) if j==0 else length-(i*.76-.54)
                q=Point(base[0]+u*along+v*1.04,base[1]+v*along-u*1.04)
                if not yards.contains(q.buffer(.33)) or rng.random()<.17: continue
                cell=int(q.x//2),int(q.y//2)
                if any(q.distance(other)<.68 for m in range(-1,2) for n in range(-1,2)
                       for other in occupied.get((cell[0]+m,cell[1]+n),[])): continue
                occupied.setdefault(cell,[]).append(q)
                size=rng.uniform(.72,1.04) if kind=='yew' else rng.uniform(.92,1.49)
                site(file,kind,q.coords[0],atan2(v,u),size)
        quality,scores = match(house,parcels)
        if quality!='matched': continue
        parcel = parcels.geometries[scores[0][1]]
        if parcel.area>1100: continue
        a,b,c,d = list(house.exterior.coords)[:4]
        front = LineString([a,b])
        boundaries.append(parcel.boundary.difference(front.buffer(4)))
        # A clipped row of low shrubs follows the front wall, stopping at
        # the walkway. Keep the door, drive and unplanted narrow yards clear.
        rng=Random('hedge:'+key)
        if rng.random()<.88:
            u,v=(b[0]-a[0])/front.length,(b[1]-a[1])/front.length
            depth=rng.uniform(1.1,2.1)
            kind=rng.choice(['shrub','shrub','yew','hedge'])
            for i in range(1,int(front.length/.78)):
                q=Point(a[0]+u*i*.78+v*depth,a[1]+v*i*.78-u*depth)
                if parcel.contains(q) and yards.contains(q.buffer(.46)):
                    site(file,kind,q.coords[0],atan2(v,u),rng.uniform(1.22,1.68) if kind!='yew' else rng.uniform(.8,1.08))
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
