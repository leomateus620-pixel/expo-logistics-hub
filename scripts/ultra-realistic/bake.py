"""Offline scene compiler. Only content-addressed derivatives go under public/."""
from zopfli.gzip import compress
import hashlib
import io
import json
from pathlib import Path
import argparse

import numpy as np
import resvg_py
from PIL import Image, ImageDraw, ImageFilter

from geo import AXES, GROUND, ORIGIN, SCALE
from publish import DEFAULT
from terrain import ATLAS, MAX_RADIUS, RADII, Mosaic, Terrain, Valleys, tiles
from urban import Buildings, Roads, pack_city, vegetation
from materials import charts
from horizon import horizon
from register import Detail
from infrastructure import Civic
from riparian import bake_banks, STEP, START
from shelter import canopy_atlas, shelter

RESAMPLE = Image.Resampling.LANCZOS
MARGIN = 8


def write(out,name,ext,data):
    digest = hashlib.sha256(data).hexdigest()
    file = f'{name}.{digest[:16]}.{ext}'
    (out/file).write_bytes(data)
    return dict(file=file,bytes=len(data),sha256=digest)


def encoded(out,name,img,quality):
    b = io.BytesIO()
    img.save(b,format='WEBP',method=5,quality=quality)
    return {**write(out,name,'webp',b.getvalue()),'pixels':list(img.size)}


def packed(out,name,raw):
    return {**write(out,name,'bin',compress(bytes(raw),numiterations=7)),'unpacked':len(raw)}


def paint(mosaic,roads,buildings,trees,civic,ox,oz,width,resolution,pan=None):
    step = width/resolution
    axis = (np.arange(resolution)+.5)*step
    colors = []
    for line in range(0,resolution,96):
        x,z = np.meshgrid(ox+axis,oz+axis[line:line+96])
        rgb,_,ndvi,_,_ = mosaic.albedo(x,z)
        if pan is not None:
            rgb = pan.combine(x,z,rgb,ndvi)
        colors.append(rgb)
    im = Image.fromarray(np.vstack(colors))
    civic.paint(im,ox,oz,width)
    roads.paint(im,ox,oz,width)
    buildings.paint(im,ox,oz,width)
    if step<12:
        mask = Image.new('L',im.size,0)
        draw = ImageDraw.Draw(mask)
        x,z = trees[:,:2].T
        keep = (x>=ox-50)&(x<ox+width+50)&(z>=oz-50)&(z<oz+width+50)
        for x,z,_,_,r,_ in trees[keep]:
            draw.ellipse(((x-r-ox)/step,(z-r-oz)/step,(x+r-ox)/step,(z+r-oz)/step),125)
        im.paste((32,36,23),(0,0,*im.size),mask.filter(ImageFilter.GaussianBlur(max(.7,2.8/step))))
    return im


def atlas(scene,river_mask):
    texture = Image.new('RGB',(2048,2048),'#626d4b')
    for i,(left,top,total) in enumerate(ATLAS):
        radius = RADII[i]
        size = total-2*MARGIN
        k = 2 if i<=3 else 1
        print(f'L{i} ±{radius} m', flush=True)
        extent = radius*total/size
        rgb = paint(*scene,-extent,-extent,extent*2,total*k)
        texture.paste(rgb.resize((total,total),RESAMPLE),(left,top))
    texture.paste(river_mask,(512,1536))
    return texture


def detail(scene,out,pan):
    regions = []
    for level,row,col,x,z,size in tiles():
        if level>2:
            break
        # Adjacent images sample the same geodetic positions through an 8 px gutter.
        k = 512
        pad = size*MARGIN/(k-2*MARGIN)
        rgb = paint(*scene,x-pad,z-pad,size+2*pad,k*2,pan)
        tile = rgb.resize((k,k),RESAMPLE)
        # Alpha carries a signed metric code, never transparency.
        tile.putalpha(scene[1].field(x-pad,z-pad,size+2*pad,k))
        info = encoded(out,f'sector-{level}-{row}-{col}',tile,90)
        regions.append(dict(level=level,row=row,col=col,**info))
    return regions


def artwork(raw):
    # Original artwork for a documented painted wall, not the original mural.
    # The upper-left of a regular three.js plane uses v=1. Store rows in UV order.
    svg = Path(__file__).with_name('colheita.svg')
    panel = Image.open(io.BytesIO(resvg_py.svg_to_bytes(svg_path=str(svg)))).convert('RGB')
    plaster = Image.open(raw/'plastered_wall-Diffuse').convert('L').resize(panel.size)
    texture = np.asarray(plaster,dtype=np.float32)
    gain = np.clip(.37+.63*texture/texture.mean(),.79,1.12)
    rgb = np.array(panel)*gain[...,None]
    return Image.fromarray(np.clip(rgb[::-1],0,255).astype(np.uint8))


def emit(raw,out,evidence):
    out.mkdir(exist_ok=True,parents=True)
    evidence.mkdir(exist_ok=True,parents=True)
    terrain = Terrain(raw)
    mosaic = Mosaic(raw)
    roads = Roads(raw)
    buildings = Buildings(raw,terrain,mosaic,roads)
    trees,stands = vegetation(raw,terrain,mosaic,roads,buildings)
    civic = Civic(raw,terrain,roads)
    pan = Detail(raw,evidence)
    buildings.summary['photometry'] = pan.roof_tones(buildings)
    scene = mosaic,roads,buildings,trees,civic
    sectors,city = pack_city(buildings,trees,civic)
    directions,river_mask,aerial = horizon(raw,terrain,evidence)
    directions['aerial'] = encoded(out,'uruguai',aerial,82)
    valleys = Valleys(terrain)
    directions['valleys'] = {**packed(out,'valleys',valleys.pack()),'bounds':valleys.regions}
    optical,stems,areas = bake_banks(raw,valleys)
    directions['optics'] = {**encoded(out,'optics',optical,87),'start':START,'step':STEP}
    directions['banks'] = {**packed(out,'riparian',stems),'areas':areas}
    diffuse,surface,sources = charts(raw)
    summary = dict(buildings=buildings.summary,roads=roads.summary,canopies=len(trees),stands=stands,civic=civic.summary)
    print(summary, flush=True)
    print("Compiling canopy and obstruction grid",flush=True)
    essential = dict(terrain=packed(out,'terrain',terrain.pack()),city=packed(out,'city',city),
                     shelter=packed(out,'shelter',shelter(buildings,trees)),canopy=encoded(out,'crown',canopy_atlas(),82),
                     albedo=encoded(out,'land',atlas(scene,river_mask),87),
                     diffuse=encoded(out,'surfaces',diffuse,86),surface=encoded(out,'normal-roughness',surface,91),
                     mural=encoded(out,'colheita',artwork(raw),88))
    print('Core bytes',sum(a['bytes'] for a in essential.values()),flush=True)
    refinements = detail(scene,out,pan)
    manifest = dict(version=6,source='2026-11-18.0',origin=ORIGIN,axes=AXES.tolist(),
                    ellipsoidM=terrain.source.ellipsoidal,egm2008M=terrain.source.reference,
                    scale=SCALE,ground=GROUND,extentM=70000,fadeEndM=MAX_RADIUS,divisions=[b.n for b in terrain.blocks],
                    levels=RADII,atlas=ATLAS,gutter=MARGIN,sectors=sectors,summary=summary,
                    essential=essential,refinements=refinements,horizon=directions)
    package = json.dumps(manifest,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
    info = write(out,'manifest','json',package)
    (evidence/'samples.json').write_text(json.dumps(sources,indent=2)+'\n')
    print(info)


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('raw', type=Path)
    cli.add_argument('stage', type=Path)
    cli.add_argument('evidence', type=Path)
    args = cli.parse_args()
    if args.stage.resolve() == DEFAULT.resolve() or (args.stage.exists() and any(args.stage.iterdir())):
        cli.error('Choose an empty staging folder outside public/. Then run publish.py.')
    emit(args.raw, args.stage, args.evidence)
