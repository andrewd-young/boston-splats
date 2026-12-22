"""Keep mapped synthetic pitches separate from lawns and preserve field axes."""
from math import atan2, degrees
from shapely import box, get_parts
from shapely.affinity import rotate
from district import emit


def playing_area(pitch, sport):
    # Fit regulation proportions inside the surveyed perimeter. A service
    # apron on just one sideline can shift the field away from the centroid.
    ring = pitch.minimum_rotated_rectangle.exterior
    a, b, c = [complex(x,y) for x,y in list(ring.coords)[:3]]
    axis = max(b-a,c-b,key=abs)
    angle = degrees(atan2(axis.imag,axis.real))
    local = rotate(pitch,-angle,origin=(0,0))
    x,y,u,v = local.bounds
    # Try a narrower soccer layout before shortening both sidelines.
    length,widths = (105,(68,60)) if sport=='soccer' else (109.73,(48.77,))
    for percent in range(100,54,-1):
        w = length*percent/100
        for width in widths:
            h = width*percent/100
            if w>u-x-2 or h>v-y-2:
                continue
            for i in (4,3,5,2,6,1,7,0,8):
                left,bottom = (x+u-w)/2,y+1+(v-y-h-2)*i/8
                field = box(left,bottom,left+w,bottom+h)
                if local.covers(field):
                    return rotate(field,angle,origin=(0,0))


def write_pitch(file, key, sport, pitch, area, obstacles):
    if sport not in ('soccer','american_football') or pitch.area < 1500:
        return
    field = playing_area(pitch,sport)
    if field is None:
        return
    # Preserve the full field coordinates even at the district limit.
    corners = list(field.exterior.coords)[1:4]
    for part in get_parts(pitch.intersection(area).difference(obstacles)):
        if part.area > .4*pitch.area and not part.interiors:
            emit(file,'turf',corners+list(part.simplify(.15).exterior.coords)[:-1],key,sport)
