"""Compare native WebGL frames with private P3 references in sRGB, Lab D65.

Usage: dusk-metrics.py WORKDIR ADMIN.jpg STREET.jpg HIGHLIGHTS.jpg ORIGINAL_UI.jpg
For each version/quality pair WORKDIR contains the outputs of light-clock-review
in 'photo' mode. Only aggregates, never source images, can leave WORKDIR.
Requires Pillow with lcms, numpy, scipy, scikit-image.
"""
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms
from scipy.ndimage import gaussian_filter1d, map_coordinates
from skimage.color import deltaE_ciede2000, rgb2lab

ZONES = {
    'A': [(670,45), (505,220), (505,405), (505,480), (355,540), (355,610), (170,660), (355,860)],
    'B': [(660,220), (895,320), (895,480), (205,860), (205,895)],
    'highlights': [(670,45), (355,610), (355,710)],
    'C': [(505,50), (505,300), (505,400)],
}


def read_ref(file):
    image = Image.open(file)
    source = ImageCms.ImageCmsProfile(io.BytesIO(image.info['icc_profile']))
    assert 'Display P3' in ImageCms.getProfileName(source)
    converted = ImageCms.profileToProfile(image,source,ImageCms.createProfile('sRGB'),outputMode='RGB')
    return np.asarray(image), np.asarray(converted)


def median(view, x, y):
    return np.median(view[y-12:y+13, x-12:x+13], axis=(0,1))


def samples(image, key):
    # Convert each pixel before the median. The white point and observer
    # match between the phone and all browser outputs.
    out = []
    for x,y in ZONES[key]:
        window = image[y-12:y+13, x-12:x+13]
        lab = rgb2lab(window, illuminant='D65', observer='2')
        out.append({'x':x, 'y':y, 'rgb':np.uint8(median(image,x,y)).tobytes().hex(),
                    'lab':np.median(lab,axis=(0,1)).round(4).tolist()})
    return out


def comparison(image, key, reference):
    zones = samples(image, key)
    for a,b in zip(reference,zones):
        b['de00'] = float(deltaE_ciede2000(np.array(a['lab']),np.array(b['lab'])).round(3))
    return {'median':round(float(np.median([z['de00'] for z in zones])),3),'zones':zones}


def transitions(im):
    # Fixed scan strip across the wave above C1. Use rising red, blue, green
    # then falling green to locate the two main bands and the clear interval.
    rows = np.median(im[:900,345:640],axis=1)
    r,g,b = gaussian_filter1d(rows,5,axis=0).T
    results = []
    for match,start,end in [(r>232,230,455),(b>111,480,615),(g>174,565,700),(g<176,700,810)]:
        indices = np.flatnonzero(match[start:end])
        results.append(int(indices[0])+start if len(indices) and indices[0]>0 else None)
    # Peak yellow excess inside the low warm slit. Reject cool or dark
    # surfaces and smooth in X to suppress individual cables and branches.
    r,g,b = im[848:873].astype(float).transpose(2,0,1)
    energy = np.clip((r-200)/42.,0.,1.)*np.maximum(g-b,0.)
    peak = gaussian_filter1d(energy.mean(axis=0),18)
    return {'y':results,'x':int(peak.argmax()) if peak.max()>15 else None,
            'strength':round(float(peak.max()),2)}


def texture(im):
    area = im[305:610,345:620].astype(float)
    luma = area @ np.array([.2126,.7152,.0722])
    fine = luma - gaussian_filter1d(luma,3,axis=1)
    return {'red255Pct':round(float((area[...,0]==255).mean()*100),3),
            'redLevels':int(len(np.unique(area[...,0]))),
            'fineRms':round(float(np.sqrt(np.mean(fine**2))),3)}


def direction_matrix(frame):
    """Map a world direction to homogeneous pixel coordinates, ignoring translation."""
    w, h = frame['buffer']
    f = h / (2*np.tan(np.radians(frame['fov'])/2))
    # Native centred camera. Three serializes column-major and looks down -Z.
    assert frame['zoom'] == 1 and not (frame['offset'] or {}).get('enabled')
    matrix = np.array([[f, 0, -(w-1)/2], [0, -f, -(h-1)/2], [0, 0, -1.]])
    return matrix @ np.array(frame['world']).reshape(4, 4)[:3, :3]


def rays(source, destination, y, x):
    transform = direction_matrix(destination) @ np.linalg.inv(direction_matrix(source))
    u, v, w = transform @ np.array([x, y, np.ones(len(x))])
    return u/w, v/w


def angular_checks(folder):
    # Reproject the same rays through the captured world rotations. Only
    # compare the high sky, out of reach of poles, foliage and terrain.
    frames = {f['name']: f for f in json.loads((folder/'review.json').read_text())['frames']}
    result = {}
    for source, target in [('az-359','az-0'), ('az-360','az-0'), ('tele','wide')]:
        crop = np.array(Image.open(folder/(source+'.png')).convert('RGB'))
        view = np.array(Image.open(folder/(target+'.png')).convert('RGB'))
        y, x = np.indices((int(len(crop)*.23), crop.shape[1])).reshape(2, -1)
        u, v = rays(frames[source], frames[target], y, x)
        ok = (u>=1) & (u<view.shape[1]-1) & (v>=1) & (v<view.shape[0]-1)
        sample = np.array([map_coordinates(channel.astype(float), [v[ok], u[ok]], order=1)
                           for channel in view.transpose(2, 0, 1)]).T
        error = np.abs(sample-crop[y[ok], x[ok]])
        result[source+'-'+target] = {
            'pixels': int(ok.sum()), 'meanAbsRGB': round(float(error.mean()), 4),
            'p95AbsRGB': round(float(np.percentile(error, 95)), 4),
        }
    return result


def pixel_error(reference, sky, visible, masks, key, frames):
    # Deliberately separate the requested zone score from an all-pixel check
    # across the source mask. Include wires and foliage only in the frame test.
    valid = masks[key]
    delta = deltaE_ciede2000(rgb2lab(reference[valid]), rgb2lab(sky[valid]))

    def stats(values):
        return {'pixels': len(values), 'median': round(float(np.median(values)), 3),
                'p95': round(float(np.percentile(values, 95)), 3),
                'above10Pct': round(float((values > 10).mean()*100), 3)}

    result = {'all': stats(delta), 'unobstructed': stats(delta[visible[valid]])}
    if key == 'B':
        u, v = rays(frames['B'], frames['A'], *np.where(valid))
        common = map_coordinates(masks['A'], [v, u], order=0, cval=False)
        result.update(alsoInA=stats(delta[common]), streetOnly=stats(delta[~common]))
    return result


def compare(folder, key, reference, photos, masks, frames):
    w,h = (1125,1553) if key=='C' else (1152,1536)
    def load(suffix):
        im=Image.open(folder/(key+suffix+'.png')).convert('RGB')
        return np.asarray(im if im.size==(w,h) else im.resize((w,h),Image.Resampling.LANCZOS))
    sky = load('-sky')
    scene = load('')
    # A second render hides foreground meshes. Count compositing, depth
    # boundaries, AA and bloom with the occluders for a conservative mask.
    mask = np.abs(scene.astype('int16')-sky).max(axis=2)<=3
    Image.fromarray(np.uint8(mask)*255).save(folder/(key+'-mask.png'))
    Image.fromarray(np.uint8(~mask)*255).save(folder/(key+'-occluders.png'))
    result = {'sky':comparison(sky,key,reference),'frame':comparison(scene,key,reference),
              'coverage':[round(float(mask[y-12:y+13,x-12:x+13].mean()),4) for x,y in ZONES[key]]}
    if key=='A':
        for name,im in [('sky',sky),('frame',scene)]:
            result[name].update(bands=transitions(im),texture=texture(im))
    if key=='C':
        last = np.where(mask,np.arange(h)[:,None],0).max(axis=0)
        result['horizonY'] = int(np.median(last))
    elif masks and folder.name in ('ultra', 'fallback-ultra'):
        result['pixelError'] = pixel_error(photos[key], sky, mask, masks, key, frames)
    return result


def report(root, refs):
    reference = {}
    photos = {}
    masks = {}
    for key,file in zip(ZONES,refs,strict=True):
        p3,rgb = read_ref(file)
        if key in ('A','B') and (root/'fotos').is_dir():
            photos[key] = rgb
            masks[key] = np.array(Image.open(root/'fotos'/f'{key}-mask.png')) > 0
        zones = samples(rgb,key)
        for zone in zones:
            zone['p3'] = np.uint8(median(p3,zone['x'],zone['y'])).tobytes().hex()
        reference[key] = {'zones':zones}
        if key=='A':
            reference[key].update(bands=transitions(rgb),texture=texture(rgb))
    output = {'reference':reference, 'renders':{}}
    print('A',reference['A']['bands'],reference['A']['texture'])
    for file in sorted(root.glob('*/*/review.json')):
        folder = file.parent
        if not (folder/'C-sky.png').exists():
            continue
        label = folder.relative_to(root).as_posix()
        frames = {f['name']:f for f in json.loads(file.read_text())['frames']}
        shots = {k:compare(folder,k,reference[k]['zones'],photos,masks,frames) for k in ['A','B','C']}
        output['renders'][label] = shots
        a = shots['A']
        print(label,'ΔE00 céu/quadro',a['sky']['median'],a['frame']['median'],
              a['frame']['bands'], 'horizonte C',shots['C']['horizonY'])
    panorama = root/'final'/'panorama'
    if (panorama/'review.json').exists():
        output['angles'] = angular_checks(panorama)
    (root/'cores.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    report(Path(sys.argv[1]),sys.argv[2:])
