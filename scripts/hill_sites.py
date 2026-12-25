"""Fit service paving, stalls and residential boundaries to surveyed ground."""
from math import atan2, ceil, pi
from random import Random
from shapely import LineString, Point, Polygon, get_parts, union_all, prepare, line_merge
from shapely.ops import nearest_points
from district import emit
from identity import match


def site(file, kind, p, angle=0, size=0):
    emit(file,'walksite',[p],kind,round(size,2),round(angle,5))


def parking(file, lines, lots, hospitals, limits, bus, obstacles, walks):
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
    # A mapped lot keeps its own paving where a footway runs into it. Stalls
    # leave that route open, and a walk interrupts every inferred surface.
    surface = union_all([union_all(pads).difference(walks),*lots]).intersection(limits).difference(obstacles)
    room = surface.difference(access.buffer(-.18)).difference(union_all([bus,walks]))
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
    return surface.union(access.intersection(limits).difference(union_all([obstacles,walks])))


def approach(at, doors, lot, roads, obstacles):
    """Fit a drive from a porch set deep in its lot to the nearest open curb.

    Returns the chosen door, its route and the outline, or None behind a full row.
    """
    # Crossing a neighbor's yard costs more than a longer drive.
    verge=roads.buffer(3)
    own=(lot.buffer(.5) if lot else Point(at(doors[0],0)).buffer(100)).union(verge)
    curb=roads.boundary
    for half in (1.45,.98,.7):
        best=None
        for door in doors:
            foot=at(door,2.2)
            for depth in (3.2,6):
                for shift in range(-10,11,2):
                    turn=at(door+shift,depth)
                    along=curb.project(Point(turn))
                    for slide in range(-12,13,2):
                        q=curb.interpolate(along+slide)
                        run=LineString([foot,turn,(q.x,q.y)])
                        cost=run.length+abs(shift)
                        if best and cost>=best[0]: continue
                        drive=run.buffer(half,cap_style='flat',join_style='mitre')
                        if obstacles.intersects(drive) or run.intersection(roads).length>.3: continue
                        cost+=3*run.difference(own).length
                        if not best or cost<best[0]: best=cost,door,run,drive
        if best: return best[1:]


def worn_yard(key, route, drive, lot, roads, obstacles):
    """Spread a loose drive over the open yard where cars turn and park.

    The mouth stays as narrow as the drive. Seeded lobes widen toward the
    house, so the edge never runs parallel to the route.
    """
    rng=Random('yard:'+key)
    reach=route.length
    lobes=[drive]
    s=1.5
    while s<reach:
        p=route.interpolate(s)
        spread=min(1,max(0,p.distance(roads)-4)/5)
        if spread:
            q=route.interpolate(min(reach,s+.2))
            u,v=(q.x-p.x)/.2,(q.y-p.y)/.2
            side=rng.uniform(-2.6,2.6)*spread
            lobes.append(Point(p.x-v*side,p.y+u*side).buffer(1.5+rng.uniform(.6,2.9)*spread,quad_segs=5))
        s+=rng.uniform(1.1,2.1)
    # Round the notches between lobes, then keep the part joined to the drive.
    yard=union_all(lobes).buffer(1.1).buffer(-1.1)
    if lot: yard=yard.intersection(lot.buffer(.3))
    yard=yard.difference(obstacles.buffer(.45)).buffer(-.35).buffer(.35).union(drive)
    return max(get_parts(yard),key=lambda part:part.intersection(drive).area)


def lot_wall(file, parcel, roads, clear):
    """Follow the sidewalk with a low stone wall, leaving the drive open."""
    line=roads.buffer(max(2.6,parcel.distance(roads)+.2)).boundary.intersection(parcel)
    runs=[]
    for run in get_parts(line_merge(line).difference(clear).simplify(.12)):
        if run.geom_type!='LineString' or run.length<1.6: continue
        for end in (run.coords[0],run.coords[-1]):
            site(file,'lotPier',end)
        for a,b in zip(run.coords,list(run.coords)[1:]):
            length=Point(a).distance(Point(b))
            angle=atan2(b[0]-a[0],b[1]-a[1])
            panels=ceil(length/3)
            for i in range(panels):
                p=LineString([a,b]).interpolate(i/panels,normalized=True)
                site(file,'lotWall',p.coords[0],angle,length/panels)
        runs.append(run)
    return runs


def backyards(file, houses, parcels, yards, concrete, roads, deep, blocked, ledges, crowns):
    # Node shared lot lines once. Clip away the street, walks and porch returns.
    boundaries, bins, open_fronts, walls = [], [], [], []
    litter, dirt = [], []
    prepare(yards)
    # Bins stand on soil or paving.
    standing=yards.union(concrete)
    prepare(standing)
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
        if key in deep:
            # The yard before a deep house stays open to its neighbors.
            u,v=(b[0]-a[0])/front.length,(b[1]-a[1])/front.length
            def before(s,t): return a[0]+u*s+v*t,a[1]+v*s-u*t
            reach=front.length+20
            open_fronts.append(Polygon([before(s,t) for s,t in [(-20,0),(reach,0),(reach,60),(-20,60)]])
                               .intersection(parcel))
            walls+=lot_wall(file,parcel,roads,blocked)
        rng=Random('hedge:'+key)
        if rng.random()<.61:
            bed(a,b,rng,parcel)
        rear = LineString([c,d])
        x,z = rear.interpolate(.24,normalized=True).coords[0]
        u,v = (d[0]-c[0])/rear.length,(d[1]-c[1])/rear.length
        p=Point(x+v*1.52,z-u*1.52)
        if parcel.contains(p.buffer(.95)) and standing.contains(p.buffer(.86)):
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
        for i in crowns.index.query(rear_lot,predicate='intersects'):
            q,radius,_=crowns.items[i]
            litter.append(q.buffer(min(5.5,radius),quad_segs=3).intersection(rear_lot))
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
    edges = union_all(boundaries).intersection(yards.buffer(-.27).difference(
        union_all([ledges.buffer(.3),*[p.buffer(1) for p in bins],*[p.buffer(.3) for p in open_fronts],
                   *[run.buffer(.45) for run in walls]])))
    count,fences=0,[]
    for edge in get_parts(edges):
        if edge.length<2.4: continue
        for a,b in zip(edge.coords,list(edge.coords)[1:]):
            length=Point(a).distance(Point(b))
            if length<1.6: continue
            angle=atan2(b[0]-a[0],b[1]-a[1])
            panels=ceil(length/6)
            fences.append(LineString([a,b]))
            for i in range(panels):
                p=LineString([a,b]).interpolate(i/panels,normalized=True)
                site(file,'yardFence',p.coords[0],angle,length/panels)
                count+=1
    print(count,'yard panels',len(bins),'cart pairs',len(walls),'lot walls')
    return union_all(dirt),union_all(litter),union_all(fences+walls)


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
