from pathlib import Path
root=Path(__file__).resolve().parents[1]/'data'
def rows(name):
    return [s.split() for s in (root/name).read_text().splitlines() if s and not s.startswith('#')]
for name,skip in [('roofs.txt',3),('ground.txt',1)]:
    for row in rows(name):
        coords=list(map(float,row[skip:]))
        assert len(coords)>=6 and len(coords)%2==0 and all(abs(x)<1500 for x in coords)
assert len(rows('trees.txt'))==126
assert {r[0] for r in rows('roofs.txt')} >= {'B014387','B014353','B014369'}

# Building identity survives compilation, except for the bespoke Trinity model.
walls = [r for r in rows('blocks.txt') if r[0] in ('stone', 'glass', 'shop', 'brick')]
assert len({r[1] for r in walls}) == 1681
assert {r[0] for r in rows('roofs.txt')} - {r[1] for r in walls} == {'B014369'}
for _, _, top, base, street, *coords in walls:
    assert 0 <= float(base) < float(top) and street in ('0','1')
    assert len(coords) == 4 and all(-672 < float(v) < 352 for v in coords)
for name in ['waterfront.txt','district.txt','fixtures.txt']:
    for kind,*v in rows(name):
        if kind == 'span':
            assert len(v) >= 7 and len(v)%2 == 1 and float(v[0])>0
        elif kind in ('row','grove'):
            assert float(v[3 if kind=='row' else 4])>0
