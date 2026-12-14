import {
  BufferAttribute, BufferGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBuffer, InterleavedBufferAttribute, Vector3,
} from 'three';
import { DISTRICT_STRIDE } from './district';
import type { TileData } from './package';

export function gridIndex(n: number) {
  const values = new Uint16Array(n * n * 6);
  for (let i = 0, p = 0; i < n; i++) for (let j = 0; j < n; j++, p += 6) {
    const a = i * (n + 1) + j;
    const b = a + n + 1;
    values.set([a, b, a + 1, a + 1, b, b + 1], p);
  }
  return new BufferAttribute(values, 1);
}

export function surface(tile: Pick<TileData, 'terrain'>, index: BufferAttribute) {
  const geometry = new BufferGeometry();
  const buffer = new InterleavedBuffer(tile.terrain, 8);
  geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute('normal', new InterleavedBufferAttribute(buffer, 3, 3));
  geometry.setAttribute('uv', new InterleavedBufferAttribute(buffer, 2, 6));
  geometry.setIndex(index);
  return geometry;
}

type Point = [number, number, number];

// The vertical coordinate labels the foundation, eave and ridge respectively.
// The shader resolves those three heights separately for each roof.
function roofTemplate() {
  const p: number[] = [];
  const n: number[] = [];
  function face(direction: Point, ...corners: Point[]) {
    const points = corners.map(v => new Vector3(...v));
    const a = points[1].clone().sub(points[0]);
    const b = points[2].clone().sub(points[0]);
    if (a.cross(b).dot(new Vector3(...direction)) < 0) corners.reverse();
    for (let i = 2; i < corners.length; i++) {
      p.push(...corners[0], ...corners[i-1], ...corners[i]);
      n.push(...direction, ...direction, ...direction);
    }
  }
  for (const s of [-1, 1]) {
    const half = s * .5;
    face([0, 0, s], [-.5,0,half], [.5,0,half], [.5,1,half], [-.5,1,half]);
    face([s, 0, 0], [half,0,-.5], [half,0,.5], [half,1,.5], [half,1,-.5]);
    face([s, 0, 0], [half,1,-.5], [half,1,.5], [half,2,0]);
    face([0, 1, s], [-.5,1,half], [.5,1,half], [.5,2,0], [-.5,2,0]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  return geometry;
}

export function districtGeometry(data: Float32Array) {
  const geometry = new BufferGeometry();
  const buffer = new InterleavedBuffer(data, DISTRICT_STRIDE);
  geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute('face', new InterleavedBufferAttribute(buffer, 4, 3));
  geometry.setAttribute('tint', new InterleavedBufferAttribute(buffer, 4, 7));
  geometry.setAttribute('span', new InterleavedBufferAttribute(buffer, 2, 11));
  return geometry;
}

// Three fixed vertical silhouettes and one overhead layer. Their bases rotate
// once from the geographical seed. They never turn to follow the camera.
function crownTemplate(domed: boolean) {
  const position: number[] = [], normal: number[] = [], uv: number[] = [];
  for (let i = 0; i < 4; i++) {
    // At the park edge a horizontal card cuts a hard shelf through each
    // crown. Bend it over the whorl and give it the same UVs from above.
    if (i===3 && domed) {
      const top = (x:number,z:number,y:number) => {
        position.push(x,y,z);
        normal.push(1,i,0);
        uv.push(x*.5+.5,z*.5+.5);
      };
      for (let j=0;j<8;j++) {
        top(-.057,.12,.883);
        for (const k of [j,j+1]) {
          const a = k*Math.PI*.25;
          const s = k%2 ? Math.SQRT2 : 1;
          top(Math.cos(a)*s,Math.sin(a)*s,k%2 ? .314 : .577);
        }
      }
      continue;
    }
    for (const k of [0, 1, 2, 2, 1, 3]) {
      const u = k % 2, v = Math.floor(k / 2);
      const x = u * 2 - 1;
      const a = i * Math.PI / 3;
      const c = Math.cos(a), s = Math.sin(a);
      if (i === 3) position.push(x, .72, v * 2 - 1);
      else position.push(c * x, 1 - v, s * x);
      normal.push(i===3 ? 1 : c, i, i===3 ? 0 : s);
      uv.push(u, v);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return geometry;
}

export function instanceTemplates() {
  const building = roofTemplate();
  const tree = crownTemplate(false);
  const near = crownTemplate(true);
  return function instances(data: Float32Array, buildings: boolean, close = false) {
    const template = buildings ? building : close ? near : tree;
    const geo = new InstancedBufferGeometry();
    const stride = buildings ? 13 : 8;
    const buffer = new InstancedInterleavedBuffer(data, stride);
    geo.setAttribute('position', template.attributes.position);
    geo.setAttribute('normal', template.attributes.normal);
    if (!buildings) geo.setAttribute('uv', template.attributes.uv);
    geo.setAttribute('place', new InterleavedBufferAttribute(buffer, 4, 0));
    geo.setAttribute('form', new InterleavedBufferAttribute(buffer, 4, 4));
    if (buildings) {
      geo.setAttribute('tint', new InterleavedBufferAttribute(buffer, 4, 8));
      geo.setAttribute('skirt', new InterleavedBufferAttribute(buffer, 1, 12));
    }
    geo.instanceCount = data.length / stride;
    return geo;
  };
}
