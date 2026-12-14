"""Reproducible checks in metric space. This never edits a commercial feature.
Distances between independent datasets are discrepancies, not survey errors.
"""
import csv
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from scipy.ndimage import map_coordinates
import shapely as sh

from forest import evidence, SCOPE
from geo import AEQD, AXES, GROUND, MARKS, ORIGIN, PLAN, SCALE, TILES, Raster, geographic, local
from horizon import DETAIL, DISK, bearing, direction, features, streams
from terrain import Mosaic, Terrain, Valleys
from urban import query, project

RINGS = [0,800,5000,15000,50000,70000]
FACES = ['N','NNE','ENE','L','ESE','SSE','S','SSO','OSO','O','ONO','NNO']
EYES = [1.7,200,385,655,1500,2200]


def stats(data):
    values = np.abs(np.asarray(data))
    valid = values[np.isfinite(values)]
    if not len(valid):
        return {'n':0}
    return dict(n=len(valid),median=round(float(np.median(valid)),3),
                p95=round(float(np.percentile(valid,95)),3),max=round(float(valid.max()),3))


def comparison(raw,lon,lat):
    """Mapzen Skadi heights, in the SRTM EGM96 vertical system in Brazil.
    Compare orthometric elevations only after conversion to EGM2008.
    """
    reference = np.full(lon.shape,np.nan)
    for path in sorted(raw.glob('S*.hgt.gz')):
        north,west = 1-int(path.name[1:3]),-int(path.name[4:7])
        idx = (lat>=north-1)&(lat<north)&(lon>=west)&(lon<west+1)
        if not idx.any():
            continue
        with gzip.open(path,'rb') as f:
            raster = np.frombuffer(f.read(),'>i2').reshape(3601,3601)
        source = raster.astype(np.float32)
        source[source<=-32768] = np.nan
        positions = [(north-lat[idx])*3600,(lon[idx]-west)*3600]
        reference[idx] = map_coordinates(source,positions,order=1,mode='nearest')
    n96 = Raster(raw/'us_nga_egm96_15.npz').sample(lon,lat)
    n08 = Raster(raw/'us_nga_egm08_25.npz').sample(lon,lat)
    return reference+n96-n08


def geodetic(raw,inventory):
    en = np.column_stack(AEQD.transform(*MARKS.T))
    fitted = en@AXES
    residues = np.linalg.norm(fitted-PLAN/SCALE,axis=1)
    pairs = [(0,1),(1,2),(2,0)]
    scales = [np.linalg.norm(PLAN[a]-PLAN[b])/np.linalg.norm(en[a]-en[b]) for a,b in pairs]
    source = json.loads(inventory.read_text())
    entities = {e['public_identifier']:e['id'] for e in source['map_entities']}
    plans = {g['entity_id']:g['coordinates'] for g in source['map_entity_geometries']}
    footprints = query(raw/'building70.parquet','id,geometry,sources[1].dataset as source',
                       'abs(bbox.xmin+54.479)<.008 AND abs(bbox.ymin+27.845)<.007')
    geom = project(footprints['geometry'])
    centers = sh.centroid(geom)
    controls = []
    # Explicit one-to-one roof candidates on the preselected sheet. Exclude
    # B4/B5 (one merged roof), new/temporary stalls and unlabeled rectangles.
    for key in ('B1','B2','B3','B6','B10','B12','B13','B28'):
        plan = sh.Polygon(np.array(plans[entities[key]][0])/SCALE)
        dist = sh.distance(centers,plan.centroid)
        i = int(dist.argmin())
        candidate = geom[i]
        iou = plan.intersection(candidate).area/plan.union(candidate).area
        x,z = plan.centroid.coords[0]
        c = candidate.centroid
        # Preserve discrepancies (the B12 administrative footprint does
        # not delineate its entire roof). Never correct the official plan.
        ratio = candidate.area/plan.area
        assert dist[i]<20, key
        controls.append(dict(code=key,feature=footprints['id'][i].as_py(),source=footprints['source'][i].as_py(),
                             planXZ=[round(x,2),round(z,2)],referenceXZ=[round(c.x,2),round(c.y,2)],
                             delta=round(float(dist[i]),2),iou=round(iou,3),areaRatio=round(ratio,2),az=round(bearing(x,z),1)))
    assert len(set(c['feature'] for c in controls))==len(controls)
    return dict(origin=ORIGIN,axes=AXES.tolist(),plan=PLAN.tolist(),scale=SCALE,
                scales=[round(s,7) for s in scales],residualM=residues.round(3).tolist(),
                controls=controls,centroidGapM=stats([c['delta'] for c in controls]))


def blocks(manifest,terrain):
    # Audit all 88 blocks, including the face of each of the 2:1 boundaries.
    result = []
    paired = {}
    for block in terrain.blocks:
        sector = next((s for s in manifest['sectors'] if s[:3]==list(block.key)),None)
        info = sector[4:] if sector else [0]*8
        result.append(dict(tile=list(block.key),x=block.x,z=block.z,width=block.size,
                           resolution=block.step,roofs=info[0],trees=info[1],heightSources=info[2:6],
                           structures=info[6:],
                           minY=round(float(block.y.min())/32,2),maxY=round(float(block.y.max())/32,2)))
        for xs,zs,h,n in block.edges():
            key = tuple(zip(xs,zs))
            for p,y in zip(key,h):
                paired.setdefault(p,[]).append(float(y)/32)
            for i in range(1,len(h)):
                p = ((xs[i-1]+xs[i])/2,(zs[i-1]+zs[i])/2)
                paired.setdefault(p,[]).append((float(h[i-1])+float(h[i]))/64)
    seams = [max(v)-min(v) for v in paired.values() if len(v)>1]
    assert len(result)==88
    assert max(seams)==0, max(seams)
    assert sum(b['roofs'] for b in result)==manifest['summary']['buildings']['count']
    assert sum(b['trees'] for b in result)==manifest['summary']['canopies']
    return result,stats(seams)


def sectors(x,z):
    angle = np.degrees(np.arctan2(AXES[0,0]*x+AXES[0,1]*z,AXES[1,0]*x+AXES[1,1]*z))
    return np.floor(((angle+15)%360)/30).astype(int)


def coverage(terrain,raw):
    axis = np.arange(-70000,70001,200.)
    x,z = np.meshgrid(axis,axis)
    within = np.hypot(x,z)<=70000
    x,z = x[within],z[within]
    lon,lat = geographic(x,z)
    source = terrain.source
    dsm = source.altitude(lon,lat)
    check = comparison(raw,lon,lat)
    surface = source.y(x,z)
    mesh = terrain.floor(x,z)
    _,cover,tiles,fill = Mosaic(raw).sample(x,z)
    r = np.hypot(x,z)
    segment = sectors(x,z)
    assert np.isfinite(dsm+surface+mesh).all()
    assert np.min(tiles)>0 and np.min(cover)>0
    assert np.min(check[np.isfinite(check)])>0
    rows = []
    for i,inner in enumerate(RINGS[:-1]):
        outer = RINGS[i+1]
        for k in range(-1,12):
            ok = (r>=inner)&(r<(outer if outer<70000 else 70001))
            if k!=-1:
                ok &= segment==k
            rows.append(dict(inner=inner,outer=outer,azimuth=30*k if k!=-1 else None,n=int(ok.sum()),
                             missingSRTM=int((ok & ~np.isfinite(check)).sum()),
                             elevationGap=stats((dsm-check)[ok]),meshGap=stats((mesh-surface)[ok]),
                             substituted=int((ok&fill).sum()),water=int((ok&(cover==80)).sum())))
    roundtrip = np.hypot(*(np.array(local(lon,lat))-np.array([x,z])))
    return dict(total=len(x),step=200,counts={tile:int(np.count_nonzero(tiles==i+1)) for i,tile in enumerate(['city',*TILES])},
                valid=int(np.isfinite(check).sum()),replaced=int(fill.sum()),roundTripMaxM=float(roundtrip.max()),
                minOrthometricM=round(float(dsm.min()),2),maxOrthometricM=round(float(dsm.max()),2),bySector=rows)


def river_support(raw,river,border):
    control = next(v for v in features(raw,'BC100_RS_2021_Massa_Dagua_A') if v['properties']['nome']=='Rio Uruguai')
    ibge = sh.transform(sh.geometry.shape(control['geometry']),lambda p:np.column_stack(local(*p.T)))
    reference = sh.make_valid(ibge).intersection(DISK)
    a = river.intersection(DISK)
    delta = a.symmetric_difference(reference)
    line = border.intersection(DISK)
    # Sample actual banks, without the synthetic arcs of the clipping disk.
    linework = sh.intersection(sh.boundary(river),DISK)
    segments = sh.get_parts(linework)
    coords = np.vstack([sh.get_coordinates(sh.line_interpolate_point(l,np.arange(0,l.length,100)))
                        for l in segments if l.length>1])
    nearest = sh.STRtree(sh.get_parts(sh.boundary(ibge)))
    _,gap = nearest.query_nearest(sh.points(coords),return_distance=True,all_matches=False)
    sec = sectors(*coords.T)
    extreme = coords[gap.argmax()]
    lon,lat = geographic(*extreme)
    # Verify the largest shoreline discrepancy independently in Sentinel-2.
    # A small wooded island absent at BC100 scale and a shifted mainland bank
    # have very different consequences for the rendering.
    island = next(sh.Polygon(hole) for piece in sh.get_parts(river)
                  for hole in piece.interiors if hole.distance(sh.Point(extreme))<1)
    center = island.centroid
    axis = np.arange(-180,181,10)
    xx,zz = np.meshgrid(axis+center.x,axis+center.y)
    spectrum,_,_,fill = Mosaic(raw,DETAIL).sample(xx,zz)
    green,nir = spectrum[:,:,1],spectrum[:,:,3]
    ndwi = (green-nir)/np.maximum(1,nir+green)
    land = sh.contains_xy(island,xx,zz)
    outer = ~sh.contains_xy(island.buffer(40),xx,zz)
    assert not np.any(fill)
    check = dict(areaM2=round(island.area),inside=int(land.sum()),outside=int(outer.sum()),
                 islandNDWI=round(float(np.median(ndwi[land])),3),
                 waterNDWI=round(float(np.median(ndwi[outer])),3))
    return dict(island=check,areaKm2=round(a.area/1e6,4),ibgeKm2=round(reference.area/1e6,4),
                iou=round(a.intersection(reference).area/a.union(reference).area,4),
                differentKm2=round(delta.area/1e6,4),distanceM=round(a.distance(sh.Point(0,0)),1),
                borderKm=round(line.length/1000,3),inWaterPct=round(line.intersection(a).length/line.length*100,2),
                bankGap=stats(gap),largestAt=[round(lon,7),round(lat,7)],byDirection={str(30*i):stats(gap[sec==i]) for i in range(12) if (sec==i).any()})


def profile(terrain,water,out):
    r = np.arange(50.,70001,50.)
    rays = np.array([direction(i) for i in range(360)])
    x,z = rays.T[:,:,None]*r
    source = terrain.source.y(x,z)-GROUND
    y = terrain.floor(x,z)-GROUND
    assert np.isfinite(source+y).all()
    sub = sh.contains_xy(water,x,z)
    orthometric = terrain.source.altitude(*geographic(x,z))
    horizons = []
    with (out/'cortes.csv').open('w',newline='') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(['az_deg','r_m','GLO30_EGM08_m','source_enu_m','mesh_enu_m','river'])
        for i in range(0,360,30):
            for j in range(1,len(r),2):
                writer.writerow([i,int(r[j]),round(float(orthometric[i,j]),2),
                                 round(float(source[i,j]),2),round(float(y[i,j]),2),int(sub[i,j])])
    for h in EYES:
        angles = np.arctan2(y-h,r)
        reference = np.arctan2(source-h,r)
        river = sub & (angles>=np.maximum.accumulate(angles,axis=1))
        actual = sub & (reference>=np.maximum.accumulate(reference,axis=1))
        terrain_peak = np.max(angles,axis=1)
        reference_peak = np.max(reference,axis=1)
        visible = np.where(angles>=np.maximum.accumulate(angles,axis=1),r,0).max(axis=1)
        # Round to whole metres and millidegrees only for publication.
        directions = [dict(az=i,crestM=int(r[angles[i].argmax()]),
                           degrees=round(float(np.degrees(terrain_peak[i])),3),lastM=int(visible[i]),
                           elevationAtKm=[round(float(orthometric[i,int(k*20)-1]),1) for k in (5,15,50,70)])
                      for i in range(0,360,30)]
        horizons.append(dict(height=h,sphereKm=round(np.sqrt(2*6371000*h)/1000,2),
                             crestDifferenceDeg=stats(np.degrees(terrain_peak-reference_peak)),
                             riverBearingsSource=np.where(actual.any(axis=1))[0].tolist(),
                             riverBearingsMesh=np.where(river.any(axis=1))[0].tolist(),
                             sampled=directions))
    return horizons


def sightline(terrain,river,azimuth,distance=323.74007358,pitch=.307):
    # Actual desktop preset and optical centre. The original down-looking
    # camera targets local (0, .52, 0). No extra Earth-curvature correction.
    center = -direction(azimuth)*np.cos(pitch)*distance/SCALE
    eye = (.52 + np.sin(pitch)*distance)/SCALE
    rays = np.round(np.arange(azimuth-30,azimuth+30.001,.1),2)
    # Azimuth of the optical target in park coordinates differs slightly
    # from the true view ray starting at the displaced camera.
    optic,_,_ = SCOPE[0 if azimuth>310 else 1]
    target = direction(optic)*(41000 if azimuth>310 else 45400)
    lens_heading = bearing(*(target-center))
    f = 704/(2*np.tan(np.deg2rad(19)))
    zoom = round(15200/f)
    rays = np.append(rays,lens_heading)
    d = np.arange(40.,73001,40.)
    metrics = []
    for batch in np.array_split(rays,8):
        x,z = np.array([direction(i) for i in batch]).T[:,:,None]*d
        x += center[0]
        z += center[1]
        inside = np.hypot(x,z)<=70000
        wet = sh.contains_xy(river,x,z)&inside
        x[~inside] = 0
        z[~inside] = 0
        heights = [terrain.source.y(x,z),terrain.floor(x,z)]
        values = []
        for y in heights:
            slope = (y-eye)/d
            slope[~inside] = -np.inf
            seen = np.maximum.accumulate(slope,axis=1)
            # Project both boundaries into the actual 38° perspective.
            # The vertical off-axis shift translates every sample equally.
            side = np.cos(np.deg2rad(batch-azimuth))[:,None]
            forward = side*np.cos(pitch) - seen*np.sin(pitch)
            screen = (side*np.sin(pitch) + seen*np.cos(pitch))/forward
            rise = np.maximum(0,np.diff(screen,axis=1,prepend=screen[:,:1]))
            pixels = np.where(wet,rise,0).sum(axis=1)*f
            values.append(pixels)
        for a,light,mesh in zip(batch,*values):
            metrics.append([float(a),float(light),float(mesh)])
    data = np.array(metrics[:-1])
    lens = np.array(metrics[-1][1:]) * zoom
    both = np.minimum(data[:,1],data[:,2])
    good = data[both>.01]
    assert len(good)
    m = data[both.argmax()]
    c = data[len(data)//2]
    local = np.abs(data[:,0]-azimuth)<=2.
    nearby = data[local][both[local].argmax()]
    ranges = []
    for group in np.split(good,np.where(np.diff(good[:,0])>.12)[0]+1):
        ranges.append([round(group[0,0]%360,1),round(group[-1,0]%360,1)])
    return dict(azimuth=azimuth,centerXZ=center.round(3).tolist(),heightM=round(float(eye-GROUND),2),
                headingWaterPixels=c[1:].round(3).tolist(),pitchDegrees=round(float(np.degrees(pitch)),3),
                lensTargetDeg=optic,lensHeadingDeg=round(float(lens_heading),4),magnification=zoom,
                lensWaterPixels=lens.round(3).tolist(),nearBestDeg=nearby[0],nearPeakPx=nearby[1:].round(3).tolist(),
                bestAzimuth=round(float(m[0]%360),1),
                peakPixels=m[1:].round(3).tolist(),visibleAzimuths=ranges,
                n=len(data),meshOnly=int(((data[:,1]<=.01)&(data[:,2]>.01)).sum()),
                sourceOnly=int(((data[:,2]<=.01)&(data[:,1]>.01)).sum()))


def street_field(raw,package,info):
    """Check the delivered WebP alpha bytes, not the in-memory export mask."""
    from PIL import Image
    from terrain import tiles
    from urban import Roads
    roads = Roads(raw)
    pages = {}
    addresses = {(a,b,c):(x,z,size) for a,b,c,x,z,size in tiles()}
    errors = {0:[],1:[],2:[]}
    overlaps = []
    for f in info['refinements']:
        key = (f['level'],f['row'],f['col'])
        a = np.asarray(Image.open(package.parent/f['file']).getchannel('A'))
        assert a.shape==(512,512)
        assert a.min()>=8 and a.max()<=248
        pages[key] = a
        x,z,size = addresses[key]
        res = size/496
        # Deterministic sample of pixels with an edge within the useful
        # portion of the reversible interval. Compare against the union of
        # analytic centre-line buffers, independently via GEOS.
        code = a.astype(float)-128
        samples = np.argwhere((abs(code)>1)&(abs(code)<119))[::251]
        if not len(samples):
            continue
        v,u = samples.T
        points = sh.points(x+(u-7.5)*res,z+(v-7.5)*res)
        ids = np.array(list(roads.relevant(x-8*res,z-8*res,size+16*res)),dtype=int)
        k = sh.STRtree(roads.geoms[ids])
        q,j = k.query(points,predicate='dwithin',distance=12.)
        signed = np.full(len(points),-4.)
        np.maximum.at(signed,q,roads.widths[ids[j]]*.5-sh.distance(points[q],roads.geoms[ids[j]]))
        errors[key[0]].extend(abs(code[v,u])/15.-4.-signed)

    for (level,r,c),mask in pages.items():
        for dx,dz in [(1,0),(0,1)]:
            other = pages.get((level,r+dz,c+dx))
            if other is None:
                continue
            left,right = (mask[:,-16:],other[:,:16]) if dx else (mask[-16:,:],other[:16,:])
            overlaps.append(int(np.max(np.abs(left.astype(int)-right))))
    assert len(pages)==40 and max(overlaps)==0
    assert max(max(abs(np.asarray(rows))) for rows in errors.values())<=1/30+1e-6
    selected = set(roads.relevant(-550,-460,1100))
    assert not selected.intersection(roads.owners)
    return dict(pages=len(pages),pairs=len(overlaps),overlapMaxByte=max(overlaps),
                fieldQuantizationM=[stats(errors[i]) for i in range(3)],
                delegated=sorted(roads.owners.values(),key=lambda o:(o['source'],o['lengthM'])))



def inspect(raw,inventory,package,out):
    out.mkdir(parents=True,exist_ok=True)
    info = json.loads(package.read_text())
    assets = [*info['essential'].values(),*info['refinements'],info['horizon']['aerial'],info['horizon']['valleys'],
              info['horizon']['optics'],info['horizon']['banks']]
    for asset in assets:
        path = package.parent / asset['file']
        buf = path.read_bytes()
        assert len(buf)==asset['bytes'] and hashlib.sha256(buf).hexdigest()==asset['sha256'],path
    terrain = Terrain(raw)
    assert terrain.pack()==gzip.decompress((package.parent / info['essential']['terrain']['file']).read_bytes())
    print('Package verified',flush=True)
    tiles,seams = blocks(info,terrain)
    river,border,br,ar = streams(raw)
    sh.prepare(river)
    for az,x,_,z,bx,by,ax,ay in info['horizon']['stations']:
        d = direction(az)
        r = np.array([-d[1],d[0]])
        assert sh.contains_xy(river,x,z)
        for part,dx,dy in [(br,bx,by),(ar,ax,ay)]:
            p = sh.Point(np.array([x,z])+dx*r-dy*d)
            assert part.contains(p) and not river.contains(p)
    print('Both banks verified',flush=True)
    result = dict(manifest=package.name,geodesy=geodetic(raw,inventory),seamsM=seams,blocks=tiles,
                  river=river_support(raw,river,border),coverage=coverage(terrain,raw))
    result['streets'] = street_field(raw,package,info)
    result['canopy'] = dict(dates=evidence(raw),areas=info['horizon']['banks']['areas'],stands=info['summary']['stands'])
    result['profiles'] = profile(terrain,river,out)
    valleys = Valleys(terrain)
    assert valleys.pack()==gzip.decompress((package.parent / info['horizon']['valleys']['file']).read_bytes())
    result['valleys'] = dict(blocks=len(valleys.blocks),seamM=stats(valleys.seam),step=36,
                             bounds=valleys.regions)
    result['views'] = [sightline(valleys,river,az,pitch=pitch)
                       for az,pitch in [(328,.307),(286,.307),(334,.43),(292,.43)]]
    (out/'cobertura.json').write_text(json.dumps(result,ensure_ascii=False,indent=2,allow_nan=False)+'\n')
    print('Sightlines',result['views'],flush=True)


if __name__=='__main__':
    inspect(*map(Path,sys.argv[1:]))
