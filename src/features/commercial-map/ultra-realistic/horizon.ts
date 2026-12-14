import { Matrix4, Vector3 } from 'three';
import { checked, type Crossing, type LandscapeManifest } from './package';
import type { Request } from './runtime';
import type { RiverLens } from './riverLens';
import './horizon.css';

const distance = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const km = (x: number, z: number) => `${distance.format(Math.hypot(x, z) / 1000)} km`;

function element<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className: string, text?: string) {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  parent.appendChild(el);
  return el;
}

function badge(parent: HTMLElement, country: 'AR' | 'BR') {
  const flag = element(parent, 'i', `horizon-flag is-${country}`);
  flag.setAttribute('aria-hidden', 'true');
}

interface Box {
  x: number;
  y: number;
  half: number;
  px: number;
  py: number;
  toX: number;
  toY: number;
}

// Each leader runs up from a fixed geodetic anchor to the nearest point
// along its caption's lower edge. Compare x only over their shared y span.
// This also catches a line cutting through an otherwise non-overlapping label.
function xAt(b: Box, y: number) {
  return b.toX+(y-b.toY)*(b.px-b.toX)/(b.py-b.toY);
}
function hitsLabel(line: Box, label: Box) {
  const min = Math.max(line.toY,label.y-16);
  const max = Math.min(line.py,label.y+16);
  if (min>max) return false;
  const a=xAt(line,min), b=xAt(line,max);
  return Math.max(a,b)>=label.x-label.half-2 && Math.min(a,b)<=label.x+label.half+2;
}

function fits(boxes: Box[], proposed: Box, important: boolean) {
  for (const b of boxes) {
    if (Math.abs(proposed.y-b.y)<=32 && Math.abs(proposed.x-b.x)<=proposed.half+b.half+10) return false;
    if (hitsLabel(b,proposed) || hitsLabel(proposed,b)) return false;
    const min = Math.max(b.toY,proposed.toY);
    const max = Math.min(b.py,proposed.py);
    if (min<max) {
      const a=xAt(b,min)-xAt(proposed,min), d=xAt(b,max)-xAt(proposed,max);
      // Opposite banks can be separated by less than one dot at this
      // projection. Allow the mandatory leaders to meet *inside* that dot.
      if (a*d<0 && !(important && Math.abs(d)<6)) return false;
      if (!important && Math.min(Math.abs(a),Math.abs(d))<5) return false;
    }
    if (!important && Math.hypot(b.px-proposed.px,b.py-proposed.py)<13) return false;
  }
  return true;
}

function marker(root: HTMLElement, name: string, x: number, y: number, z: number, rank: number, country?: 'BR'|'AR') {
  const node = element(root, 'div', 'horizon-pin');
  const line = element(root, 'i', 'horizon-line');
  const label = element(node, 'div', 'horizon-label');
  if (country) badge(label, country);
  else node.classList.add('is-river');
  element(label, 'strong', '', name);
  const meta = element(label, 'span', '', km(x,z));
  node.setAttribute('aria-label', `Direção de ${name}${country ? ', ' + (country === 'AR' ? 'Argentina' : 'Brasil') : ''}, ${meta.textContent} do parque`);
  return {
    node, label, line, meta, name, point: new Vector3(x,y,z),
    px: 0, py: 0, score: 0, rank, side: 0, half: 0, selected: false,
  };
}

type Pin = ReturnType<typeof marker>;

/**
 * A geodetic direction label is useful even if a valley is occulted. A dotted
 * leader projects the actual seat, not a claim that the building is visible.
 * The aerial key always identifies its separate scale and viewpoint.
 */
export function horizonGuide(req: Request, data: LandscapeManifest, lens: RiverLens) {
  const { session, signal, get } = req;
  const { cities, stations, aerial, top, left, step } = data.horizon;
  const parent = get().gl.domElement.parentElement!;
  const root = element(parent, 'section', 'park-horizon');
  root.setAttribute('aria-label', 'Direções e distâncias a partir do parque');
  const points = cities.map(c => marker(root,c.name,c.x,c.y,c.z,c.rank,c.country));
  const river = marker(root,'Rio Uruguai',0,0,0,4);
  river.meta.textContent = '70,0 km';
  const pins = [river, ...points];
  // One layout read at preparation, no DOM measurements during orbit.
  for (const pin of pins) pin.half = Math.ceil(pin.label.offsetWidth / 2) + 3;
  root.hidden = true;
  const key = element(root, 'figure', 'horizon-key');
  const imageArea = element(key, 'div', 'horizon-map');
  const aerialImage = element(imageArea, 'img', 'horizon-aerial');
  aerialImage.alt = '';
  const ar = element(imageArea, 'span', 'horizon-bank');
  badge(ar,'AR');
  element(ar,'strong','','Argentina');
  const br = element(imageArea, 'span', 'horizon-bank');
  badge(br,'BR');
  element(br,'strong','','Brasil');
  const ruler = element(imageArea,'span','horizon-ruler','1 km');
  const focusArea=element(key,'div','horizon-optics');
  focusArea.hidden=true;
  lens.attach(focusArea,element(focusArea,'span',''));
  const caption = element(key,'figcaption','');
  element(caption,'strong','','Rio Uruguai');
  const keyType = element(caption,'span','','Vista aérea');
  const reading = element(caption,'b','');
  key.hidden = true;

  let url = '';
  let keyReady = false;
  let requested = false;
  let lastSite: Crossing | undefined;
  let lastWidth = 0;
  let lastHeight = 0;
  let layoutWidth = 0;
  let layoutHeight = 0;
  const center = new Vector3();
  const m = new Matrix4();
  const priorView = new Matrix4();
  let ready = false;
  let priorTier = req.view().tier;
  const projected = new Vector3();
  const clip = new Matrix4();
  const candidates: Pin[] = [];
  const boxes: Box[] = [];
  const unsubscribe = session.store.subscribe((a,b) => {
    if (a.markers !== b.markers) {
      ready = false;
      if (req.view().presenting) get().invalidate();
    }
  });
  let focus: Pin | undefined;
  function orient(x: number, z: number, selected?: Pin, observation=false) {
    focus = selected;
    ready = false;
    // A low oblique view, constrained by the existing orbit and centered on
    // the park. The normal presets and module return still own the camera.
    const { width, height } = get().size;
    // A tall screen leaves room for the park between the skyline and
    // the inset. Keep it above the mobile dock on a short landscape screen.
    const portrait = width < 530 || width < height * .88;
    const pitch = portrait ? .218 : height < 475 ? .286 : observation ? .43 : .307;
    const shift = portrait ? -.024 : height < 475 ? -.237 : observation ? -.376 : -.24;
    session.orient?.([-x,Math.hypot(x,z)*Math.tan(pitch),-z],shift);
  }
  session.horizon = {
    directions: cities.map(({ name, country, x, z }) => {
      const [east,north] = data.axes.map(([a,b]) => x*a+z*b);
      const azimuth = (Math.atan2(east,north)*180/Math.PI+360)%360;
      return { name, country, azimuth, distance: km(x,z) };
    }),
    river(azimuth) {
      const site = stations.find(s => s[0] === azimuth);
      if (site) orient(site[1],site[3],undefined,azimuth===334 || azimuth===292);
    },
    city(index) {
      const place = cities[index];
      if (place) orient(place.x,place.z,points[index]);
    },
  };

  async function loadKey() {
    requested = true;
    try {
      const bytes = await checked(aerial,signal);
      signal.throwIfAborted();
      url = URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
      aerialImage.src = url;
      await aerialImage.decode();
      signal.throwIfAborted();
      if (aerialImage.naturalWidth !== aerial.pixels[0] || aerialImage.naturalHeight !== aerial.pixels[1]) {
        throw new Error('Recorte incompatível');
      }
    } catch {
      if (signal.aborted) return;
      // The actual bank names and directions are in the manifest. Keep
      // the optical view usable even when its separate aerial image fails.
      console.warn('Mapa • recorte aéreo do Rio Uruguai indisponível');
      aerialImage.hidden = ruler.hidden = true;
      imageArea.classList.add('is-schematic');
      keyType.textContent = 'Margens';
      element(ar,'small','','Margem oposta');
      element(br,'small','','Margem próxima');
    }
    keyReady = true;
    ready = false;
    if (req.view().presenting && !document.hidden) get().invalidate();
  }

  function updateKey(site: Crossing, width: number) {
    const height = get().size.height;
    if (site === lastSite && width === lastWidth && height === lastHeight) return;
    lastHeight = height;
    lastSite = site;
    lastWidth = width;
    const [azimuth,x,y,z,bx,by,ax,ay] = site;
    const r = Math.hypot(x,z);
    const factor = width<380 || get().size.height<470 ? .026 : width<530 ? .03 : .036;
    const a = x/r*factor;
    const b = z/r*factor;
    // Center the real border crossing and turn the ground plan so the far
    // shore lies above it. No imagery is captured from a third-party viewer.
    aerialImage.style.transform = `matrix(${a*step},${-b*step},${b*step},${a*step},${-a*(z-left)-b*(top-x)},${b*(z-left)-a*(top-x)})`;
    ar.style.transform = `translate(-50%,-50%) translate(${ax*factor}px,${ay*factor}px)`;
    br.style.transform = `translate(-50%,-50%) translate(${bx*factor}px,${by*factor}px)`;
    ruler.style.width = `${1000*factor}px`;
    reading.textContent = `${azimuth}° · ${km(x,z)}`;
    river.point.set(x,y,z);
    river.meta.textContent = km(x,z);
    river.node.setAttribute('aria-label', `Rio Uruguai, ${reading.textContent} do parque`);
  }

  function project(point: Vector3, width: number, height: number) {
    projected.copy(point).applyMatrix4(m);
    if (projected.z >= 0) return false;
    projected.applyMatrix4(clip);
    projected.x = (projected.x+1)*width/2;
    projected.y = (1-projected.y)*height/2;
    // A nearby seat projects below the distant skyline, especially after
    // the user flattens an optically shifted view from the river preset.
    const maxY = point.lengthSq()<1e8 ? (width>=1000 ? .69 : .61) : .545;
    return projected.x>12 && projected.x<width-12 && projected.y>30 && projected.y<height*maxY;
  }

  function crossing(width: number,height: number) {
    let best = width*.345;
    let nearest: Crossing | undefined;
    for (const station of stations) {
      const [azimuth,x,y,z] = station;
      center.set(x,y,z);
      if (!project(center,width,height)) continue;
      const delta = Math.abs(projected.x-width*.5);
      if (delta < .05) return station;
      const weight = delta - (lastSite===station ? 12 : 0)
        - (azimuth===328 || azimuth===286 ? 36 : 0);
      if (weight<best) {
        nearest = station;
        best = weight;
      }
    }
    return nearest;
  }

  function offer(pin: Pin,width: number,height: number) {
    if (!project(pin.point,width,height)) return;
    pin.px = projected.x;
    pin.py = projected.y;
    // Centering any geographic point eventually wins against a larger town.
    const offset = Math.abs(pin.px-width/2);
    const pair = pin.rank === 3 && offset < width * .16;
    const focused = focus === pin && offset < 36;
    // Two seats may be just a few pixels apart. At the exact bearing even
    // small localities win a slot. At the two suggested crossings give the
    // settlements on both banks priority, also on a portrait screen.
    const crossingPair = pair && (lastSite?.[0] === 328 || lastSite?.[0] === 286)
      && Math.abs(river.px-width/2)<5;
    pin.score = pin === river ? -1000 : focused ? -900 : offset < .7 ? -850 : crossingPair ? -750
      : offset - pin.rank*15 - (pin.selected ? 14 : 0)
        - (offset < 1 ? 510 : offset < 3 ? 315 : offset < 13 ? 155 : 0) - (pair ? 175 : 0);
    candidates.push(pin);
  }

  function place(pin: Pin,width: number,height: number) {
    const { px, py, half } = pin;
    const compact = width<530 || height<475;
    const inset = compact ? 5 : 16;
    const margin = height<475 ? 70 : 90;
    const side = pin.side || (px<width*.5 ? -1 : 1);
    const minX = half+inset, maxX = width-half-inset;
    const clampX = (x: number) => Math.min(maxX,Math.max(minX,x));
    const centerX = clampX(compact && pin.rank===3 && Math.abs(px-width/2)<width*.16
      ? width/2 + side*(half+10) : px);
    const heightStep = height<475 ? 31 : 50;
    const preferred = Math.max(margin,py-heightStep);
    const priority = pin.score<=-300;
    const slots = new Set<number>([centerX]);
    for (const b of boxes) {
      if (Math.abs(b.x-px)>b.half+half+78) continue;
      const gap = b.half + half + (compact ? 14 : 16);
      for (const sign of [side,-side]) {
        const x=clampX(b.x+sign*gap);
        if (priority || Math.abs(x-px)<=(compact ? 146 : 224)) slots.add(x);
      }
    }
    if (priority) {
      slots.add(clampX(centerX+side*(half+28)));
      slots.add(clampX(centerX-side*(half+28)));
    }
    let best:Box|undefined;
    let cost=Infinity;
    // Distant seats can project just above a nearer river pin. In that
    // case a shorter diagonal clears the text before entering its row.
    const rows = compact ? [0] : priority ? [0, -21, 37, 74] : [0, 37, 74];
    for (const shift of rows) {
      const y=preferred-shift;
      if (y<margin || y>py-17) continue;
      for (const labelX of slots) {
        const dx=labelX-px;
        const toX=labelX-Math.max(13-half,Math.min(half-13,dx));
        const box={x:labelX,y,half,px,py,toX,toY:y+11};
        const penalty=Math.abs(shift)*1.32+Math.abs(dx)*.36+Math.abs(toX-px)*.49+(side*dx<0?(pin.side?97:9):0);
        if (penalty>=cost || !fits(boxes,box,priority)) continue;
        best=box;
        cost=penalty;
      }
    }
    if (!best) return;
    const { x,y,toX,toY }=best;
    const dx=toX-px,dy=toY-py;
    pin.node.style.transform = `translate3d(${px}px,${py}px,0)`;
    pin.line.style.transform = `translate3d(${px}px,${py}px,0) rotate(${Math.atan2(dy,dx)}rad)`;
    pin.line.style.width = `${Math.hypot(dx,dy)}px`;
    pin.label.style.transform = `translate(-50%,-50%) translate(${x-px}px,${y-py}px)`;
    pin.node.classList.toggle('is-focus',focus===pin && Math.abs(px-width*.5)<36);
    pin.selected = true;
    boxes.push(best);
  }

  return {
    update(exterior: boolean) {
      const { camera, size:{width,height} } = get();
      if (!exterior || !session.store.getState().markers || camera.position.y < data.scale*90) {
        lens.aim();
        if (!exterior) focus = undefined;
        if (!root.hidden) root.hidden = true;
        ready = false;
        return;
      }
      camera.updateMatrixWorld();
      if (ready && priorTier === req.view().tier && priorView.equals(camera.matrixWorldInverse) && clip.equals(camera.projectionMatrix)
        && layoutWidth === width && layoutHeight === height) return;
      priorTier = req.view().tier;
      priorView.copy(camera.matrixWorldInverse);
      if ((width !== layoutWidth || height !== layoutHeight || river.half < 10) && !root.hidden) {
        for (const pin of pins) {
          const measured = pin.label.offsetWidth;
          if (measured) pin.half = Math.ceil(measured / 2) + 3;
        }
      }
      layoutWidth = width;
      layoutHeight = height;
      ready = true;
      m.copy(camera.matrixWorldInverse).scale(center.setScalar(data.scale));
      clip.copy(camera.projectionMatrix);
      // Keep the chart out of the commercial work area on low oblique
      // views, even if the nominal river direction is on the screen.
      const site = camera.position.y >= data.scale * 385 ? crossing(width,height) : undefined;
      candidates.length = boxes.length = 0;
      if (site) {
        updateKey(site,width);
        offer(river,width,height);
        if (!requested) void loadKey();
      }
      if (key.hidden !== (!site || !keyReady)) key.hidden = !site || !keyReady;
      lens.aim(keyReady ? site?.[0] : undefined);
      points.forEach(pin => offer(pin,width,height));
      pins.forEach(pin => { pin.selected = false; pin.side = 0; });
      const banks = candidates.filter(pin => pin.rank===3 && Math.abs(pin.px-width*.5)<width*.12);
      if (site && banks.length === 2) {
        banks.sort((a,b) => a.px-b.px);
        banks[0].side = -1;
        banks[1].side = 1;
      }
      candidates.sort((a,b) => a.score-b.score);
      const compact = width<530 || height<475;
      const max = compact ? 2 : width<1000 ? 4 : 6;
      if (site && compact) {
        // In short viewports the inset carries the river's name. Reserve
        // the horizon for the two settlements and the crossing dot.
        river.selected = true;
        river.node.style.transform = `translate3d(${river.px}px,${river.py}px,0)`;
        river.label.hidden = true;
      } else if (river.label.hidden) river.label.hidden = false;
      for (const pin of candidates) {
        if (pin === river && compact && site) continue;
        if (boxes.length>=max) break;
        place(pin,width,height);
      }
      for (const pin of pins) {
        if (pin.node.hidden === pin.selected) pin.node.hidden = !pin.selected;
        const showLine = pin.selected && !pin.label.hidden;
        if (pin.line.hidden === showLine) pin.line.hidden = !showLine;
      }
      if (root.hidden !== (!boxes.length && key.hidden)) root.hidden = !boxes.length && key.hidden;
    },
    dispose() {
      unsubscribe();
      session.horizon = undefined;
      aerialImage.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      root.remove();
    },
  };
}
