import { MANIFEST } from './package.generated';

export interface Asset {
  file: string;
  bytes: number;
  sha256: string;
}
export interface BitmapAsset extends Asset {
  pixels: [number, number];
}
export interface Detail extends BitmapAsset {
  level: number;
  row: number;
  col: number;
}
type Packed = Asset & { unpacked: number };

export interface CityDirection {
  name: string;
  country: 'BR' | 'AR';
  rank: number;
  x: number;
  y: number;
  z: number;
}

// Bearing, crossing (XYZ), then each inland label offset in the aerial plane.
export type Crossing = [number, number, number, number, number, number, number, number];

export interface LandscapeManifest {
  version: 6;
  summary: {
    canopies: number;
    stands: { placed: number }[];
    buildings: { count: number; trimmed: { clearanceM: number; overlapM2: number }[] };
  };
  scale: number;
  axes: [[number,number],[number,number]];
  ground: number;
  extentM: number;
  fadeEndM: number;
  divisions: number[];
  levels: number[];
  atlas: [number, number, number][];
  gutter: number;
  sectors: [number, number, number, number, number, number, ...number[]][];
  essential: {
    terrain: Packed;
    city: Packed;
    shelter: Packed;
    canopy: BitmapAsset;
    mural: BitmapAsset;
    albedo: BitmapAsset;
    diffuse: BitmapAsset;
    surface: BitmapAsset;
  };
  refinements: Detail[];
  horizon: {
    cities: CityDirection[];
    stations: Crossing[];
    top: number;
    left: number;
    step: number;
    aerial: BitmapAsset;
    optics: BitmapAsset & { start: number; step: number };
    banks: Packed & { areas: { angle: number; instances: number }[] };
    valleys: Packed & { bounds: [[number,number,number,number],[number,number,number,number]] };
  };
}

export const ROOT = '/maps/ultra-realistic/';
export async function checked(asset: Asset, signal: AbortSignal) {
  signal.throwIfAborted();
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel, { once:true });
  const deadline = setTimeout(cancel, 45000);
  let bytes: ArrayBuffer;
  try {
    const response = await fetch(ROOT + asset.file, { signal:request.signal, credentials: 'omit' });
    if (!response.ok) throw new Error('Indisponível ' + asset.file);
    bytes = await response.arrayBuffer();
  } finally {
    signal.removeEventListener('abort',cancel);
    clearTimeout(deadline);
  }
  if (bytes.byteLength !== asset.bytes) throw new Error('Tamanho inesperado ' + asset.file);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== asset.sha256) throw new Error('Integridade ' + asset.file);
  signal.throwIfAborted();
  return bytes;
}

export async function readPackage(signal: AbortSignal): Promise<LandscapeManifest> {
  const data: LandscapeManifest = JSON.parse(new TextDecoder().decode(await checked(MANIFEST, signal)));
  if (data.version !== 6 || data.divisions.length !== 88 || data.extentM !== 70000 || data.scale !== .15 || data.levels.length !== 7) {
    throw new Error('Versão de cenário incompatível');
  }
  return data;
}

export async function bitmap(asset: BitmapAsset, signal: AbortSignal, half = false) {
  const data = await checked(asset, signal);
  const width = asset.pixels[0] / (half ? 2 : 1), height = asset.pixels[1] / (half ? 2 : 1);
  const image = await createImageBitmap(new Blob([data], { type: 'image/webp' }), {
    colorSpaceConversion: 'none', premultiplyAlpha: 'none',
    ...(half ? { resizeWidth:width, resizeHeight:height, resizeQuality:'high' as const } : {}),
  });
  if (signal.aborted || image.width !== width || image.height !== height) {
    image.close();
    throw new Error('Imagem inválida ' + asset.file);
  }
  return image;
}

export function decodeTerrain(data: LandscapeManifest, height: ArrayBuffer, city: ArrayBuffer, shelter: ArrayBuffer, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<Decoded>((resolve, reject) => {
    const worker = new Worker(new URL('./ultraAssets.worker.ts', import.meta.url), { type: 'module' });
    const end = () => {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => { end(); reject(signal.reason); };
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = worker.onmessageerror = () => { end(); reject(new Error('Falha no processamento regional')); };
    worker.onmessage = ({ data: result }: MessageEvent<Decoded | null>) => {
      end();
      if (result) resolve(result);
      else reject(new Error('Bloco inválido'));
    };
    try {
      worker.postMessage({ data, height, city, shelter }, [height, city, shelter]);
    } catch (error) {
      end();
      reject(error);
    }
  });
}

export interface Decoded { tiles: TileData[]; shelter: ArrayBuffer }

export interface TileData {
  level: number;
  row: number;
  col: number;
  /** Centre and side in metres. All remaining coordinates are relative. */
  x: number;
  z: number;
  size: number;
  divisions: number;
  terrain: Float32Array;
  buildings: Float32Array;
  district: Float32Array;
  foliage: Float32Array;
  civic: Float32Array;
  power: Float32Array;
}
