"""2.25 m urban obstruction grid and a botanical atlas of stable crown views."""
import numpy as np
from PIL import Image, ImageDraw

RADIUS = 2304
RES = 2048


def shelter(buildings,trees):
    # 1/2 m per value. Contains relative heights, not a baked light direction.
    im = Image.new('L',(RES,RES),0)
    pixel = RES/(2*RADIUS)
    draw = ImageDraw.Draw(im)
    for i in np.argsort(buildings.height):
        if max(abs(buildings.xy[i])) > RADIUS+100:
            continue
        points = np.asarray(buildings.geoms[i].exterior.coords)*pixel+RES/2-.5
        draw.polygon(points.round().astype(int).flatten().tolist(),min(255,round(buildings.height[i]*1.9)))
    height = np.array(im)
    for x,z,_,h,r,_ in trees:
        if max(abs(x),abs(z))>RADIUS+r:
            continue
        x,z=x*pixel+RES/2,z*pixel+RES/2
        r = max(r*pixel,.8)
        x0,x1 = max(0,int(x-r)),min(RES,int(x+r+1))
        z0,z1 = max(0,int(z-r)),min(RES,int(z+r+1))
        u,v = np.ogrid[z0:z1,x0:x1]
        d = 1-((u+.5-z)**2+(v+.5-x)**2)/(r*r)
        y = np.where(d>0,h*(.84+1.03*np.sqrt(np.maximum(0,d))),0)
        height[z0:z1,x0:x1] = np.maximum(height[z0:z1,x0:x1],y)
    return height.tobytes()


def canopy(i,top=False):
    # A fixed 3D whorl of branches viewed from its side or above. Encode
    # normal XY, diffuse occlusion/leaf tone and coverage. No billboarding.
    rng = np.random.default_rng(17398+i*47)
    side = 256
    atlas = np.zeros((side,side,4),np.uint8)
    atlas[:,:,:3] = [127,127,140]
    height = np.full((side,side),-10.)
    lobes = []
    for n in range(18):
        phase = n*2.39996+rng.uniform(-.28,.28)
        radius = np.sqrt((n+.1)/18)
        a = np.array([np.cos(phase)*radius,1-radius**1.25,np.sin(phase)*radius])
        a *= [.626,.67,.626]
        a[1] += rng.uniform(-.13,.13)-.07
        a[0] += a[1]*np.sin(i)*.24
        lobes.append((a,rng.uniform(.19,.35)))
    foliage = []
    for centre,r in lobes:
        for _ in range(32):
            axis = rng.normal(size=3)
            axis /= np.linalg.norm(axis)
            a = centre + r*axis*rng.uniform(.52,1.07)
            size = rng.uniform(.065,.152)
            foliage.append((a,size))
    for point,radius in foliage:
        x,y,z = point
        cx = (x*.456+.5)*side
        cy = ((z*.456 if top else .22-y*.775)+.5)*side
        depth = y if top else z
        r = max(1,radius*side*.45)
        x0,x1 = max(0,int(cx-r)),min(side,int(cx+r+1))
        y0,y1 = max(0,int(cy-r)),min(side,int(cy+r+1))
        if x0>=x1 or y0>=y1:
            continue
        patch = np.s_[y0:y1,x0:x1]
        u,v = np.ogrid[y0:y1,x0:x1]
        dx,dy = (v+.5-cx)/r,(u+.5-cy)/r
        d = 1-dx*dx-dy*dy
        tone = rng.uniform(.88,1.24)
        surface = depth+radius*np.sqrt(d.clip(0,1))
        mask = (d>rng.uniform(-.24,.32,d.shape))&(surface>height[patch])
        height[patch][mask] = surface[mask]
        nx = (x*.8+dx*.45)+0*dy
        ny = (z*.8+dy*.45 if top else (y-.18)*1.02-dy*.46)+0*dx
        tint = (153+62*y+25*d)*tone*rng.uniform(.68,1.1,d.shape)
        channels = np.stack([127+117*nx,127+117*ny,tint,np.full(d.shape,255)],axis=2)
        atlas[patch][mask]=np.clip(channels[mask],0,255).astype(np.uint8)
    # Bark connects the side view to the foundation.
    im = Image.fromarray(atlas)
    if not top:
        draw = ImageDraw.Draw(im)
        draw.polygon([(122,249),(136,249),(132,146),(125,146)],fill=(122,105,61,255))
        for n in range(4):
            draw.line((128,186+n*4,128+int((-1)**n*(38+n*5)),146),fill=(129,112,66,255),width=4)
    return im


def canopy_atlas():
    # Three side silhouettes and an overhead projection for each family.
    im = Image.new('RGBA',(1024,1024))
    for i in range(4):
        for row in range(4):
            im.paste(canopy(i+row*4 if row<3 else i,top=row==3),(256*i,256*row))
    return im
