from pathlib import Path
root=Path(__file__).resolve().parents[1]/'data'
def rows(name):
    return [s.split() for s in (root/name).read_text().splitlines() if s and not s.startswith('#')]
for name,skip in [('roofs.txt',3),('1895.txt',1),('ground.txt',2)]:
    for row in rows(name):
        coords=list(map(float,row[skip:]))
        assert len(coords)>=6 and len(coords)%2==0 and all(abs(x)<1500 for x in coords)
assert len(rows('trees.txt'))==126
assert {r[0] for r in rows('roofs.txt')} >= {'B014387','B014353','B014369'}
