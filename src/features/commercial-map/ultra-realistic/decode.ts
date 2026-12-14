import { decodeDistrict, DISTRICT_STRIDE } from './district';
import type { LandscapeManifest, TileData } from './package';

// Undo the per-tile byte shuffle into reusable storage. The first six
// columns use modulo-256 differences, including the high bytes. Neither the
// input nor the user's shared map data is mutated.
export function records(source: Uint8Array, start: number, count: number, stride: number, target: Uint8Array) {
  if (start + count * stride > source.length || count * stride > target.length) throw new Error('Bloco truncado');
  for (let b = 0; b < stride; b++) {
    let value = 0;
    for (let i = 0, p = b; i < count; i++, p += stride) {
      const v = source[start++];
      value = b < 6 ? (value + v) & 255 : v;
      target[p] = value;
    }
  }
}

// No THREE objects in the worker. Transfer the typed arrays once, ready for
// interleaved attributes. All geographic transformations happened offline.
export function unpack(data: LandscapeManifest, raw: ArrayBuffer, city: ArrayBuffer): TileData[] {
  const { levels, ground, sectors } = data;
  const result: TileData[] = [];
  const input = new Uint8Array(city);
  const scratch = new Uint8Array(Math.max(...sectors.map(s => Math.max(s[4] * 20, s[5] * 12))));
  const packed = new DataView(scratch.buffer);
  const detail = new DataView(city);
  let view = packed;
  let offset = 0;
  let end = 0;
  const signed = (p: number) => view.getInt16(p, true);
  const length = (p: number) => view.getUint16(p, true) / 32;
  const unit = (p: number) => view.getUint8(p) / 255;

  for (let level = 0; level < levels.length; level++) {
    const size = levels[level] / 2;
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      if (level && row > 0 && row < 3 && col > 0 && col < 3) continue;
      const x = (col - 1.5) * size;
      const z = (row - 1.5) * size;
      const n = data.divisions[result.length];
      if (n !== 32 && n !== 64 && n !== 128) throw new Error('Subdivisão incompatível');
      const count = (n + 1) ** 2;
      const terrain = new Float32Array(count * 8);
      const heights = new Uint8Array(raw, offset, count * 2);
      const normals = new Int8Array(raw, offset + count * 2, count * 2);
      offset += count * 4;
      let height = 0;
      for (let i = 0; i < count; i++) {
        const u = (i % (n + 1)) / n;
        const v = Math.floor(i / (n + 1)) / n;
        const k = i * 8;
        terrain[k] = (u - .5) * size;
        const delta = (heights[i] | heights[i + count] << 8) << 16 >> 16;
        height = u === 0 ? delta : height + delta;
        terrain[k + 1] = height / 32 + ground;
        terrain[k + 2] = (v - .5) * size;
        terrain[k + 3] = normals[i] / 127;
        terrain[k + 4] = 1;
        terrain[k + 5] = normals[i + count] / 127;
        terrain[k + 6] = u;
        terrain[k + 7] = v;
      }
      const sector = sectors.find(([l, r, c]) => l === level && r === row && c === col);
      const [, , , start, roofs, trees] = sector ?? [level, row, col, end, 0, 0];
      if (start !== end) throw new Error('Ordem dos blocos');
      const buildings = new Float32Array(roofs * 13);
      const foliage = new Float32Array(trees * 8);
      const step = size / 65534;
      view = packed;
      records(input, end, roofs, 20, scratch);
      for (let i = 0, a = 0, p = 0; i < roofs; i++, a += 13, p += 20) {
        buildings[a] = signed(p) * step;
        buildings[a + 1] = signed(p + 4) / 16;
        buildings[a + 2] = signed(p + 2) * step;
        buildings[a + 3] = view.getUint16(p + 12, true) * Math.PI / 65535;
        buildings[a + 4] = length(p + 6);
        buildings[a + 5] = length(p + 8);
        buildings[a + 6] = length(p + 10);
        buildings[a + 7] = view.getUint8(p + 18) / 16;
        buildings[a + 8] = unit(p + 14);
        buildings[a + 9] = unit(p + 15);
        buildings[a + 10] = unit(p + 16);
        buildings[a + 11] = view.getUint8(p + 17);
        buildings[a + 12] = view.getUint8(p + 19) / 8;
      }
      end += roofs * 20;
      records(input, end, trees, 12, scratch);
      for (let i = 0, a = 0, p = 0; i < trees; i++, a += 8, p += 12) {
        foliage[a] = signed(p) * step;
        foliage[a + 1] = signed(p + 4) / 16;
        foliage[a + 2] = signed(p + 2) * step;
        foliage[a + 3] = unit(p + 10);
        foliage[a + 4] = length(p + 6);
        foliage[a + 5] = length(p + 8);
        foliage[a + 6] = view.getUint8(p + 11);
        foliage[a + 7] = 0;
      }
      end += trees * 12;
      view = detail;
      // The closest 16 blocks retain the actual footprint and split gable,
      // including concave wings. No overlapping oriented boxes in this band.
      let district = new Float32Array(0);
      if (level === 0 && roofs) {
        const chunk = decodeDistrict(detail,end,buildings,x,z);
        district = chunk.data;
        end = chunk.end;
      }
      // The last two streams are pre-baked civic and power silhouettes.
      // Reuse the district lighting program and its interleaved layout.
      function structures(count:number) {
        if (count%3 || count<0 || end+count*9>city.byteLength) throw new Error('Infraestrutura incompleta');
        const step = 1/Math.min(32,32768/size);
        const result = new Float32Array(count*DISTRICT_STRIDE);
        for (let k=0,a=0;k<count;k++,a+=DISTRICT_STRIDE,end+=9) {
          result[a] = signed(end)*step;
          result[a+1] = signed(end+2)/32;
          result[a+2] = signed(end+4)*step;
          result[a+5] = 5;
          result[a+7] = unit(end+6);
          result[a+8] = unit(end+7);
          result[a+9] = unit(end+8);
        }
        return result;
      }
      const civic = structures(sector?.[10] ?? 0);
      const power = structures(sector?.[11] ?? 0);
      result.push({ x, z, size, level, row, col, divisions:n, terrain, buildings, foliage, district, civic, power });
    }
  }
  if (offset !== raw.byteLength || end !== city.byteLength) throw new Error('Cobertura incompleta');
  return result;
}
