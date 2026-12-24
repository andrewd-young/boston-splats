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

# Building identity survives compilation, across the study and streamed walls.
walls = [r for r in rows('blocks.txt') if r[0] in ('stone', 'glass', 'shop', 'brick')]
lots = {r[0] for r in rows('lots.txt')}
assert len(lots)==1681 and 'B112253' not in lots
lanes = rows('lanes.txt')
for segment in ('10029','12254'):
    assert any(r[1]==segment and int(r[6])+int(r[7])>=2 for r in lanes)
assert any(r[1]=='5661' for r in lanes)
assert all(r[14:16]==['-','-'] for r in lanes if r[1]=='5661')
core = {r[0] for r in rows('square-ids.txt')}
streamed = {r[1] for r in walls}
assert core.isdisjoint(streamed) and core | streamed == lots
assert {'B016223','B016314'} <= streamed
assert {'B014387','B014353','B014369'} <= core
for _, _, top, base, street, *coords in walls:
    assert 0 <= float(base) < float(top) and street in ('0','1')
    assert len(coords) == 4 and all(-1344 < float(v) < 704 for v in coords)
for name in ['waterfront.txt','district.txt','back-bay/fixtures.txt']:
    for kind,*v in rows(name):
        if kind in ('span','ramp','dock','landing'):
            assert len(v) >= 7 and len(v)%2 == 1 and float(v[0])>0
        elif kind in ('row','grove'):
            assert float(v[3 if kind=='row' else 4])>0

# A single glass edge crosses the end of a lower adjoining roof. The
# uncovered section must reach grade, the covered one must stop at the roof.
tower = [r for r in walls if r[1]=='B014370' and r[2]=='108.6']
joint = ['-11.05', '193.32']
assert any(r[-2:]==joint and float(r[3])==99.7 for r in tower)
assert any(r[5:7]==joint and float(r[3])==0 for r in tower)
