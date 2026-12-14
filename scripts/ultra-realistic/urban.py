"""Urban volumes and vegetation envelopes. All distances here are in metres.
No name, address, commercial ID or personal data enters a scene package.
"""
from collections import Counter
import hashlib
import struct

import duckdb
import numpy as np
import shapely as sh
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree

from geo import CONTEXT, MARKS, PLAN, SCALE, Raster, core_edge, edge, geographic, local, smooth, utm
from terrain import MAX_RADIUS, tiles
from forest import Canopy
import seam
from blocks import close_mesh

# The existing front row + parking stay under their original owners. In the
# 100 m collar also exclude authored homes. The two old flat fields yield
# to the Sentinel crop imagery in this profile.
WIDTH = dict(motorway=13,trunk=10,primary=8.7,secondary=8,tertiary=7.1,
             residential=6.1,living_street=5.5,unclassified=5.4,service=4.4,track=3.6)
ALIGNED = np.linalg.solve(np.column_stack((MARKS,np.ones(3))), PLAN/SCALE)
ORIGINS = ('OpenStreetMap','Google Open Buildings','Microsoft ML Buildings')


def collar(lon,lat):
    x,z = local(lon,lat)
    exact = np.column_stack((x,z))
    legacy = np.column_stack((lon,lat,np.ones_like(lon)))@ALIGNED
    # Keep the old street ends fixed. No shearing of the city beyond the collar.
    return legacy+(exact-legacy)*smooth(6,240,edge(x,z))[:,None]


def query(path,cols,where='true'):
    with duckdb.connect() as db:
        db.execute("SET threads=3")
        return db.sql(f'SELECT {cols} FROM read_parquet(?) WHERE {where} ORDER BY id',params=[str(path)]).to_arrow_table()


def project(arr,align=False):
    return sh.transform(sh.from_wkb(arr.to_numpy()), lambda p: collar(*p.T) if align else np.column_stack(local(*p.T)))


class Roads:
    def __init__(self,raw):
        data = query(raw/'segment9.parquet',"""id,geometry,class,road_surface[1].value as surface,
            sources[1].dataset as dataset,sources[1].record_id as way,level_rules[1].value as layer""",
            "subtype='road' AND class IN ("+','.join(f"'{s}'" for s in WIDTH)+')')
        geom = project(data['geometry'],True)
        keep = sh.distance(geom,sh.Point(0,0))<=MAX_RADIUS
        self.geoms = geom[keep]
        self.pavement = sh.union_all(seam.pavement(raw))
        self.kind = data['class'].to_numpy()[keep]
        self.surface = data['surface'].to_numpy()[keep]
        self.dirt = np.isin(self.surface,['gravel','unpaved','dirt','ground','compacted'])
        self.widths = np.array([WIDTH[s] for s in self.kind])
        self.bounds = sh.bounds(self.geoms)
        self.index = sh.STRtree(self.geoms)
        self.summary = {'sources':dict(Counter(data['dataset'].to_numpy()[keep])),
                        'class':dict(Counter(self.kind)),
                        'surface':dict(Counter(s or 'unknown' for s in self.surface)),
                        'nonzeroLayer':int(np.count_nonzero(np.nan_to_num(data['layer'].to_numpy()[keep])))}
        self.ways = data['way'].to_numpy()[keep]
        # Preserve tone across splits of the same parent way. Unknown
        # pavement remains an estimate tied to the existing road hierarchy.
        self.wear = np.array([int(hashlib.blake2b(str(k).split('@')[0].encode(),digest_size=1).hexdigest(),16)
                              for k in self.ways])/255
        self.axes = [np.array(line.coords) for line in self.geoms]
        self.owners = seam.local_owners(self)
        self.legacy = {a['id'].split('-')[1] for a in CONTEXT['roads'] if a['id'].startswith('osm-')}

    def clear(self,x,z,radius):
        pairs = self.index.query(sh.points(x,z),predicate='dwithin',distance=radius+7)
        a,b = pairs
        valid = np.ones(len(x),bool)
        valid[a[sh.distance(sh.points(x[a],z[a]),self.geoms[b]) < radius[a]+self.widths[b]*.5]] = False
        return valid

    def relevant(self,ox,oz,size):
        indices = self.index.query(sh.box(ox-20,oz-20,ox+size+20,oz+size+20))
        for i in indices:
            if i in self.owners:
                continue
            # The physical highway has its own triangles inside the local
            # context. Keep one overlap texel beneath it at each join.
            key = str(self.ways[i]).split('@')[0].removeprefix('w')
            if key in self.legacy and np.max(edge(*self.axes[i].T))<-4:
                continue
            yield i

    def field(self,ox,oz,size,res):
        """Distance to mapped road edge in metres for the optional detail stage.
        Both sides of a tile border use the same centres and analytic round caps.
        The amplitude is zero outside. Positive codes are pavement, negative
        codes are loose surfaces. No extra sampler and no per-road draw.
        """
        step = size/res
        axis = (np.arange(res)+.5)*step
        best = np.full((res,res),-4.)
        band = np.full((res,res),128,np.uint8)
        for i in sorted(self.relevant(ox,oz,size)):
            path = self.axes[i]-[ox,oz]
            radius = self.widths[i]/2
            for a,b in zip(path,path[1:]):
                lo = np.floor((np.minimum(a,b)-radius-4)/step).astype(int)
                hi = np.ceil((np.maximum(a,b)+radius+4)/step).astype(int)
                x,z = np.maximum(lo,0)
                u,v = np.minimum(hi,res)
                if x>=u or z>=v:
                    continue
                px = axis[None,x:u]-a[0]
                pz = axis[z:v,None]-a[1]
                dx,dz = b-a
                t = np.clip((px*dx+pz*dz)/max(dx*dx+dz*dz,.00001),0,1)
                signed = radius-np.hypot(px-t*dx,pz-t*dz)
                old = best[z:v,x:u]
                mask = signed>old
                old[mask] = signed[mask]
                code = np.minimum(np.rint((signed[mask]+4.)*15),120.)
                band[z:v,x:u][mask] = 128-code if self.dirt[i] else 128+code
        return Image.fromarray(band)

    def paint(self,im,ox,oz,size):
        """Rasterizing on the terrain preserves road mouths and river banks at low LOD."""
        res = im.width
        scale = res/size
        lines = []
        for i in self.relevant(ox,oz,size):
            w = self.widths[i]*scale
            if w<.19 and (w<.065 or self.kind[i] not in ('trunk','primary','secondary','motorway')):
                continue
            points = ((self.axes[i]-[ox,oz])*scale).round().astype(int)
            if np.all(points==points[0]):
                continue
            lines.append((points.flatten().tolist(),w,i))
        # Underlay luminance modulates only the coarse aggregate variation.
        substrate = im.copy() if scale>.35 else None
        draw = ImageDraw.Draw(im)

        def stroke(points, color, width):
            width = max(1,round(width))
            draw.line(points,color,width,joint='curve')
            if width>=3:
                # Match odd and even ImageDraw widths. Round caps merge the
                # segments at junctions and avoid exposing the substrate.
                low,high = (width-1)//2,width//2
                for x,y in (points[:2],points[-2:]):
                    draw.ellipse([x-low,y-low,x+high,y+high],fill=color)

        # Render each layer across every segment before the next. Materials
        # refer to Overture's surface when present, otherwise a class estimate.
        for points,w,i in lines:
            if w>=2:
                color = (156,128,101) if self.dirt[i] else (157,155,143)
                stroke(points,color,w+max(1,(2.4 if self.dirt[i] else 3.4)*scale))
        if scale>.65:
            # Bevel the asphalt only after resolving the full network of
            # crossings. Weathered curb lip and a narrow gutter at its foot.
            for points,w,i in lines:
                if not self.dirt[i]:
                    stroke(points,(189,183,168),w+.73*scale)
        for points,w,i in lines:
            paving = self.surface[i]=='paving_stones'
            color = ((152,111,79) if self.dirt[i] else (134,127,114) if paving
                     else (73,75,73) if w>.68 else (98,98,83))
            stroke(points,color,w)
        # Contact at the gutter. No invented lane lines or road markings.
        if scale>.65:
            for points,w,i in lines:
                if w<4:
                    continue
                if self.dirt[i]:
                    color = (167,128,94)
                elif self.surface[i]=='paving_stones':
                    color = (147,140,126)
                else:
                    color = (89,90,87)
                shift = round((self.wear[i]-.5)*19)
                stroke(points,tuple(c+shift for c in color),w-1.05*scale)
        if substrate:
            im.paste(Image.blend(im,substrate,.19))


def temporal(raw,x,z,w,d,angle):
    # 9 interior samples. Use only predicted heights supported by building
    # presence. The raster predicts height, never a measured roof elevation.
    grid = np.array([(i,j) for i in (-.28,0,.28) for j in (-.28,0,.28)])
    dx,dz = grid[:,0]*w[:,None],grid[:,1]*d[:,None]
    c,s = np.cos(angle)[:,None],np.sin(angle)[:,None]
    px,pz = x[:,None]+c*dx-s*dz,z[:,None]+s*dx+c*dz
    lon,lat = geographic(px,pz)
    e,n = utm(32721).transform(lon,lat)
    best = np.zeros(px.shape,np.float32)
    height = np.zeros_like(best)
    for path in sorted(raw.glob('height-*.npz')):
        tile = Raster(path)
        mask = tile.inside(e,n)
        if not mask.any():
            continue
        values = tile.sample(e[mask],n[mask])
        with np.load(path) as data:
            tile.pixels = data['presence']
        score = tile.sample(e[mask],n[mask])
        height[mask] = np.where(score>best[mask],values,height[mask])
        best[mask] = np.maximum(best[mask],score)
    valid = (best>=.5)&(height>=2.2)&(height<=100)
    values = np.sort(np.where(valid,height,np.inf),axis=-1)
    k = np.sum(valid,axis=1)
    return np.where(k>=3,values[np.arange(len(k)),(k*.5).astype(int)],0)


def mask_authored(points,half):
    keep = core_edge(*points.T)>half
    for home in CONTEXT['buildings']:
        centre = np.array(home['center'])/SCALE
        keep &= np.hypot(*(points-centre).T) > half+np.linalg.norm(home['size'])/SCALE*.5
    return keep


# The September 2022 IBGE urban area extends to 17,406 m in Santa Rosa.
# Keep all eligible footprints in the complete 18 km disk, across boundaries.
FULL_RADIUS = 18000


def footprints(raw):
    data = query(raw/'building70.parquet',"""id,geometry,height,num_floors,sources[1].dataset as dataset,
        sources[1].confidence as confidence""",
        """((bbox.xmax>=-54.67 AND bbox.xmin<=-54.29 AND bbox.ymin<=-27.67 AND bbox.ymax>=-28.02)
        OR (bbox.xmax-bbox.xmin)*(bbox.ymax-bbox.ymin)>0.00000028 OR height>14 OR num_floors>4)""")
    geom = project(data['geometry'])
    centres = sh.get_coordinates(sh.centroid(geom))
    r = np.hypot(*centres.T)
    heights = np.nan_to_num(data['height'].to_numpy())
    floors = np.nan_to_num(data['num_floors'].to_numpy())
    area = sh.area(geom)
    valid = (area>9)&(area<80000)&(r<71000)&((r<=FULL_RADIUS)|(area>=2400)|(heights>14)|(floors>=5))
    valid &= sh.is_valid(geom)&(sh.get_type_id(geom)==3)
    ix = np.flatnonzero(valid)
    # Keep a single footprint for coincident sources. Building parts are never
    # extruded on top of their parent. Stable ties use the upstream geographic ID.
    shapes = geom[ix]
    a,b = sh.STRtree(shapes).query(shapes,predicate='intersects')
    a,b = ix[a[a<b]],ix[b[a<b]]
    intersection = sh.area(sh.intersection(geom[a],geom[b]))
    dupe = intersection>np.minimum(area[a],area[b])*.72
    removed = np.unique(np.where(area[a]>area[b],b,a)[dupe])
    valid[removed] = False
    ix = np.flatnonzero(valid)
    rectangles = sh.oriented_envelope(geom[ix])
    corners = sh.get_coordinates(rectangles).reshape(-1,5,2)
    spans = np.diff(corners[:,:3],axis=1)
    lengths = np.linalg.norm(spans,axis=-1)
    long = lengths[:,1]>lengths[:,0]
    direction = spans[np.arange(len(ix)),long.astype(int)]
    angles = np.arctan2(direction[:,1],direction[:,0])%np.pi
    shrink = np.sqrt(np.minimum(1,area[ix]/np.prod(lengths,axis=1)))
    widths,depths = lengths.max(1)*shrink,lengths.min(1)*shrink
    middle = np.mean(corners[:,:4],axis=1)
    keep = mask_authored(middle,np.minimum(50,np.hypot(widths,depths)*.47))&(depths>1.5)
    ix = ix[keep]
    return {
        'xy':middle[keep], 'w':widths[keep], 'd':depths[keep], 'angle':angles[keep],
        'h':heights[ix], 'floors':floors[ix], 'area':area[ix], 'geom':geom[ix],
        'ids':data['id'].to_numpy()[ix], 'source':data['dataset'].to_numpy()[ix],
        'confidence':data['confidence'].to_numpy()[ix], 'duplicates':int(len(removed)),
    }


class Buildings:
    def __init__(self,raw,terrain,mosaic,roads):
        data = footprints(raw)
        # Discard buildings crossing the projected carriageway in the seam.
        p = data['xy']
        collar_mask = edge(*p.T)<270
        keep = ~collar_mask
        keep[collar_mask] = roads.clear(*p[collar_mask].T,data['d'][collar_mask]*.32)
        self.xy = p[keep]
        self.w,self.d,self.angle = [data[key][keep] for key in ('w','d','angle')]
        self.ids = data['ids'][keep]
        self.geoms = data['geom'][keep]
        cuts = seam.clip(self.geoms,self.xy,roads.pavement)
        self.index = sh.STRtree(self.geoms)
        self.source = data['source'][keep]
        x,z = self.xy.T
        measured,floors = data['h'][keep],data['floors'][keep]
        self.seed = np.array([int(hashlib.blake2b(k.encode(),digest_size=3).hexdigest(),16) for k in self.ids])
        temporal_h = temporal(raw,x,z,self.w,self.d,self.angle)
        self.method = np.select([measured>0,floors>0,temporal_h>0],[1,2,3],default=4)
        random = (self.seed%1000)*.001
        shed = (self.w*self.d>360)|(self.d>17)
        guess = np.where(shed,5.8+random*3.1,3.45+random*1.48)
        self.height = np.select([measured>0,floors>0,temporal_h>0],
                                [measured,floors*3.1,np.maximum(temporal_h,np.where(shed,4.,3.))],default=guess).clip(2.5,110)
        satellite,_,_,_ = mosaic.sample(x,z)
        r,g,b,_ = satellite.T
        terracotta = (r>1.2*b)&(r>g*1.11)
        light = (r+g+b)>3000
        self.style = np.select([self.height>11,shed,terracotta,light],[3,2,0,1],default=0)
        # Reflectance supports a palette class at roof scale, not per-tile paint.
        # Low-chroma and low-reflectance roofs include painted and weathered
        # fibre cement. Do not assign orange tiles to every dark surface.
        base = np.array([[151,93,69],[165,162,153],[171,174,170],[147,146,140]])
        luminance = np.clip((r*2+g*3+b)/6,200,3500)
        lightness = (smooth(330,2200,luminance)-.5)*.28
        colors = base[self.style]*(.91+random[:,None]*.17+lightness[:,None])
        neutral = (self.style==0)&~terracotta
        colors[neutral] = [113,111,104]*(.86+random[neutral,None]*.26+lightness[neutral,None])
        tint = np.clip(np.column_stack([r,g,b])/luminance[:,None]-1,-.33,.33)
        self.rgb = np.clip(colors*(1+tint*.25),35,219).astype(np.uint8)
        self.floor = terrain.floor(x,z)
        self.rise = np.where(self.style==3,.12,np.minimum(self.height*.29,self.d*np.where(self.style==2,.079,np.where(self.style==1,.097,.159))))
        self.pad = np.zeros(len(x))
        # Make the wall skirt reach the lowest foundation corner.
        for u,v in [(1,1),(-1,1),(1,-1),(-1,-1)]:
            dx,dz = self.w*.5*u,self.d*.5*v
            a,b = np.cos(self.angle),np.sin(self.angle)
            h = terrain.floor(x+a*dx-b*dz,z+b*dx+a*dz)
            self.pad = np.maximum(self.pad,self.floor-h)
        self.summary = dict(count=len(x),trimmed=cuts,duplicates=data['duplicates'],excludedSeam=int(np.sum(~keep)),
                            sources=dict(Counter(self.source)), height={str(k):n for k,n in Counter(self.method).items()},
                            heightPercentilesM=np.round(np.percentile(self.height,[5,50,95,99,100]),2).tolist())
        self.centres = cKDTree(self.xy)
        self.front = np.zeros_like(self.xy)
        near = np.flatnonzero(np.max(np.abs(self.xy),axis=1)<1152)
        points = sh.points(self.xy[near])
        streets = roads.index.nearest(points)
        lines = sh.shortest_line(points,roads.geoms[streets])
        closest = sh.get_coordinates(sh.get_point(lines,-1))
        direction = closest-self.xy[near]
        distance = np.linalg.norm(direction,axis=1)
        self.front[near] = direction/np.maximum(distance,1)[:,None]*(1-smooth(55,90,distance))[:,None]

    def paint(self,im,ox,oz,size):
        scale = im.width/size
        if scale<.022:
            return
        indices = self.index.query(sh.box(ox-15,oz-15,ox+size+15,oz+size+15))
        ao = Image.new('L',im.size,0)
        draw = ImageDraw.Draw(ao)
        for i in indices:
            points = (np.asarray(self.geoms[i].exterior.coords)-[ox,oz])*scale
            draw.polygon(points.round().astype(int).flatten().tolist(),100)
        if scale>.65:
            # A diffuse apron plus a narrow footprint shadow beneath walls.
            direct = ao.filter(ImageFilter.GaussianBlur(.62*scale))
            im.paste((42,36,31),(0,0,*im.size),direct.point(lambda v: v*.72))
        ao = ao.filter(ImageFilter.GaussianBlur(max(.65,2.3*scale)))
        im.paste((45,39,32),(0,0,*im.size),ao)

    def pack(self,indices,ox,oz,size):
        # 20 bytes / volume, local block coordinates, oriented envelope and stable seed.
        payload = bytearray()
        for i in indices:
            x,z = self.xy[i]-[ox,oz]
            payload.extend(struct.pack('<hhhHHHHBBBBBB',round(x*65534/size),round(z*65534/size),round(self.floor[i]*16),
                round(self.w[i]*32),round(self.d[i]*32),round(self.height[i]*32),round(self.angle[i]*65535/np.pi),
                *self.rgb[i],self.style[i]*64+(self.seed[i]%64),min(255,round(self.rise[i]*16)),min(255,round(self.pad[i]*8))))
        return payload


def vegetation(raw,terrain,mosaic,roads,buildings):
    # Independent height peaks, cross-checked against current vegetation.
    # No recovery of a tree over a new roof or an inventoried road.
    rows,summary = [],[]
    random = np.random.default_rng(20280320)
    older = np.array([tree['center'] for tree in CONTEXT['trees']])/SCALE
    inventory = cKDTree(older)
    near,far = Canopy(raw,'central'),Canopy(raw,'outer')
    for lo,hi,stride in [(0,1150,6),(1150,2000,9),(2000,3800,15),(3800,6200,26),(6200,10600,51)]:
        source = near if hi<=2000 else far
        a = np.arange(-hi,hi,stride,dtype=float)
        grid = np.column_stack([p.ravel() for p in np.meshgrid(a,a)])
        grid += random.uniform(.16,.84,grid.shape)*stride
        r = np.hypot(*grid.T)
        grid = grid[(r<=hi)&(r>=lo)]
        grid,top = source.peaks(grid,min(stride*.18,7))
        clear = (top>=3.2)&(top<50)
        grid,top = grid[clear],top[clear]
        channels,c,_,substituted = mosaic.sample(*grid.T)
        red,g,b,n = channels.T
        ndvi = (n-red)/np.maximum(1,n+red)
        live = (ndvi>np.where(c==50,.32,.43))&(c!=80)&(~substituted)
        grid,top = grid[live],top[live]
        radius = np.clip(top*.25+1.15,1.6,6.7)*random.uniform(.85,1.15,len(grid))
        ok = mask_authored(grid,radius)
        ok &= roads.clear(*grid.T,radius*.47)
        ok &= inventory.query(grid)[0]>radius+3
        ok &= buildings.centres.query(grid)[0]>radius+2.5
        ok[buildings.index.query(sh.points(grid),predicate='dwithin',distance=radius*.42)[0]]=False
        grid,top = grid[ok],top[ok]
        h = source.exposed(grid,top)
        span = radius[ok]*np.clip(stride/7,1,5.2)
        color = random.integers(0,256,len(grid))
        # Occlusion masks must not reseed the unrelated forest outside a
        # junction. Apply the last veto only after drawing the stable tints.
        if lo==0:
            free = seam.nearest(roads.pavement,grid)>np.minimum(2.,span*.40)
            grid,top,h,span,color = (v[free] for v in [grid,top,h,span,color])
        rows.append(np.column_stack([grid,terrain.floor(*grid.T),h,span,color]))
        summary.append(dict(minM=lo,maxM=hi,stride=stride,predicted=int(clear.sum()),
            spectral=int(live.sum()),placed=len(h),corrected=int(np.sum(h<top)),
            heightP50=round(float(np.median(top)),2),exposedP50=round(float(np.median(h)),2)))
    # Same 111 recorded centres in the surrounding context. Use a single
    # canopy owner. Their old meshes are hidden only while the scene is active.
    for i,specimen in enumerate(CONTEXT['trees']):
        x,z = np.array(specimen['center'])/SCALE
        rows.append([x,z,terrain.floor(x,z).item(),specimen['height']/SCALE,
                     specimen['radius']/SCALE,int(i*59%256)])
    return np.vstack(rows),summary


def byte_planes(payload,stride):
    # Separate the byte positions for Gzip. The first six bytes are local
    # XYZ. Adjacent records tend to have similar high bytes in these fields.
    # Wrap the per-byte deltas modulo 256. All geometry bits are preserved.
    b = np.frombuffer(payload,dtype=np.uint8).reshape(-1,stride).copy()
    b[1:,:6] = np.diff(b[:,:6],axis=0)
    return b.T.tobytes()


def pack_city(buildings,trees,civic):
    result = bytearray()
    sectors = []
    accounted = 0
    for level,row,col,x,z,size in tiles():
        def inside(p):
            return (p[:,0]>=x)&(p[:,0]<x+size)&(p[:,1]>=z)&(p[:,1]<z+size)
        indices = np.flatnonzero(inside(buildings.xy))
        # Successive byte planes compress better along a Morton curve. The
        # identifier seed and unique cell assignment are order-independent.
        def spread(n):
            n = (n | n<<8)&0x00ff00ff
            n = (n | n<<4)&0x0f0f0f0f
            n = (n | n<<2)&0x33333333
            return (n | n<<1)&0x55555555
        u,v = ((buildings.xy[indices]-[x,z])*65535/size).astype(np.uint32).T
        indices = indices[np.argsort(spread(u) | (spread(v)<<1),kind='stable')]
        plants = trees[inside(trees)]
        structures = np.flatnonzero(inside(civic.xy))
        if not len(indices) and not len(plants) and not len(structures):
            continue
        ox,oz = x+size/2,z+size/2
        offset = len(result)
        result.extend(byte_planes(buildings.pack(indices,ox,oz,size),20))
        crowns = bytearray()
        for px,pz,y,h,r,color in plants:
            crowns.extend(struct.pack('<hhhHHBB',round((px-ox)*65534/size),round((pz-oz)*65534/size),round(y*16),
                                      round(h*32),round(r*32),int(color),level))
        result.extend(byte_planes(crowns,12))
        if level==0:
            result.extend(close_mesh(buildings,indices,ox,oz))
        works,power = civic.pack(structures,ox,oz,size)
        result.extend(works)
        result.extend(power)
        methods = [int(np.sum(buildings.method[indices]==k)) for k in (1,2,3,4)]
        sectors.append([level,row,col,offset,len(indices),len(plants),*methods,len(works)//9,len(power)//9])
        accounted += len(indices)
    assert accounted==len(buildings.xy)
    return sectors,result
