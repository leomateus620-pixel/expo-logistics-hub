"""Bake optical data from private Display P3 measurements. No source images in public/.
Usage: python dusk-field.py ADMIN.jpg STREET.jpg WORK_DIRECTORY OUTPUT.webp
Requires Pillow (LittleCMS), numpy and opencv-python-headless.
"""
import io
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageCms

POSES = json.loads(Path(__file__).with_name("dusk-poses.json").read_text())
AXIS = 23.365
WIDTH, HEIGHT = 1536, 896
# A conservative sky interior. Never infer atmosphere from a silhouette, logo or lamp.
# Multiple disconnected clear intervals under the trees are useful at low elevation.
PATCHES = {
    "A": [
        [(359, 0), (1004, 0), (948, 122), (858, 190), (824, 265), (789, 307),
         (745, 330), (729, 385), (753, 423), (691, 488), (681, 508), (650, 509),
         (631, 562), (684, 589), (717, 638), (742, 695), (822, 721), (861, 738),
         (863, 788), (750, 837), (732, 878), (540, 829), (470, 820),
         (500, 775), (450, 730), (372, 696), (319, 661), (269, 627), (198, 616),
         (162, 649), (108, 612), (0, 625), (0, 415), (110, 394), (167, 365),
         (222, 322), (265, 263), (305, 225), (315, 177), (342, 135), (349, 56)],
        [(285, 890), (324, 860), (342, 849), (387, 848), (410, 864), (386, 873), (321, 890)],
        [(136, 624), (186, 622), (175, 648), (170, 665), (153, 656)],
        [(258, 863), (267, 850), (289, 850), (315, 853), (260, 883)],
        [(115, 890), (151, 889), (162, 914), (115, 920)],
        [(493, 802), (615, 807), (610, 838), (495, 832), (423, 849), (432, 837)],
    ],
    "B": [
        [(588, 0), (1151, 0), (1151, 450), (1051, 470), (954, 526), (797, 571),
         (757, 584), (755, 678), (668, 681), (641, 654), (561, 592), (510, 570),
         (394, 547), (203, 528), (263, 467), (384, 424), (499, 432), (520, 365),
         (646, 325), (661, 250), (589, 237), (577, 149), (608, 90)],
        [(0, 565), (151, 559), (327, 565), (516, 582), (571, 611), (493, 669),
         (371, 733), (287, 765), (239, 746), (253, 706), (141, 634), (0, 580)],
        [(199, 772), (257, 770), (386, 787), (399, 842), (386, 879), (261, 880),
         (242, 908), (132, 912), (134, 865), (190, 806)],
        [(260, 747), (347, 744), (450, 703), (603, 690), (615, 725), (569, 810),
         (554, 837), (433, 842), (361, 766)],
    ],
}
# Pole heads, suspension hardware, lamps, supply lines and diagonal service drops.
EXCLUSIONS = {
    "A": [
        (15, [(976, 0), (902, 208), (794, 482), (736, 640), (687, 763), (663, 820)]),
        (13, [(428, 714), (667, 742), (848, 765)]),
        (14, [(425, 730), (651, 761), (897, 799)]),
        (8, [(402, 758), (650, 781), (869, 805)]),
        (8, [(411, 831), (641, 821), (811, 796)]),
        (34, [(647, 731), (646, 852)]), (12, [(712, 791), (712, 899)]),
        (17, [(650, 840), (680, 802), (695, 798)]), (8, [(430, 808), (443, 885)]),
        (10, [(374, 841), (386, 841), (412, 856), (426, 870)]), (9, [(718, 862), (773, 857)]),
        (6, [(274, 848), (484, 839), (645, 821)]),
    ],
    "B": [
        (9, [(595, 305), (820, 324), (969, 335), (1152, 339)]),
        (15, [(904, 392), (1152, 197)]), (13, [(905, 409), (1152, 218)]),
        (15, [(904, 420), (1152, 240)]), (47, [(908, 372), (908, 423)]),
        (43, [(734, 500), (736, 778)]), (25, [(731, 507), (680, 512), (688, 549), (733, 552)]),
        (13, [(616, 578), (705, 507), (909, 389)]), (16, [(597, 610), (699, 525), (915, 407)]),
        (12, [(621, 619), (695, 541), (913, 422)]),
        (45, [(539, 557), (590, 575)]), (19, [(587, 568), (662, 614), (721, 678)]),
        (12, [(10, 581), (383, 611), (760, 636), (991, 552), (1152, 471)]),
        (15, [(130, 653), (455, 670), (671, 695)]), (16, [(240, 754), (640, 777)]),
        (9, [(237, 832), (481, 818), (572, 773)]), (23, [(303, 743), (305, 914)]),
        (21, [(406, 710), (410, 909)]), (25, [(228, 795), (230, 925)]),
        (22, [(219, 790), (235, 792)]), (17, [(177, 834), (177, 931)]),
        (23, [(149, 878), (149, 928)]),
        (14, [(364, 655), (364, 693)]), (12, [(452, 655), (452, 696)]),
        (24, [(478, 679), (510, 698), (539, 699)]),
        (11, [(199, 678), (354, 685), (476, 701), (548, 713)]),
        (13, [(236, 809), (315, 796), (433, 786), (589, 775)]),
        (14, [(260, 767), (406, 692), (548, 631)]),
        (12, [(398, 715), (533, 677), (576, 618)]),
        (15, [(440, 826), (560, 774), (644, 705)]),
        (19, [(287, 743), (335, 766)]),
    ],
}


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def read(file):
    im = Image.open(file)
    profile = ImageCms.ImageCmsProfile(io.BytesIO(im.info["icc_profile"]))
    if im.size != (1152, 1536) or "Display P3" not in ImageCms.getProfileName(profile):
        raise ValueError("Expected original 1152x1536 Display P3 input")
    return im, np.array(ImageCms.profileToProfile(im, profile, ImageCms.createProfile("sRGB"), outputMode="RGB"))


def extract(file, key, work):
    im, rgb = read(file)
    accept = np.zeros(rgb.shape[:2], np.uint8)
    for p in PATCHES[key]:
        cv2.fillPoly(accept, [np.int32(p)], 255)
    for width, line in EXCLUSIONS[key]:
        cv2.polylines(accept, [np.int32(line)], False, 0, width)
    # Remove narrow dark remnants and their JPEG ringing. Use all three channels
    # so a saturated horizon is never taken for foliage based on blue alone.
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    dark = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, np.ones((7, 7), np.uint8))
    lower = np.arange(len(gray))[:,None] > (688 if key == "A" else 537)
    reject = (dark > np.where(lower, 17, 43)) | (rgb[..., 0] < 110) | (gray < 85)
    accept[cv2.dilate(reject.astype('uint8'), np.ones((5, 5), np.uint8)) > 0] = 0
    # Suppress isolated pixels between the insulators. A one-pixel
    # remnant would be stretched across a much larger reconstructed gap.
    clean = cv2.morphologyEx(accept, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    accept[lower[:,0]] = clean[lower[:,0]]
    Image.fromarray(accept).save(work / f"{key}-mask.png")
    Image.fromarray(255-accept).save(work / f"{key}-occluders.png")
    # RGB is already developed. Roll the P3 shoulder into the display gamut,
    # keeping detail that the clipped ICC rendition would turn into a plateau.
    c = rgb.astype('float32')/255
    red = np.asarray(im)[..., 0].astype('float32')/255
    c[..., 0] -= smooth(.92, 1., c[..., 0])*(.006+.105*(1.-red))
    return c, accept.astype('float32')/255


def reproject(rgb, mask, key, az, el):
    p = POSES[key]
    pitch = np.radians(p['pitch'])
    dx = np.radians(az-p['yaw'])
    y = np.tan(np.radians(el))
    forward = np.cos(dx)*np.cos(pitch)+y*np.sin(pitch)
    focal = 768/np.tan(np.radians(p['fov'])*.5)
    u = 575.5+focal*np.sin(dx)/forward
    v = 767.5-focal*(y*np.cos(pitch)-np.cos(dx)*np.sin(pitch))/forward

    def sample(data):
        return cv2.remap(data, u.astype('float32'), v.astype('float32'), cv2.INTER_LINEAR)
    return sample(rgb*mask[..., None]), sample(mask)


def reconstruct(data, weight):
    # Normalized anisotropic convolution in angular space. A narrow gap uses
    # its immediate neighbours. A large one uses only the broad layer trend.
    filled = data.copy()
    confidence = weight.copy()
    for r in (4, 12, 25, 52, 112, 230, 550):
        size = (int(r*2+1), int(r*.224)*2+1 if r < 48 else 21)
        def box(a):
            return cv2.blur(cv2.blur(a,size),size) if r < 116 else cv2.boxFilter(a, -1, size, borderType=cv2.BORDER_REPLICATE)
        w = box(weight)
        value = box(data) / np.maximum(w, .00001)[..., None]
        extra = (1-confidence)*smooth(.005, .24, w)
        filled += extra[..., None]*value
        confidence += extra
    return filled/np.maximum(confidence, .001)[..., None], confidence


def optical(c):
    # Invert the project's single ACES display transform (0.93 exposure).
    # Only an estimate of scene light, since the phone's own curve is unknown.
    rgb = np.where(c < .04045, c/12.92, ((c+.055)/1.055)**2.4)
    out = np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]])
    inp = np.array([[.59719,.35458,.04823],[.076,.90834,.01566],[.0284,.13383,.83777]])
    t = rgb @ np.linalg.inv(out.T)
    a, b, d = 1-.983729*t, .0245786-.432951*t, -.000090537-.238081*t
    l = (-b+np.sqrt(np.maximum(0,b*b-4*a*d)))/(2*a)
    r, g, blue = np.moveaxis(np.maximum(.001, (l @ np.linalg.inv(inp.T))*(.6/.93)), -1, 0)
    # Differential optical thickness by reddening, incident light on the
    # underside, short-wave fill relative to transmitted light. No RGB albedo.
    return np.clip(np.stack((np.log(1.5*r/g)/4.4, np.sqrt(r/5.), np.sqrt(blue/g)/1.65), -1), 0, 1)


def underbank(az, el, x, y, noise):
    """Infer low cloud from the clear intervals between wires, in degrees."""
    # The gaps narrow towards the horizon. Orient and warp two banks
    # independently so that the finest threads shear across the lower mass.
    swell = .15*np.sin(.11*az+.37*el) + .12*noise(9,11)
    level = el + swell + .16*noise(15,41) + .067*noise(54,133)
    def stratum(width, height, slope):
        sx = x + noise(15,26)*5 + noise(95,160)*.92
        sy = y + 20*(swell + slope*(az-AXIS) + .087*noise(21,42) + .045*noise(79,130))
        def octave(n):
            samples = noise(width*n, height*n)
            return cv2.remap(samples, sx, sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        return octave(1) + .55*octave(2) + .29*octave(4) + .16*noise(286,574)
    puffs = stratum(29,107,-.016)
    threads = stratum(34,223,.048)
    bands = stratum(9,144,.008)
    west = smooth(2,18,az)
    core = np.exp(-((az-AXIS)/5.7)**2)
    orange = np.exp(-((az-AXIS)/15.)**2)
    warm = np.stack([.993-.035*(1-orange), .411+.049*orange+.091*core, .204-.076*core],-1)
    warm += (.049*(2.55-el)+.015*noise(12,21))[...,None]*[.01,.76,.21]
    red = np.stack([.989+.005*threads, .354+.047*(5.5-el), .12+.024*(el-5.2)],-1)
    clear = red + (warm-red)*west[...,None]
    # Differential light reaches the underside of each bank. Estimated
    # optical coverage and its gradient determine two different colours.
    mass = smooth(.16,1.42,puffs*.53+bands*.83+threads*.21)
    rim = np.maximum(0, mass-np.roll(mass,-2,axis=0))
    thin = smooth(.35,1.64,threads+.4*puffs)
    clear += ((.34*rim-.13*mass+.052*thin)*(.73+.27*orange))[...,None]*[.24,1,.74]
    clear += (.012*threads+.009*bands)[...,None]*[.4,1,.72]
    shadow = np.array([.828,.53,.512])-(1-west)[...,None]*[.032,.162,.136]
    shadow += (.045*puffs+.022*threads+.043*bands)[...,None]*[.91,1.,.87]
    shadow += (rim*.114)[...,None]*[1.,.55,.24]
    # The shelf slopes down towards the roof of C1. Three clear intervals
    # at 3, 4.6 and 6 degrees constrain its mauve shadow and pale rim.
    wing = smooth(23.3,30.1,az+.58*puffs)*(1-smooth(42,56,az))
    shallow = 1-smooth(3.,4.45,level)
    strip = np.exp(-((level-.08*threads-4.61)/.47)**2)
    shadow += wing[...,None]*([.014,.08,.043] +
        strip[...,None]*[.088,.145,.083] + shallow[...,None]*[.071,-.064,-.063])
    base = level-.18*puffs-.097*threads-2.55*(1-west)+1.18*wing
    low = clear+(shadow-clear)*smooth(3.03,4.36,base)[...,None]
    fringe = smooth(4.6,6.6,base-1.18*wing)*smooth(-.18,1.54,bands+.57*threads)
    low += fringe[...,None]*[.132,.225,.186]
    return low, level-.85*(1-west)


def bake(admin, street, work, target):
    work.mkdir(parents=True, exist_ok=True)
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH].astype('float32')
    az = AXIS + 80*((x+.5)/WIDTH-.5)
    # Extra angular samples near the low shelf, where C crops in tightly.
    # The shader uses the inverse of h = -2 + 20 v (1+v).
    v = 1-(y+.5)/HEIGHT
    el = -2+20*v*(1+v)
    rng = np.random.default_rng(202812)
    def noise(w,h):
        return cv2.resize(rng.standard_normal((h,w)).astype('float32'),(WIDTH,HEIGHT),interpolation=cv2.INTER_CUBIC)
    ripple = .20*noise(16,18) + .085*noise(34,67) + .04*noise(53,155)
    # The street exposure informs only the unseen flank and its narrow low
    # streaks. No averaging of exposures or assumption of a common time.
    for key, file in (('A',admin),('B',street)):
        src, mask = extract(file, key, work)
        rgb, direct = reproject(src,mask,key,az,el)
        layer, weight = reconstruct(rgb,direct)
        if key == 'A':
            confidence = direct
            main, main_weight = layer, weight
        else:
            flank = layer
    # Break up large unseen areas along the local stratum, without reflections
    # or repeating a panorama. Advance the bank towards the red street horizon.
    # Two oblique cloud fronts cross above the street. Trace their curling
    # margins in angles. Use a separate seed so the lower banks stay fixed.
    flow = np.random.default_rng(2714)
    def shear(cols, rows):
        a = flow.standard_normal((rows,cols)).astype('float32')
        return cv2.resize(a,(WIDTH,HEIGHT),interpolation=cv2.INTER_CUBIC)
    wave = el + .16*np.sin(.42*az) + .107*shear(13,25) + .061*shear(31,56)
    j = y-(wave-el)*HEIGHT/(20+40*v)
    def wind(cols, rows):
        return cv2.remap(shear(cols,rows), x, j, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    wisps = .72*wind(14,63) + .46*wind(35,118) + .28*wind(55,240) + .16*wind(141,438)
    front = 7.27 + 13.5*smooth(17.62,26.8,wave+.67*ripple)
    front += 8.35*(1-smooth(9.8,18.4,wave+.57*wisps))
    # Lacunae between the strands are an extension of the cream break.
    edge = az + 1.73*wisps + .88*ripple
    flank_mix = 1-smooth(front-3.5,front+2.1,edge)
    flank_mix *= 1-smooth(.06,.72,cv2.GaussianBlur(confidence,(0,0),19))
    flank_mix *= 1-smooth(29.9,32.6,el+ripple)
    side = flank_mix * cv2.GaussianBlur(smooth(.08,.9,weight),(0,0),20)
    sky = main+(flank-main)*side[...,None]*smooth(.005,.16,weight[...,None])
    trustworthy = main_weight*(1-side)+weight*side
    # Beyond observed elevations only bounded trends feed the analytic fade.
    band = np.array([[.98,.33,.13],[1,.56,.23],[.97,.68,.54],[.85,.58,.61],
                     [.74,.47,.54],[.64,.48,.58],[.53,.45,.57]],'float32')
    trend = np.stack([np.interp(el,[-2,2,6,13,24,33,38],channel) for channel in band.T],-1)
    supply = smooth(.025,.34,trustworthy)*cv2.GaussianBlur(smooth(.18,.93,trustworthy),(0,0),12)
    sky = sky*supply[...,None]+trend*(1-supply[...,None])
    gap = 1-cv2.GaussianBlur(np.maximum(confidence, direct*side),(0,0),4)
    sky = cv2.remap(sky,x,y+gap*(.52*ripple+.082*wisps)*HEIGHT/(20+40*v),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    low, level = underbank(az,el,x,y,noise)
    # Keep a soft transition at thin, discontinuous masks on the wire horizon.
    blend = smooth(5.25,8.6,level)
    lower_detail = cv2.GaussianBlur(confidence,(0,0),12)*smooth(2,4,el)*.48
    far_red = cv2.GaussianBlur(direct*side,(0,0),12)*smooth(4.2,8.1,el)
    nearby = cv2.GaussianBlur(np.maximum(confidence,direct*side),(0,0),32,4)
    ridge = .46*smooth(.008,.22,nearby)*smooth(2.3,3.8,el)
    blend += (1-blend)*np.maximum(np.maximum(lower_detail,far_red),ridge)
    sky = low+(sky-low)*blend[...,None]
    # Where the tree crown obscures the top bank, continue the texture
    # on a sloping, turbulent sheet. A second exposure may constrain colour
    # here, but carries no evidence for a precise silhouette.
    veil = noise(46, 89) + .6*noise(111, 171) + .32*noise(214, 309) + .15*noise(376, 530)
    warp = 6*noise(24, 25) + 2*noise(70, 84)
    veil = cv2.remap(veil, x+warp, y+1.75*warp+5*noise(16, 35), cv2.INTER_CUBIC,
                     borderMode=cv2.BORDER_REFLECT)
    missing = 1-cv2.GaussianBlur(np.maximum(confidence,direct*side),(0,0),9)
    veil *= smooth(9,22,el)*missing
    sky += (gap*(.014*noise(45,105)+.009*noise(123,325)))[...,None]
    sky += veil[..., None]*[.026, .016, .014]
    # Confidence refers to observed pixels, excluding any inpainting.
    confidence *= (1-side)*supply*blend
    Image.fromarray(np.uint8(direct*side*supply*blend*255)).save(work/'confidence-flank.png')
    Image.fromarray(np.uint8(confidence*255)).save(work/'confidence.png')
    data = optical(sky.clip(0,1))
    # Quantize the optical quantities before lossless packing. YUV chroma
    # subsampling is inappropriate for these three independent scalar fields.
    levels = np.array([95, 95, 63])
    quant = np.rint(np.rint(data*levels)*255/levels).astype('uint8')
    Image.fromarray(quant).save(target,format='WEBP',lossless=True,method=6)
    decoded = np.asarray(Image.open(target))
    assert np.array_equal(quant,decoded)
    print('bytes',target.stat().st_size,'max errors',abs(data-decoded/255).max(axis=(0,1)),
          'A observed degrees',[(float(np.min(v[confidence>.99])),float(np.max(v[confidence>.99]))) for v in (az,el)])


if __name__ == '__main__':
    bake(*map(Path,sys.argv[1:]))
