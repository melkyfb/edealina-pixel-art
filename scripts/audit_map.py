#!/usr/bin/env python3
"""Audit/clamp satellite-derived buildings against the actual scene.js road boxes.

Requires Shapely 2.x. Run: python scripts/audit_map.py [--fix] [mapa.json].
Coordinates in game units (4m). Road widths and site exclusions match scene.js.
"""
import argparse
import json
import math
from collections import Counter
from pathlib import Path
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely import make_valid, set_precision
from shapely.strtree import STRtree

SITES = [(2.5, 0, 11, 11), (5, 70, 16, 22), (1.6, 55, 4.5, 4.5),
         (87, 16, 12, 9), (-36, 9, 11, 6), (58, 161, 18, 24)]
EPS = 1e-8
CLEARANCE = .08
MIN_AREA = .12
MIN_SIDE = .25

def landmark(x,z):
    return any(abs(x-cx)<hw and abs(z-cz)<hd for cx,cz,hw,hd in SITES)

def rect(cx, cz, w, d, angle):
    c,s = math.cos(angle), math.sin(angle)
    return Polygon([(cx+i*c+j*s,cz-i*s+j*c)
                    for i,j in [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]])

def road_rect(row, pavement):
    x,z,u,v,_,kind = row
    length = math.hypot(u-x,v-z)
    a = math.atan2(x-u,z-v)
    w = 4.4 if kind=='primary' else 3
    return rect((x+u)/2, (z+v)/2, w+(1.25 if pavement else 0),
                length+(1 if pavement else .6), a)

def parts(g):
    if g.geom_type=='Polygon':
        yield g
    elif hasattr(g, 'geoms'):
        for p in g.geoms:
            yield from parts(p)

def poly(row):
    rings=row[-1]
    if not rings:
        return Polygon()
    return make_valid(Polygon(rings[0],rings[1:]))

def dimensions(p):
    r = list(p.minimum_rotated_rectangle.exterior.coords)[:-1]
    edges = [(math.hypot(q[0]-p[0],q[1]-p[1]),q[0]-p[0],q[1]-p[1])
             for p,q in zip(r,r[1:]+r[:1])]
    w,dx,dz = max(edges)
    d = min(e[0] for e in edges)
    x,z = [sum(pt[i] for pt in r)/4 for i in (0,1)]
    yaw=(math.atan2(-dz,dx)+math.pi/2)%math.pi-math.pi/2
    return x,z,w,d,yaw

def row_from_poly(p):
    p = orient(p,sign=1)
    x,z,w,d,yaw = dimensions(p)
    rings = [list(p.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in p.interiors]
    return [round(x,3),round(z,3),round(w,3),round(d,3),round(yaw,5),
            [[[round(a,3),round(b,3)] for a,b in r] for r in rings]]

def measure(rows, roads, asphalt, pavement):
    street_polys = [road_rect(r,True) for r in roads]
    index = STRtree(street_polys)
    hits = Counter()
    stats = Counter()
    for row in rows:
        x,z,w,d,a,_ = row
        p = poly(row)
        if landmark(x,z):
            stats['site_excluded']+=1
            continue
        stats['visible']+=1
        if not p.is_empty:
            aa=p.intersection(asphalt).area
            pa=p.intersection(pavement).area
            stats['asphalt_area']+=aa
            stats['pavement_area']+=pa
            if aa>EPS: stats['asphalt_count']+=1
            if pa>EPS:
                stats['pavement_count']+=1
                names={roads[i][4] or '(unnamed)' for i in index.query(p) if street_polys[i].intersection(p).area>EPS}
                hits.update(names)
            # Report conservative rectangular rendering risk including roof and detail overhang.
            if rect(x,z,w+.18,d+.18,a).intersection(pavement).area>EPS:
                stats['expanded_OBB_count']+=1
    return dict(stats), dict(hits.most_common())

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--fix',action='store_true')
    cli.add_argument('map',nargs='?',default='mapa.json')
    args=cli.parse_args()
    path=Path(args.map)
    m=json.loads(path.read_text())
    roads=m['roads']
    rows=m['buildingFootprints']
    asphalt=unary_union([road_rect(r,False) for r in roads])
    pavement=unary_union([road_rect(r,True) for r in roads])
    before,names=measure(rows,roads,asphalt,pavement)
    print('Before:', json.dumps(before))
    print('Affected roads:',json.dumps(names,ensure_ascii=False))
    if not args.fix: return
    keepout=pavement.buffer(CLEARANCE,join_style=2)
    # Quantized ring vertices can move by <.001; tolerate that on a second run.
    check_keepout=pavement.buffer(CLEARANCE-.002,join_style=2)
    result=[]
    counts=Counter()
    for row in rows:
        if landmark(*row[:2]):
            result.append(row)
            continue
        p=poly(row)
        if p.is_empty:
            counts['empty_removed']+=1
            continue
        if p.intersection(check_keepout).area<=EPS and p.geom_type=='Polygon':
            result.append(row)
            continue
        counts['modified_originals']+=1
        survivors=[]
        for q in parts(set_precision(p.difference(keepout),.001)):
            if q.area<MIN_AREA:
                counts['slivers_removed']+=1
                continue
            mapped=row_from_poly(q)
            if min(mapped[2:4])<MIN_SIDE:
                counts['slivers_removed']+=1
                continue
            # Never turn a visible clipped fragment into a newly site-hidden record.
            if landmark(*mapped[:2]):
                counts['site_fragments_removed']+=1
                continue
            survivors.append(mapped)
        if not survivors: counts['fully_removed']+=1
        else:
            result.extend(survivors)
            counts['additional_fragments']+=len(survivors)-1
    after,names=measure(result,roads,asphalt,pavement)
    print('Changes:',json.dumps(counts))
    print('After:',json.dumps(after))
    print('Remaining affected roads:',json.dumps(names,ensure_ascii=False))
    assert not after.get('asphalt_count') and not after.get('pavement_count')
    m['buildingFootprints']=result
    path.write_text(json.dumps(m,separators=(',',':'),ensure_ascii=False)+'\n')
    print('Final records:',len(result))

if __name__=='__main__':
    main()
