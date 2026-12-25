"""Compile the surveyed streets and buildings around Fenway Park, offline."""
import sys
from pathlib import Path
from shapely import Polygon, box, union_all
from district import emit, osm_geometry, output, rules, streetscape, write_buildings
from frontage import fit_frontage
from infill import courts, extend_streets, outlines, street_trees
from paved import surveyed

# The railway is the western edge, apart from the avenue's bridge. Buildings across Brookline Avenue, Boylston
# and Kilmarnock are included so both sides of the outer streets are built.
lansdowne_area = Polygon([(-212,-1251),(-219.7,-1270),(-264,-1393),(-351.7,-1637.5),(-372,-1700),(-440,-1650),(-455,-1672),(-398,-1760),
                          (-398,-1818),(-249,-2059),(-215,-2145),(-14,-2145),(-14,-1645),(-60,-1600),
                          (-60,-1560),(-75,-1515),(-140,-1400),(-150,-1360),(-165,-1310)])


def lansdowne(source):
    survey = osm_geometry([source/'fens.osm'])
    target, area = output/'lansdowne', lansdowne_area
    with (target/'streets.txt').open('w') as terrain:
        streets, routes, alleys = extend_streets(source, area.buffer(14), terrain)
        roads = union_all(streets + [p for p in outlines('district.txt',1,{'road'}) if p.distance(area)<12])
        existing = union_all([p for name in ('lots.txt','fenway/lots.txt')
                              for p in outlines(name,2) if p.distance(area)<60])
        footprints, records = [], []
        roads = fit_frontage(source,target,survey,area,Polygon(),terrain,existing,roads,footprints,records,rules,())
        built = union_all([existing,*footprints])
        courts(terrain,area.difference(surveyed(area,built,roads)),roads,built)
        with (target/'lots.txt').open('w') as plan, (target/'blocks.txt').open('w') as walls:
            write_buildings(plan, walls, terrain, footprints, records, roads, alleys, set(),
                            dict(custom=[],stone=[],glassAbove=45,shopBandsX=[]))
            trunks = []
            for p, radius in street_trees(source, area, footprints+[existing,roads]):
                trunks.append(p)
                emit(walls,'tree',p.coords,radius)
        streetscape(terrain,routes,streets,footprints,trunks,box(*rules['streetBounds']))
    print(len(footprints),'roof parts',len({k for k,_ in records}),'buildings',len(trunks),'street trees')


if __name__ == '__main__':
    lansdowne(Path(sys.argv[1]))
