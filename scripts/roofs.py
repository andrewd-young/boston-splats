"""Measure the roof form and height of each Mission Hill house from USGS LiDAR.

Run after mission.py with NumPy, laspy and lazrs. The first run downloads about
66 MB of points to target/hill-lidar. Delete nodes.json there after adding houses.
"""
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from math import atan, degrees
from pathlib import Path
from urllib.request import urlopen

import laspy
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

folder = Path('data/mission-hill')
cache = Path('target/hill-lidar')
source = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/MA_CentralEastern_1_2021/'
rules = json.loads(Path('data/back-bay.json').read_text())
(axis_x, axis_z), scale, (lon0, lat0) = rules['axis'], rules['scale'], rules['origin']
radius = 6378137
ground, tree, building = 2, 5, 6
cell, inset = .5, .5
smallest = 10  # A smaller part, in square metres, is a dormer, stair head or chimney.


def local(x, y):
    """Convert the point cloud's Web Mercator metres with the projection in map_inputs.py."""
    lon, lat = np.degrees(x / radius), np.degrees(2 * np.arctan(np.exp(y / radius)) - np.pi / 2)
    east, north = (lon - lon0) * 82390, (lat - lat0) * 111100
    return scale * (axis_x * east - axis_z * north), scale * (axis_z * east + axis_x * north)


def mercator(x, z):
    norm = scale * (axis_x ** 2 + axis_z ** 2)
    lon = lon0 + (axis_x * x + axis_z * z) / (82390 * norm)
    lat = lat0 + (axis_x * z - axis_z * x) / (111100 * norm)
    return radius * np.radians(lon), radius * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def outlines():
    """Read each house's corners, starting along the street."""
    houses = json.loads((folder / 'houses.json').read_text())
    found = {}
    for line in (folder / 'lots.txt').read_text().splitlines():
        key, _, *values = line.split()
        if key in houses:
            found[key] = np.array(values, float).reshape(-1, 2)
    return found


def download(corners):
    """Fetch only the octree nodes above a house, at every level of detail."""
    get = lambda name: urlopen(source + name, timeout=90).read()
    info = json.loads(get('ept.json'))
    west, south = info['bounds'][:2]
    span = info['bounds'][3] - west
    spots = np.stack(mercator(*np.moveaxis(corners, 2, 0)), 2)
    low, high = spots.min(1) - 8, spots.max(1) + 8

    def covers(name):
        depth, x, y, _ = map(int, name.split('-'))
        size = span / 2 ** depth
        corner = np.array([west + x * size, south + y * size])
        return ((low < corner + size) & (high > corner)).all(1).any()

    cache.mkdir(parents=True, exist_ok=True)
    nodes, pages = [], ['0-0-0-0']
    with ThreadPoolExecutor(12) as pool:
        while pages:
            listed = [json.loads(p) for p in pool.map(lambda n: get(f'ept-hierarchy/{n}.json'), pages)]
            pages = [n for page in listed for n, count in page.items() if count < 0 and covers(n)]
            nodes += [n for page in listed for n, count in page.items() if count > 0 and covers(n)]

        def save(name):
            path = cache / f'{name}.laz'
            if not path.exists():
                part = path.with_suffix('.part')
                part.write_bytes(get(f'ept-data/{name}.laz'))
                part.rename(path)
        list(pool.map(save, nodes))
    # The list is written last, so an interrupted download resumes.
    (cache / 'nodes.json').write_text(json.dumps(sorted(nodes)))


def points(corners):
    """Read ground, tree and building returns near the houses as x, z, elevation and class."""
    low, high = corners.min((0, 1)) - 10, corners.max((0, 1)) + 10
    rows = []
    for name in json.loads((cache / 'nodes.json').read_text()):
        tile = laspy.read(cache / f'{name}.laz')
        kind = np.asarray(tile.classification)
        x, z = local(np.asarray(tile.x), np.asarray(tile.y))
        keep = np.isin(kind, (ground, tree, building)) & (x > low[0]) & (x < high[0]) & (z > low[1]) & (z < high[1])
        rows.append(np.c_[x, z, np.asarray(tile.z), kind][keep])
    return np.concatenate(rows)


def alignment(cloud, corners):
    """Find the constant offset of the points from the City outlines."""
    low, step = corners.min((0, 1)) - 14, .25
    index = lambda spots: tuple(((spots - low) / step).astype(int).T)
    roof = np.zeros(((corners.max((0, 1)) + 14 - low) / step).astype(int) + 1, bool)
    roof[index(cloud[cloud[:, 3] == building, :2])] = True
    a, b = corners, np.roll(corners, -1, 1)
    out = np.stack([b[..., 1] - a[..., 1], a[..., 0] - b[..., 0]], 2)
    out /= np.linalg.norm(out, axis=2, keepdims=True)
    out *= np.sign(((a + b) / 2 - corners.mean(1, keepdims=True)) * out).sum(2, keepdims=True).clip(-1, 1)
    spots = a[:, :, None] + (b - a)[:, :, None] * np.linspace(.1, .9, 20)[:, None]
    inside, outside = ((spots + out[:, :, None] * d).reshape(-1, 2) for d in (-.5, .5))
    steps = np.arange(-2, 2.01, step)
    return max(((x, z) for x in steps for z in steps),
               key=lambda d: roof[index(inside + d)].mean() - roof[index(outside + d)].mean())


def main_level(x, y, h):
    """Fit the nearly level plane that holds the most cells, as height at the origin and two slopes."""
    bins = np.arange(h.min() - .1, h.max() + .3, .1)
    # Three neighbouring bins hold a level that crosses a bin edge.
    peak = bins[np.convolve(np.histogram(h, bins)[0], [1, 1, 1], 'same').argmax()] + .05
    plane = np.c_[np.ones_like(x), x, y]
    keep, c = abs(h - peak) < .4, np.array([peak, 0, 0])
    for _ in range(4):
        if keep.sum() < 6: break
        c = np.linalg.lstsq(plane[keep], h[keep], rcond=None)[0]
        c[1:] = c[1:].clip(-.06, .06)
        c[0] = np.median(h[keep] - plane[keep, 1:] @ c[1:])
        keep = abs(h - plane @ c) < .2
    return c


def patches(mask, grid, rise):
    """Group touching cells whose heights differ by less than the rise, largest first."""
    left, found = set(zip(*(v.tolist() for v in np.nonzero(mask)))), []
    while left:
        group = [left.pop()]
        for i, j in group:
            for spot in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                if spot in left and abs(grid[spot] - grid[i, j]) < rise:
                    left.remove(spot)
                    group.append(spot)
        if len(group) * cell ** 2 >= smallest:
            part = np.zeros_like(mask)
            part[tuple(np.array(group).T)] = True
            found.append(part)
    return sorted(found, key=lambda p: -p.sum())


def slopes(grid):
    """Rise per metre along each axis, from the neighbours that no step separates."""
    found = []
    for axis in (0, 1):
        step = np.diff(grid, axis=axis) / cell
        step[abs(step) > 1.5] = np.nan
        gap = np.full_like(grid.take([0], axis), np.nan)
        pair = np.stack([np.concatenate([gap, step], axis), np.concatenate([step, gap], axis)])
        count = np.isfinite(pair).sum(0)
        found.append(np.where(count, np.nansum(pair, 0) / np.maximum(count, 1), np.nan))
    return found


def sections(grid):
    """Divide a roof into level parts and sloped parts. Steps also divide it."""
    dx, dy = slopes(grid)
    tilt = np.hypot(dx, dy)
    x, y = np.indices(grid.shape) * cell
    free, seeds = np.isfinite(grid), tilt < .15
    levels = []
    while (free & seeds).sum() * cell ** 2 > smallest / 2:
        spots = free & seeds
        c = main_level(x[spots], y[spots], grid[spots])
        on = abs(grid - c[0] - c[1] * x - c[2] * y) < .2
        # A band across a slope can pass for a level part until its tilt is checked.
        parts = [p for p in patches(free & on, grid, .4) if (p & seeds).sum() > .5 * p.sum() and wide(p)]
        # No slope keeps this much of a roof at one level, so ripples and gaps can be ignored.
        if (free & on).sum() > .4 * np.isfinite(grid).sum():
            parts = [free & (abs(grid - c[0] - c[1] * x - c[2] * y) < .5)]
        levels += parts
        for part in parts: free &= ~part
        seeds &= ~on
    found = [dict(form='flat', cells=p, height=np.median(grid[p])) for p in levels]
    for part in patches(free, grid, .6):
        form, slope = pitch(grid, part, dx, dy)
        found.append(dict(form=form, cells=part, height=np.percentile(grid[part], 98), slope=slope))
    # A level part that slopes climb to on most sides is the top of a mansard or hip.
    for top in [s for s in found if s['form'] == 'flat']:
        rim = grow(top['cells']) & ~top['cells']
        joined = rim & (grid > top['height'] - 1.2)
        sides = [s for s in found if s['form'] != 'flat' and (joined & s['cells']).any()
                 and np.median(grid[s['cells']]) < top['height'] - .3]
        if sides and (joined & free).sum() > .5 * rim.sum():
            whole = dict(form='flat-topped', height=top['height'], slope=sides[0]['slope'],
                         cells=np.logical_or.reduce([top['cells'], *(s['cells'] for s in sides)]))
            found = [s for s in found if s is not top and not any(s is side for side in sides)] + [whole]
    return sorted(found, key=lambda s: -s['cells'].sum())


def grow(mask):
    pad = np.pad(mask, 1)
    return pad[1:-1, 1:-1] | pad[2:, 1:-1] | pad[:-2, 1:-1] | pad[1:-1, 2:] | pad[1:-1, :-2]


def wide(mask):
    """Tell a level part from the blunt line of a ridge, which is under two metres across."""
    return min(mask.shape) >= 4 and sliding_window_view(mask, (4, 4)).mean((2, 3)).max() > .85


def pitch(grid, part, dx, dy):
    """Name a sloped part by the walls its ridges reach."""
    tilt = np.hypot(dx, dy)[part]
    slope = round(degrees(atan(np.median(tilt[tilt > .15])))) if (tilt > .15).any() else 0
    x, y, h = dx[part], dy[part], grid[part]
    ways = np.array([(x > abs(y)).mean(), (-x > abs(y)).mean(), (y >= abs(x)).mean(), (-y >= abs(x)).mean()])
    if ways.max() > .8: return 'shed', slope
    low, high = np.percentile(h, [5, 98])
    i, j = np.nonzero(part)
    # Pass over the few stray cells of a porch or gutter beyond the end walls.
    (west, front), (east, back) = np.percentile([i, j], [3, 97], axis=1)
    ends = [h[near].max() > low + .75 * (high - low) for near in
            (i < west + 3, i > east - 3, j < front + 3, j > back - 3)]
    if sum(ends) == 0: return 'hip', slope
    if sum(ends) == 1: return 'half-hip', slope
    if sum(ends) == 2 and (ends[0] == ends[1]): return 'gable', slope
    return 'cross-gable', slope


def measure(near, corners):
    """Describe one roof in its own frame: x along the street front, y toward the back."""
    a = corners[0]
    across, back = corners[1] - a, corners[3] - a
    size = np.hypot(*across), np.hypot(*back)
    x, y = (near[:, :2] - a) @ across / size[0], (near[:, :2] - a) @ back / size[1]
    around = (x > -3) & (x < size[0] + 3) & (y > -3) & (y < size[1] + 3) & (near[:, 3] == ground)
    if around.sum() < 20: return dict(form='unclear')
    height, kind = near[:, 2] - np.median(near[around, 2]), near[:, 3]
    found = describe(x, y, height, kind == building, size)
    if found['form'] == 'unclear':
        # The survey files a few whole roofs as trees. No tree is this level.
        other = describe(x, y, height, kind == tree, size)
        if other['form'] == 'flat': return other
    return found


def describe(x, y, z, keep, size):
    # Leave out the wall line, and returns low enough to be porch floors and yards.
    nx, ny = (int((s - 2 * inset) / cell) for s in size)
    i, j = np.floor((x - inset) / cell).astype(int), np.floor((y - inset) / cell).astype(int)
    keep = keep & (i >= 0) & (i < nx) & (j >= 0) & (j < ny) & (z > 2.5)
    x, y, i, j, z = x[keep], y[keep], i[keep], j[keep], z[keep]
    grid = np.full((nx, ny), np.nan)
    order = np.lexsort((z, j, i))
    starts = np.flatnonzero(np.r_[True, (np.diff(i[order]) != 0) | (np.diff(j[order]) != 0)])[:len(z)]
    middle = order[starts + np.diff(np.r_[starts, len(z)]) // 2]
    grid[i[middle], j[middle]] = z[middle]
    known = np.isfinite(grid).sum()
    if known < .3 * grid.size: return dict(form='unclear')
    parts = sections(grid)
    if sum(s['cells'].sum() for s in parts) < .5 * known: return dict(form='unclear')
    tenths = lambda v: round(float(v), 1)
    rows = []
    for s in parts:
        box = [f(v) for f in (np.min, np.max) for v in np.nonzero(s['cells'])]
        # Extend a part to the wall when it reaches the edge of the grid.
        low = [0 if v == 0 else inset + v * cell for v in box[:2]]
        high = [w if v == n - 1 else inset + (v + 1) * cell for v, n, w in zip(box[2:], grid.shape, size)]
        row = dict(form=s['form'], height=tenths(s['height']))
        if s.get('slope'): row['slope'] = s['slope']
        rows.append(dict(**row, area=round(s['cells'].sum() * cell ** 2), box=[tenths(v) for v in (*low, *high)]))
    if len(rows) == 1: return {k: v for k, v in rows[0].items() if k not in ('area', 'box')}
    found = dict(form='compound', height=max(r['height'] for r in rows))
    if len(rows) == 2 and rows[0]['form'] == rows[1]['form'] == 'flat':
        found['form'] = 'split'
        upper, lower = sorted(parts, key=lambda s: -s['height'])
        found['lower'] = tenths(lower['height'])
        centre = [np.argwhere(s['cells']).mean(0) * cell / size for s in (upper, lower)]
        lean = centre[0] - centre[1]
        axis = int(abs(lean[1]) >= abs(lean[0]))
        far = lean[axis] > 0
        # A level that stops short of the end wall stands in the middle of the other.
        reach = np.nonzero(parts[1]['cells'])[axis]
        beyond = far == (parts[1] is upper)
        if (grid.shape[axis] - 1 - reach.max() if beyond else reach.min()) * cell >= 1:
            return dict(**found, raised='centre' if parts[1] is upper else 'around', sections=rows)
        # Place the step where it best divides the points of the two levels.
        rows_beside = [np.unique(np.nonzero(s['cells'])[1 - axis]) for s in (upper, lower)]
        beside = np.isin((i, j)[1 - axis], np.intersect1d(*rows_beside))
        spots, high = (x, y)[axis][beside], z[beside] > (upper['height'] + lower['height']) / 2
        if len(spots):
            cut = max(np.arange(1, size[axis] - 1, .1), key=lambda c: ((spots > c) == (high == far)).mean())
            found.update(raised=(('left', 'right'), ('front', 'rear'))[axis][int(far)],
                         depth=tenths(size[axis] - cut if far else cut))
    return dict(**found, sections=rows)


if __name__ == '__main__':
    houses = outlines()
    corners = np.array(list(houses.values()))
    if not (cache / 'nodes.json').exists(): download(corners)
    cloud = points(corners)
    shift = alignment(cloud, corners)
    cloud[:, :2] -= shift
    cloud = cloud[np.argsort(cloud[:, 0])]
    found = {}
    for key, ring in houses.items():
        (left, low), (right, high) = ring.min(0) - 5, ring.max(0) + 5
        near = cloud[slice(*np.searchsorted(cloud[:, 0], (left, right)))]
        found[key] = measure(near[(near[:, 1] > low) & (near[:, 1] < high)], ring)
    lines = ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(found.items()))
    (folder / 'roofs.json').write_text('{\n' + lines + '\n}\n')
    print('offset', shift, Counter(v['form'] for v in found.values()))
