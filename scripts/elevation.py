"""Fit a continuous city grade to the USGS bare-earth model."""
import json
import numpy as np
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from PIL import Image
from shapely import get_coordinates
from district import axis_x, axis_z, scale, lon0, lat0
from identity import footprints

source = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
snapshot = Path('target/terrain-dem.tif')


def terrain():
    if not snapshot.exists():
        params = dict(bbox='-71.115,42.320,-71.060,42.365', bboxSR=4326, imageSR=4326,
                      size='2750,2250', format='tiff', pixelType='F32', f='image',
                      interpolation='RSP_BilinearInterpolation', adjustAspectRatio='false',
                      renderingRule='{"rasterFunction":"None"}')
        with urlopen(source + '?' + urlencode(params), timeout=120) as response:
            snapshot.parent.mkdir(exist_ok=True)
            snapshot.write_bytes(response.read())
    image = Image.open(snapshot)
    if image.mode != 'F' or image.size != (2750, 2250):
        raise ValueError('Expected raw floating point elevation')
    dx, dy, _ = image.tag_v2[33550]
    _, _, _, west, north, _ = image.tag_v2[33922]
    pixels = np.asarray(image)
    pixels = np.where((pixels > -50) & (pixels < 200), pixels, np.nan)
    norm = scale * (axis_x ** 2 + axis_z ** 2)

    def sample(x, z):
        lon = lon0 + (axis_x * x + axis_z * z) / (82390 * norm)
        lat = lat0 + (axis_x * z - axis_z * x) / (111100 * norm)
        u, v = (lon - west) / dx - .5, (north - lat) / dy - .5
        # A few distant backdrop corners extend beyond the acquisition.
        u = np.clip(u, 0, image.width - 1.001)
        v = np.clip(v, 0, image.height - 1.001)
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        elevation = ((1 - b) * ((1 - a) * pixels[j, i] + a * pixels[j, i + 1]) +
                     b * ((1 - a) * pixels[j + 1, i] + a * pixels[j + 1, i + 1]))
        return elevation
    return sample


def rail_profile(sample):
    # Use returns between the retaining walls. Median across the tracks
    # then smooth along them to reject individual ties and overhead structures.
    start = np.array([750, -990])
    end = np.array([990, -1446])
    axis = (end - start) / np.linalg.norm(end - start)
    stations = np.linspace(start, end, 23)
    offsets = np.arange(-7, 8)[:, None, None] * [axis[1], -axis[0]]
    x, z = (stations + offsets).transpose(2, 0, 1)
    bed = np.nanmedian(sample(x, z), axis=0)
    smooth = np.convolve(np.pad(bed, 1, mode="edge"), [.25, .5, .25], mode="valid")
    if not np.isfinite(smooth).all():
        raise ValueError("Missing rail elevations")
    return dict(start=start.tolist(), end=end.tolist(), bed=np.round(smooth - .54, 2).tolist())


def compile_grade(sample):
    # Reject basement pits, underpasses and isolated returns with a local
    # median. Keep broad slopes, including the descent through the Fens.
    step = 32
    left, bottom = -1632, -2496
    x, z = np.meshgrid(np.arange(left, 1376 + 1, step), np.arange(bottom, 800 + 1, step))
    offsets = range(-16, 17, 4)
    grid = np.nanmedian([sample(x + u, z + v) for u in offsets for v in offsets], axis=0)
    if not np.isfinite(grid).all():
        raise ValueError('No valid terrain in a grid cell')

    # Do not lift the existing science garden and stair flights a second time.
    # Extend the measured lower plaza beneath the raised structures.
    site = json.loads(Path('data/fenway/science-grade.json').read_text())
    a, b = site['stairFoot']
    def spot(p):
        return float(np.nanmedian([sample(p[0]+i, p[1]+j) for i in (-1,0,1) for j in (-1,0,1)]))
    plaza = spot(site['stairFoot'])
    print('Science plaza / landing', plaza, spot(site['landing']))
    # The rail cut and tunnels already have their own support surfaces.
    # Remove isolated trenches without flattening broad measured slopes.
    windows = np.lib.stride_tricks.sliding_window_view(np.pad(grid, 2, mode='edge'), (5,5))
    median = np.median(windows, axis=(-1,-2))
    grid = np.clip(grid,median-1.2,median+1.2)
    fixed = np.zeros_like(grid, dtype=bool)
    # Keep playing surfaces and the long reflecting pool level. Lock the
    # neighboring grid nodes so their boundary geometry stays coplanar.
    from shapely import Polygon, contains_xy
    for name in ['fenway/plaza', 'fenway/streets','fenway/fens']:
        for line in Path('data', name+'.txt').read_text().splitlines():
            if line.startswith('turf ') or (name=='fenway/plaza' and line.startswith('basin ')):
                fields = line.split()
                start = 1 if fields[0]=='basin' else 4 if fields[3]=='open' else 3
                ring = np.array(fields[start:],dtype=float).reshape(-1,2)
                zone = contains_xy(Polygon(ring).buffer(step*1.43),x,z)
                grid[zone] = np.median(grid[zone])
                fixed[zone] = True
    # Both sides of each explicit bridge rest on its approach grade. Water
    # and the underlying rail trench must not pull a level deck downhill.
    for name in ['back-bay/fixtures', 'waterfront', 'fenway/fens', 'fenway/streets']:
        for line in Path('data', name + '.txt').read_text().splitlines():
            if not line.startswith(('span ', 'dock ', 'screened ')):
                continue
            kind, width, _, _, *coords = line.split()
            points = np.array(coords, dtype=float).reshape(-1, 2)
            if kind == 'screened':
                h = plaza
            else:
                ends = [spot(p) for p in (points[:1] if kind == 'dock' else points[[0,-1]])]
                h = max(.36, float(np.nanmedian(ends)))
            for p,q in zip(points,points[1:]):
                dx,dz = q-p
                t = np.clip(((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz),0,1)
                distance = np.hypot(x-p[0]-t*dx,z-p[1]-t*dz)
                mask = distance < step*1.42 + float(width)
                grid[mask] = h
                fixed[mask] = True
    garden = np.hypot(x-a,z-b) < step + site['gardenRadius']
    grid[garden] = plaza
    fixed[garden] = True
    for _ in range(4):
        p = np.pad(grid, 1, mode='edge')
        average = (p[:-2,1:-1]+p[2:,1:-1]+p[1:-1,:-2]+p[1:-1,2:])/4
        grid[~fixed] += (average-grid)[~fixed] * .65
    # Keep banks above the shared water plane. Store centimetres relative
    # to the existing water datum, without a texture or GIS request at run time.
    cm = np.rint((np.maximum(grid, .23) - .54) * 100).astype(int)
    print('Grid', grid.shape, cm.min(), cm.max(), 'max step', max(abs(np.diff(cm,axis=k)).max() for k in (0,1)))
    Path('data/grade.json').write_text(json.dumps(dict(left=left,bottom=bottom,step=step,
        width=len(x[0]),heights=cm.ravel().tolist()),separators=(',',':'))+'\n')


if __name__ == '__main__':
    sample = terrain()
    compile_grade(sample)
    Path('data/fenway/rail-grade.json').write_text(json.dumps(rail_profile(sample)) + '\n')
    views = json.loads(Path('tests/views.json').read_text())
    cameras = {v['id']: round(float(sample(v['x'], v['z'])), 2) for v in views}
    print(cameras)
    spans = {}
    for key, lot in footprints():
        heights = sample(*get_coordinates(lot).T)
        valid = heights[np.isfinite(heights)]
        spans[key] = round(float(np.ptp(valid)), 2) if len(valid) else None
    Path('target/elevation-audit.json').write_text(json.dumps(
        dict(cameraMetres=cameras, foundationRangeMetres=spans), indent=2))
