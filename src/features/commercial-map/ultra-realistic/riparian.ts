import { Mesh, type ShaderMaterial } from 'three';
import { records } from './decode';
import { checked, type LandscapeManifest } from './package';
import { instanceTemplates } from './regionalGeometry';

// Same basis as the strip raster. Store the centre 14 km into the strip
// and send only positions relative to that centre in the GPU instance buffer.
export function decodeBanks(data: LandscapeManifest, input: Uint8Array, side: number) {
  const { banks, optics } = data.horizon;
  const { angle, instances } = banks.areas[side];
  const { axes } = data;
  const az = angle * Math.PI / 180;
  const u = Math.sin(az) * axes[0][0] + Math.cos(az) * axes[1][0];
  const v = Math.sin(az) * axes[0][1] + Math.cos(az) * axes[1][1];
  const offset = side === 0 ? 0 : banks.areas[0].instances * 8;
  if (input.byteLength !== banks.unpacked) throw new Error('Vegetação incompleta');
  const scratch = new Uint8Array(instances * 8);
  records(input, offset, instances, 8, scratch);
  const view = new DataView(scratch.buffer);
  const values = new Float32Array(instances * 8);
  const half = optics.pixels[1] * optics.step * .5;
  for (let i = 0; i < values.length; i += 8) {
    const along = view.getUint16(i, true) * .5 - half;
    const across = view.getInt16(i+2, true) / 16;
    values[i] = along*u - across*v;
    values[i+1] = view.getInt16(i+4, true) / 16;
    values[i+2] = along*v + across*u;
    values[i+3] = ((scratch[i] * 47 + scratch[i+2] * 31) & 255) / 255;
    values[i+4] = scratch[i+6] * .25;
    values[i+5] = scratch[i+7] * .125;
  }
  return { x:(optics.start + half)*u, z:(optics.start + half)*v, values };
}

export async function riparian(data: LandscapeManifest, signal: AbortSignal, material: ShaderMaterial, next: () => Promise<void>) {
  const { banks } = data.horizon;
  const buffer = await checked(banks, signal);
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const meshes: Mesh[] = [];
  const instances = instanceTemplates();
  const dispose = () => meshes.forEach(m => m.geometry.dispose());
  let storage = 0;
  try {
    for (let i = 0; i < banks.areas.length; i++) {
      await next();
      signal.throwIfAborted();
      const { x, z, values } = decodeBanks(data, bytes, i);
      const mesh = new Mesh(instances(values, false),material);
      mesh.raycast = () => undefined;
      mesh.frustumCulled = false;
      mesh.scale.setScalar(data.scale);
      mesh.position.set(x*data.scale,0,z*data.scale);
      mesh.updateMatrixWorld();
      mesh.matrixAutoUpdate = false;
      mesh.name = 'Mata ciliar • ' + banks.areas[i].angle + '°';
      storage += values.byteLength;
      meshes.push(mesh);
    }
    return { meshes, storage, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
