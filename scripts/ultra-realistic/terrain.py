"""Concentric square terrain tiles, shared samples and nested, cloud-screened albedo."""
import numpy as np
from scipy import ndimage
from copy import copy

from geo import Raster, Surface, TILES, core_edge, geographic, smooth, utm, GROUND

RADII = [1152*2**i for i in range(7)]
DIV = 32
MAX_RADIUS = 72000
# Tile borders share source samples. Rectangles are (x, y, size) inside a 2048 atlas.
ATLAS = [(0,0,1024),(1024,0,1024)]+[(i%4*512,1024+i//4*512,512) for i in range(5)]


def tiles():
    for level,radius in enumerate(RADII):
        size = radius//2
        for row in range(4):
            for col in range(4):
                if level and row in (1,2) and col in (1,2):
                    continue
                yield level,row,col,(col-2)*size,(row-2)*size,size


class Block:
    @classmethod
    def valley(cls,x,z,size,n,heights,normals):
        block = cls.__new__(cls)
        block.x,block.z,block.n,block.size,block.step = x,z,n,size,size//n
        block.y,block.normal = heights,normals
        return block

    def __init__(self,source,level,row,col,x,z,size):
        self.key = level,row,col
        self.x,self.z,self.size = x,z,size
        # The Uruguay valley runs along the positive local X side. Preserve
        # both flanks with samples every 144/288 m instead of 576/1152 m.
        # Adjacent edge intervals may only differ by a factor of two.
        self.n = (DIV if level<5 else ((32,32,64,128),(32,64,128,128))[level-5][col])
        self.step = size//self.n
        a = np.arange(self.n+1)*self.step
        xx,zz = np.meshgrid(x+a,z+a)
        k = np.minimum(1,MAX_RADIUS/np.maximum(1,np.hypot(xx,zz)))
        alt = source.y(xx*k,zz*k)
        assert np.all(np.isfinite(alt))
        self.y = np.round((alt-GROUND)*16).astype(np.int16)*2
        dz,dx = np.gradient(alt,self.step)
        self.normal = np.round(-np.stack([dx,dz],axis=-1).clip(-.99,.99)*127).astype(np.int8)

    def edges(self):
        axis = np.arange(self.n+1)*self.step
        for i,offset in ((0,0),(-1,self.size)):
            yield self.x+axis,self.z+offset+axis*0,self.y[i],self.normal[i]
            yield self.x+offset+axis*0,self.z+axis,self.y[:,i],self.normal[:,i]

    def sample(self,x,z):
        u,v = (x-self.x)/self.step,(z-self.z)/self.step
        a,b = np.minimum(self.n-1,u.astype(int)),np.minimum(self.n-1,v.astype(int))
        fx,fz = u-a,v-b
        y = self.y
        h00,h01,h10,h11 = y[b,a],y[b+1,a],y[b,a+1],y[b+1,a+1]
        return np.where(fx+fz<=1,h00+(h10-h00)*fx+(h01-h00)*fz,
                        h11+(h01-h11)*(1-fx)+(h10-h11)*(1-fz))


def seam_samples(blocks):
    # Coarse lines own their midpoints. Keying by physical coordinates also
    # handles split edges where two smaller tiles meet one larger tile.
    samples = {}
    for block in sorted(blocks,key=lambda b:-b.step):
        for xs,zs,h,n in block.edges():
            for i,point in enumerate(zip(xs,zs)):
                samples.setdefault(point,(h[i],n[i].copy()))
                h[i],n[i] = samples[point]
    for block in sorted(blocks,key=lambda b:-b.step):
        for xs,zs,h,n in block.edges():
            for i in range(1,len(h)):
                p = ((xs[i-1]+xs[i])//2,(zs[i-1]+zs[i])//2)
                if p in samples:
                    samples[p] = ((int(h[i-1])+int(h[i]))//2,(n[i-1].astype(int)+n[i])//2)
    for block in blocks:
        for xs,zs,h,n in block.edges():
            for i,p in enumerate(zip(xs,zs)):
                h[i],n[i] = samples[p]


class Terrain:
    def __init__(self,raw):
        self.source = Surface(raw)
        self.blocks = [Block(self.source,*tile) for tile in tiles()]
        seam_samples(self.blocks)

    def pack(self):
        payload = bytearray()
        for b in self.blocks:
            # Row differences keep Gzip effective even among the river folds.
            delta = np.diff(b.y.astype(np.int32),axis=1,prepend=0)
            assert np.max(np.abs(delta))<32768
            payload.extend(delta.astype('<i2').view('u1').reshape(-1,2).T.tobytes())
            payload.extend(b.normal.reshape(-1,2).T.tobytes())
        return payload

    def floor(self,x,z):
        """Interpolate the exact two triangles drawn on the GPU, including seams."""
        x,z = np.broadcast_arrays(x,z)
        values = np.full(x.shape,np.nan)
        for b in self.blocks:
            sel = (x>=b.x)&(x<=b.x+b.size)&(z>=b.z)&(z<=b.z+b.size)
            if np.any(sel):
                values[sel] = b.sample(x[sel],z[sel])
        return values/32 + GROUND



class Mosaic:
    def __init__(self,raw,prefixes=None):
        self.groups = []
        for prefix in prefixes or ['city',*TILES]:
            scl = Raster(raw/f'{prefix}-SCL.npz')
            rgba = [Raster(raw/f'{prefix}-{key}.npz') for key in ('B04','B03','B02','B08')]
            # Mask cloud, cirrus, snow, shadow, saturation and unclassified pixels.
            # Replace masked samples BEFORE interpolation so their hues cannot bleed.
            good = np.isin(scl.pixels,[4,5,6])
            near = ndimage.distance_transform_edt(~good,return_distances=False,return_indices=True)
            for band in rgba:
                yy,xx = np.indices(band.pixels.shape,dtype=np.float32)
                yy,xx = band.t-(yy+.5)/band.dy,band.l+(xx+.5)/band.dx
                row,col = ((scl.t-yy)*scl.dy).astype(int),((xx-scl.l)*scl.dx).astype(int)
                row,col = row.clip(0,good.shape[0]-1),col.clip(0,good.shape[1]-1)
                bad = ~good[row,col]
                iy,ix = near[:,row[bad],col[bad]]
                band.pixels[bad] = band.sample(scl.l+(ix+.5)/scl.dx,scl.t-(iy+.5)/scl.dy,0)
                del xx,yy,row,col
            self.groups.append((scl,rgba))
        self.cover = [Raster(raw/f'{name}.npz') for name in ('woodland','cover-57','cover-54')]

        # WorldCover expresses categories, not optical edges. Keep categorical
        # IDs for tree selection. For albedo only, interpolate class support
        # at the registered 10/40 m resolution to avoid square field edges.
        self.weights = []
        for cover in self.cover:
            bands = []
            for key in (10,50,80):
                band = copy(cover)
                band.pixels = ndimage.gaussian_filter(np.uint8(cover.pixels==key)*255,.61)
                bands.append(band)
            self.weights.append(bands)

    def sample(self,x,z,soft=False):
        x,z = np.broadcast_arrays(x,z)
        lon,lat = geographic(x,z)
        cover = np.zeros(x.shape,np.uint8)
        if soft:
            probabilities = np.zeros((*x.shape,3),np.float32)
        for k,c in enumerate(self.cover):
            sel = c.inside(lon,lat)&(cover==0)
            if np.any(sel):
                cover[sel] = c.sample(lon[sel],lat[sel],0)
                if soft:
                    for i,band in enumerate(self.weights[k]):
                        probabilities[...,i][sel] = band.sample(lon[sel],lat[sel])/255
        data = np.zeros((*x.shape,4),np.float32)
        source = np.zeros(x.shape,np.uint8)
        filled = np.zeros(x.shape,bool)
        xy = {}
        for i,(scl,bands) in enumerate(self.groups):
            if i and not np.any((source==0)|filled):
                break
            if scl.crs not in xy:
                xy[scl.crs] = utm(scl.crs).transform(lon,lat)
            e,n = xy[scl.crs]
            sel = bands[0].inside(e,n)&((source==0)|filled)
            if not np.any(sel):
                continue
            valid = np.isin(scl.sample(e[sel],n[sel],0),[4,5,6])
            # COG STAC earthsearch:boa_offset_applied = true. No second offset.
            for channel,band in enumerate(bands):
                data[...,channel][sel] = band.sample(e[sel],n[sel])
            source[sel] = i+1
            filled[sel] = ~valid
        if soft:
            return data,cover,source,filled,probabilities
        return data,cover,source,filled

    def albedo(self,x,z):
        data,c,source,filled,support = self.sample(x,z,soft=True)
        valid = np.hypot(x,z)<=MAX_RADIUS
        assert np.all(source[valid]), 'Sentinel gap inside disk'
        r,g,b,nir = np.moveaxis(data,-1,0)
        ndvi = (nir-r)/np.maximum(nir+r,1)
        ndwi = (g-nir)/np.maximum(g+nir,1)
        trees,built,water = np.moveaxis(support,-1,0)
        water = np.maximum(water*(1-smooth(.16,.34,ndvi)),smooth(.12,.25,ndwi))
        trees *= smooth(.33,.57,ndvi)
        built *= 1-smooth(.38,.63,ndvi)
        # One reflectance curve across both UTM zones, anchored to the red soils,
        # crops and dark riparian woodland of the same R124 acquisition.
        rgb = np.sqrt(np.maximum(data[...,:3],0))*np.float32([4.25,4.7,4.36])
        rgb[...,0] += smooth(.45,.9,ndvi)*15
        rgb[...,1] += smooth(.4,.8,ndvi)*8
        rgb[...,2] -= smooth(.48,.84,ndvi)*3
        rgb *= 1-trees[...,None]*[.17,.12,.11]
        rgb += water[...,None]*([25,45,46]-rgb*.52)
        rgb += built[...,None]*([47,47,43]-rgb*.42)
        # Gradual collar to the local grass. Existing streets are baked separately.
        collar = core_edge(x,z)
        weight = smooth(0,14+3*np.cos(x*.046+z*.074),collar)[...,None]
        rgb = rgb*weight+(1-weight)*np.array([125,151,88])
        rgb[~valid] = [98,120,89]
        return np.clip(rgb,26,222).astype(np.uint8),c,ndvi,source,filled

# The two optical sectors cross level 5/6 tiles. Aligned multiples of 4608
# keep every boundary on the coarse grid. The parent owns the full perimeter,
# including linearly interpolated samples between its coarse vertices.
VALLEYS = [(7,0,3,1),(6,-7,3,2)]
VALLEY_SIZE = 4608
VALLEY_DIV = 128


class Valleys:
    def __init__(self,terrain):
        self.terrain = terrain
        self.blocks = []
        self.regions = []
        self.seam = []
        for col,row,cols,rows in VALLEYS:
            size = VALLEY_SIZE
            x,z = col*size,row*size
            w,h = cols*size,rows*size
            u,v = np.meshgrid(np.arange(cols*VALLEY_DIV+1)*36,np.arange(rows*VALLEY_DIV+1)*36)
            d = np.minimum.reduce([u,v,w-u,h-v])
            xx,zz = x+u,z+v
            y = terrain.source.y(xx,zz)
            edge = d<432
            prior = terrain.floor(xx[edge],zz[edge])
            blend = smooth(0,432,d[edge])
            y[edge] = prior + blend*(y[edge]-prior)
            self.regions.append([x,z,x+w,z+h])
            dz,dx = np.gradient(y,36)
            n = np.round(-np.stack([dx,dz],axis=-1).clip(-.99,.99)*127).astype(np.int8)
            for r in range(rows):
                for c in range(cols):
                    ndiv = VALLEY_DIV
                    region = np.s_[r*ndiv:(r+1)*ndiv+1,c*ndiv:(c+1)*ndiv+1]
                    heights = np.round((y[region]-GROUND)*256).astype(np.int32)
                    b = Block.valley(x+c*size,z+r*size,size,ndiv,heights,n[region])
                    self.blocks.append(b)
            # The parent has 1/32 m encoded heights and its largest edge
            # here spans eight subdivisions. Preserve all eighths exactly.
            line=(y[d==0]-GROUND)*256
            self.seam.extend(np.abs(line-np.rint(line))/256)
        assert max(self.seam)<1e-8
        self.source=terrain.source

    def floor(self,x,z):
        x,z = np.broadcast_arrays(x,z)
        result = self.terrain.floor(x,z)
        for b in self.blocks:
            sel=(x>=b.x)&(x<=b.x+b.size)&(z>=b.z)&(z<=b.z+b.size)
            if np.any(sel):
                result[sel]=b.sample(x[sel],z[sel])/256+GROUND
        return result

    def pack(self):
        raw=bytearray()
        for b in self.blocks:
            dz=np.diff(b.y,axis=1)
            assert np.max(np.abs(dz))<32768
            raw.extend(b.y[:,0].astype('<i4').tobytes())
            raw.extend(dz.astype('<i2').tobytes())
            raw.extend(b.normal.tobytes())
        return raw
