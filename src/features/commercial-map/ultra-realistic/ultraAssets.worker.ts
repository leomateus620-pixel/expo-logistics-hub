import { unpack } from './decode';
import type { LandscapeManifest } from './package';

async function inflate(bytes: ArrayBuffer, expected: number) {
  const payload = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const result = await new Response(payload).arrayBuffer();
  if (result.byteLength !== expected) throw new Error('Tamanho inesperado');
  return result;
}

self.onmessage = async (event: MessageEvent<{ data: LandscapeManifest; height: ArrayBuffer; city: ArrayBuffer; shelter: ArrayBuffer }>) => {
  try {
    const { data, height, city } = event.data;
    const raw = await inflate(height, data.essential.terrain.unpacked);
    const volumes = await inflate(city, data.essential.city.unpacked);
    const tiles = unpack(data, raw, volumes);
    const shelter = await inflate(event.data.shelter, data.essential.shelter.unpacked);
    const transfer = tiles.flatMap(t => [t.terrain.buffer, t.buildings.buffer, t.foliage.buffer, t.district.buffer, t.civic.buffer, t.power.buffer]);
    self.postMessage({ tiles, shelter }, { transfer: [...transfer, shelter] });
  } catch {
    self.postMessage(null);
  }
};
