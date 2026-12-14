"""External IBGE check against centres actually packed into the release.
The contours used here never enter the application or its commercial geometry.
"""
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
import requests
from scipy.spatial import cKDTree
import shapely as sh

from geo import AXES, local
from horizon import bearing
from terrain import tiles

BOUNDARY = 'CCAR:BC250_2025_lml_municipio_a'
AREA = 'CGEO:AU_2026_AreasUrbanizadas2022_Brasil'
DISTRICTS = 'CGMAT:qg_2022_650_bairro'
QUERY = (-54.73,-28.05,-54.26,-27.66)
CITY = '4317202'
GRID = 25


def data(raw,layer):
    dest = raw/(layer.split(':')[1]+'.json')
    if not dest.is_file():
        params = dict(service='WFS',version='1.0.0',request='GetFeature',typeName=layer,
                      outputFormat='application/json',srsName='EPSG:4326',bbox=','.join(map(str,QUERY))+',EPSG:4326')
        r = requests.get('https://geoservicos.ibge.gov.br/geoserver/ows',params=params,timeout=90)
        r.raise_for_status()
        assert r.json()['features']
        dest.write_bytes(r.content)
    features = json.loads(dest.read_bytes())['features']
    shapes = sh.from_geojson([json.dumps(f['geometry']) for f in features])
    projected = sh.transform(shapes,lambda xy:np.column_stack(local(*xy.T)))
    return list(zip((f['properties'] for f in features),sh.make_valid(projected)))


def centers(package):
    manifest = json.loads(package.read_bytes())
    city = manifest['essential']['city']
    stream = (package.parent/city['file']).read_bytes()
    assert hashlib.sha256(stream).hexdigest()==city['sha256']
    raw = gzip.decompress(stream)
    bounds = {(l,i,j):(x,z,size) for l,i,j,x,z,size in tiles()}
    result = []
    for l,i,j,offset,n,*_ in manifest['sectors']:
        if not n:
            continue
        x,z,size = bounds[l,i,j]
        xy = np.frombuffer(raw,dtype='u1',count=4*n,offset=offset).reshape(4,n).cumsum(axis=1,dtype='u1').T.copy().view('<i2')
        result.append((xy/65534.+.5)*size+[x,z])
    xy = np.vstack(result)
    assert len(xy)==manifest['summary']['buildings']['count']
    return xy


def examine(raw,package,controls):
    boundary, = [g for f,g in data(raw,BOUNDARY) if f['geocodigo']==CITY]
    coverage = sh.Polygon(np.column_stack(local(*np.array(sh.box(*QUERY).exterior.coords).T)))
    assert coverage.contains(boundary), 'WFS query misses part of municipality'
    packed = centers(package)
    sh.prepare(boundary)
    city = packed[sh.contains_xy(boundary,*packed.T)]
    distances = cKDTree(packed)
    urban = []
    dates = Counter()
    for f,g in data(raw,AREA):
        if not boundary.intersects(g) or f['Tipo']!='Área urbanizada':
            continue
        inside = boundary.intersection(g)
        if inside.area<1:
            continue
        dates[f['DataImagem']]+=1
        urban.append((f['fid'],f['Densidade'],inside))
    footprint = sh.union_all([g for _,_,g in urban])
    sh.prepare(footprint)
    max_distance = np.linalg.norm(sh.get_coordinates(footprint),axis=1).max()
    n = int(np.ceil(max_distance/GRID))
    x,z = np.meshgrid(np.arange(-n,n)*GRID,np.arange(-n,n)*GRID)
    mask = sh.contains_xy(footprint,x,z)
    q = np.column_stack((x[mask],z[mask]))
    d = distances.query(q)[0]

    def details(area):
        sh.prepare(area)
        idx = sh.contains_xy(area,*city.T)
        sel = sh.contains_xy(area,*q.T)
        residual = d[sel]
        xyz = city[idx]
        h = np.linalg.norm(sh.get_coordinates(area),axis=1)
        rec = dict(areaKm2=round(area.area/1e6,5),minM=round(h.min()),maxM=round(h.max()),
                   count=int(idx.sum()),samples=len(residual))
        if len(residual):
            rec.update(near100M=int(np.sum(residual<=100)),
                       medianP95MaxM=np.percentile(residual,[50,95,100]).round(1).tolist())
        if len(xyz):
            x,z = xyz.mean(axis=0)
            rec.update(meanXZ=[round(x,1),round(z,1)],azimuth=round(bearing(x,z),2),rangeM=round(np.hypot(x,z)))
        return rec

    zones = defaultdict(list)
    for f,g in data(raw,DISTRICTS):
        if f['cd_mun']==CITY:
            zones[f['nm_bairro']].append(g)
    union = {k:sh.union_all(v) for k,v in sorted(zones.items())}
    parts = [dict(fid=k,density=density,**details(g),
                  parkControls=[c['code'] for c in controls if sh.contains_xy(g,*c['planXZ'])])
             for k,density,g in urban]
    district = {}
    for name,g in union.items():
        inter = g.intersection(footprint)
        if inter.area>1:
            district[name] = dict(sectors=len(zones[name]),**details(inter))
    return dict(wfs=[BOUNDARY,AREA,DISTRICTS],bbox=list(QUERY),survey=dates,grid=GRID,
                allMunicipalVolumes=len(city),inUrban=details(footprint),districts=district,
                outsideDistrictsKm2=round(footprint.difference(sh.union_all(list(union.values()))).area/1e6,5),
                pieces=parts),boundary,urban,union,city,q,d


def draw(path,report,boundary,urban,districts,city,q,d):
    """North-up density chart, plotted directly from decoded centres and WFS."""
    from plots import Chart, number, INK, SECONDARY, TEAL, LIGHT, OCHRE
    out = Chart('Santa Rosa por dentro da mancha urbana',
                'A posição dos telhados vem do pacote distribuído. O IBGE fornece o contorno independente das áreas urbanizadas em setembro de 2022.',
                1690,1260)
    detail = report['inUrban']
    out.box(40,165,982,803,'white',16)
    out.box(1041,165,604,803,'white',16)
    out.text(63,205,'Sede e bairros',23,INK,720)
    out.text(63,238,'Os pontos representam centros de coberturas. Cada círculo identifica um bairro na tabela.',17,SECONDARY)
    ox,oy,s = 424,362,.088
    out.items.append('<defs><clipPath id="urban"><rect x="60" y="258" width="946" height="646"/></clipPath></defs><g clip-path="url(#urban)">')
    factor = AXES.T@[ [1,0],[0,-1] ]

    def trace(geom,point,scale,color,fill='none',epsilon=9,thickness=1):
        xy = sh.get_coordinates(sh.simplify(geom,epsilon))
        if not len(xy):
            return
        line = []
        for piece in sh.get_parts(sh.simplify(geom,epsilon)):
            for ring in sh.get_rings(piece):
                pts = sh.get_coordinates(ring)@factor*scale+point
                if (np.max(pts,0)<0).any():
                    continue
                line.append('M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in pts)+'Z')
        coords = ''.join(line)
        out.items.append(f'<path d="{coords}" fill-rule="evenodd" fill="{fill}" stroke="{color}" stroke-width="{thickness}"/>')

    for fid,_,area in urban:
        is_park = fid=='48411'
        trace(area,(ox,oy),s,'#bc7738' if is_park else '#8db9af','#f7e0ac' if is_park else '#dbeee8')
    for area in districts.values():
        trace(area,(ox,oy),s,'#678493',epsilon=18,thickness=.75)
    # Aggregate in screen-space for a legible, compact vector drawing.
    pts = ((city@factor*s+[ox,oy])/2).round().astype(int)
    bins,count = np.unique(pts,return_counts=True,axis=0)
    bins *= 2
    for mask,col in ((count==1,'#6b9d95'),(count>1,TEAL)):
        dots = ''.join(f'M{x} {y}v1.8' for x,y in bins[mask] if 60<x<1005 and 258<y<904)
        out.items.append(f'<path d="{dots}" stroke="{col}" stroke-width="1.8"/>')
    out.items.append('</g>')
    out.dot(ox,oy,8,OCHRE,'white')
    out.line([[ox-6,oy-6],[ox-36,oy-37],[ox-56,oy-37]],OCHRE,2)
    out.text(ox-63,oy-31,'Parque',18,OCHRE,740,'end')
    out.text(951,302,'N',16,INK,760,'middle')
    out.line([(951,312),(942,349),(951,343),(960,349),(951,312)],INK,1,INK)
    out.line([(70,875),(70+s*1000,875)],INK,4)
    out.text(70,861,'1 km',16,SECONDARY)
    for x,name,col in [(65,'Telhados',TEAL),(295,'Áreas do IBGE','#acd2c8'),(528,'Parque',OCHRE),(774,'Limites de bairros','#678493')]:
        out.box(x,928,18,12,col,2)
        out.text(x+28,940,name,16,SECONDARY)
    out.text(1066,205,'Volumes com centro em área urbanizada',22,INK,720)
    out.text(1066,238,'Agrupamento por bairro, em ordem de distância do parque.',17,SECONDARY)
    for x,label,side in [(1065,'BAIRRO','start'),(1371,'TELHADOS','end'),(1515,'AZIMUTE','end'),(1623,'DISTÂNCIA','end')]:
        out.text(x,291,label,14,TEAL,710,side)
    for i,(name,v) in enumerate(sorted(report['districts'].items(),key=lambda pair:pair[1]['rangeM'])):
        y = 334+i*45
        if i%2==0:
            out.box(1058,y-29,575,40,LIGHT,5)
        x,z = np.array(v['meanXZ'])@factor*s+[ox,oy]
        for tx,ty in [(x,z),(1081,y-7)]:
            out.dot(tx,ty,14.5,INK,'white',name)
            out.text(tx,ty+5,i+1,14,'white',725,'middle')
        out.text(1106,y,name,18,INK,650)
        out.text(1371,y,number(v['count']),18,INK,600,'end')
        out.text(1515,y,number(v['azimuth'],1)+'°',18,SECONDARY,500,'end')
        out.text(1623,y,number(v['rangeM']/1000,2)+' km',18,INK,500,'end')
    out.text(1065,844,'As direções usam o norte geográfico e a média dos centros',16,SECONDARY)
    out.text(1065,868,'de telhados de cada bairro. A tabela exclui os '+number(report['outsideDistrictsKm2'],2)+' km²',16,SECONDARY)
    out.text(1065,892,'de área urbanizada fora dos bairros dessa edição do IBGE.',16,SECONDARY)
    out.text(1065,939,'Município inteiro',17,TEAL,700)
    out.text(1623,939,number(detail['count'])+' telhados   /   '+number(detail['areaKm2'],2)+' km²',18,INK,730,'end')
    out.box(40,990,1605,211,INK,18)
    main = len([p for p in report['pieces'] if p['count']])
    data = [
        ('POLÍGONOS DO IBGE',f"{main} + {len(report['pieces'])-main}",'Com volumes regionais e com a planta local'),
        ('PROXIMIDADE A UM TELHADO',number(detail['near100M']/detail['samples']*100,2)+'%',
         f'De {number(detail["samples"])} amostras a até 100 m de um volume'),
        ('ALCANCE DO ÚLTIMO POLÍGONO',number(detail['maxM']/1000,3)+' km','A coleta de volumes pequenos alcança 18 km')]
    for i,(title,figure,note) in enumerate(data):
        x = 70+i*535
        out.text(x,1037,title,15,'#b8ead8',650)
        out.text(x,1109,figure,51,'white',740)
        out.text(x,1160,note,18,'white')
    out.text(43,1236,'IBGE · Áreas Urbanizadas 2022, setores por bairro e BC250 2025. Overture Maps · Buildings. Proximidade mede distribuição espacial e não a precisão ou a presença de cada casa.',16,SECONDARY)
    out.save(path)



if __name__=='__main__':
    raw,package,out = map(Path,sys.argv[1:4])
    audit = json.loads((out.parent/'cobertura.json').read_bytes())
    assert audit['manifest']==package.name, 'Run audit.py on this release first'
    result,*layers = examine(raw,package,audit['geodesy']['controls'])
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    unresolved = [p['fid'] for p in result['pieces'] if not p['count'] and not p['parkControls']]
    assert not unresolved, f'Urban polygons without a regional volume or local control: {unresolved}'
    draw(out.with_suffix('.svg'),result,*layers)
    print(result['inUrban'],len(result['districts']),len(result['pieces']),result['survey'])
    print('Regions without packed centres:',[p['fid'] for p in result['pieces'] if not p['count']])
