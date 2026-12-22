#!/usr/bin/env python3
"""Simplify Natural Earth country borders (spatibase countries-light, public domain)
into the compact format bundled with the app: assets/geo/world_borders.json
Format: {"source":..., "countries":[{"n":name,"c":ISO3,"r":[[[lon,lat],...rings...],...]}]}
Regenerate: download data/countries-light.geojson from
https://github.com/spatibase/countries-geojson (Natural Earth, public domain)
then run: python3 tools/build_world_borders.py <countries-light.geojson> app/src/main/assets/geo/world_borders.json
"""
import json, math, sys

def perp(p,a,b):
    return abs((b[0]-a[0])*(a[1]-p[1])-(b[1]-a[1])*(a[0]-p[0]))

def dp(pts, eps):
    if len(pts)<=2: return pts
    a,b=pts[0],pts[-1]; dmax=0; idx=0
    # scale perpendicular distance roughly (degrees)
    abx,aby=b[0]-a[0],b[1]-a[1]; L=math.hypot(abx,aby) or 1e-9
    for i in range(1,len(pts)-1):
        d=abs((pts[i][0]-a[0])*aby-(pts[i][1]-a[1])*abx)/L
        if d>dmax: dmax,idx=d,i
    if dmax>eps:
        return dp(pts[:idx+1],eps)[:-1]+dp(pts[idx:],eps)
    return [a,b]

def simplify_ring(ring, eps=0.45):
    pts=[[round(float(x),2),round(float(y),2)] for x,y in ring]
    # drop consecutive dupes
    out=[]
    for p in pts:
        if not out or out[-1]!=p: out.append(p)
    if len(out)<4: return out
    closed = out[0]==out[-1]
    core = out[:-1] if closed else out
    if len(core)>4:
        s=dp(core, eps)
        if len(s)>=3: return s+[s[0]]
    return out

def main():
    src=sys.argv[1] if len(sys.argv)>1 else 'countries-light.geojson'
    dst=sys.argv[2] if len(sys.argv)>2 else 'app/src/main/assets/geo/world_borders.json'
    d=json.load(open(src))
    countries=[]; total=0
    for f in d['features']:
        g=f['geometry']; props=f.get('properties',{})
        if g['type']=='Polygon': polys=[g['coordinates']]
        elif g['type']=='MultiPolygon': polys=g['coordinates']
        else: continue
        rings=[]
        for poly in polys:
            pr=[]
            for ring in poly:
                sr=simplify_ring(ring)
                if len(sr)>=4:
                    pr.append(sr); total+=len(sr)
            if pr: rings.append(pr)
        if rings:
            countries.append({"n":props.get('name',''),"c":props.get('iso_a3') or props.get('adm0_a3') or '',"r":rings})
    out={"source":"Natural Earth (public domain) via spatibase/countries-geojson countries-light, simplified eps=0.45deg, rounded 2dp","unit":"lon,lat degrees","countries":countries}
    json.dump(out,open(dst,'w'),separators=(',',':'),ensure_ascii=False)
    print(f"countries={len(countries)} points={total} -> {dst}")

if __name__=='__main__': main()
