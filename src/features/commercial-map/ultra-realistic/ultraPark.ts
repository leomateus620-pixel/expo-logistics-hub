import { DataTexture, LinearFilter, RedFormat, Texture } from 'three';
import { preparePrograms } from './prepare';
import { commercialMapDiagnosticsEnabled } from '../utils/performanceDiagnostics';
import { bitmap, checked, decodeTerrain, readPackage, type LandscapeManifest } from './package';
import { buildRegion } from './region';
import { nearShadow } from './nearShadow';
import { regionalLight } from './regionalLight';
import { checkDevice, estimateBytes, transferFence, upload, type Surfaces } from './textures';
import { horizonGuide } from './horizon';
import { nearGrass } from './woodland';
import { groveDetail } from './grove';
import { rides } from './rides';
import { architecture } from './architecture';
import { parkFinishes } from './finishes';
import type { Request, UltraRuntime } from './runtime';

export { HorizonTools } from './HorizonTools';

export function createUltraPark(request: Request): UltraRuntime {
  const { signal, get, view, fail, report } = request;
  const { gl, scene } = get();
  const canvas = gl.domElement;
  const context = gl.getContext();
  const waits = new Set<() => void>();
  const cleanup: (() => void)[] = [];
  const images = new Map<keyof Surfaces, ImageBitmap>();
  const live = new Set<Texture>();
  const presenting = () => view().presenting && !document.hidden;
  let update: (() => void) | undefined;
  let frameId = 0;
  let textureBytes = 0;
  let disposed = false;
  const started = performance.now();

  function schedule() {
    if (signal.aborted || !presenting()) return;
    if (waits.size && !frameId) {
      frameId = requestAnimationFrame(() => {
        frameId = 0;
        if (!presenting()) return;
        const callbacks = [...waits];
        waits.clear();
        callbacks.forEach(cb => cb());
      });
    }
  }

  function resume() {
    if (signal.aborted || !presenting()) return;
    schedule();
    if (update) get().invalidate();
  }

  async function nextFrame() {
    signal.throwIfAborted();
    await new Promise<void>(resolve => { waits.add(resolve); schedule(); });
    signal.throwIfAborted();
    if (context.isContextLost()) throw new Error('Contexto indisponível');
  }

  signal.addEventListener('abort', () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frameId);
    waits.forEach(cb => cb());
    waits.clear();
    update = undefined;
    cleanup.reverse().forEach(fn => fn());
    images.forEach(i => i.close());
    live.forEach(t => t.dispose());
    images.clear();
    live.clear();
    delete canvas.dataset.ultraState;
    delete canvas.dataset.ultraMetrics;
    if (!context.isContextLost()) {
      gl.shadowMap.needsUpdate = true;
      if (presenting()) get().invalidate();
    }
  }, { once: true });
  document.addEventListener('visibilitychange', resume, { signal });

  async function resources(data: LandscapeManifest, textures: Surfaces) {
    const { essential } = data;
    async function decode(key: keyof Surfaces) {
      // Lower tiers retain all sectors. Reduce decoded atlas resolution
      // (including mip storage) rather than changing the canvas DPR.
      const { tier } = view();
      const half = tier === 'LOW' || (tier === 'MEDIUM' && key !== 'albedo');
      const image = await bitmap(essential[key], signal, half);
      if (signal.aborted) image.close();
      else images.set(key, image);
    }
    // Three requests at most. Start the larger stream first, overlap native
    // WebP decoding with one short-lived worker for geospatial buffers.
    const [decoded] = await Promise.all([
      Promise.all([
        checked(essential.city, signal),
        (async () => {
          const terrain = await checked(essential.terrain, signal);
          const shelter = await checked(essential.shelter, signal);
          await decode('mural');
          return { terrain, shelter };
        })(),
      ]).then(([city, { terrain, shelter }]) => decodeTerrain(data, terrain, city, shelter, signal)),
      (async () => {
        for (const key of ['albedo', 'diffuse', 'surface', 'canopy'] as const) await decode(key);
      })(),
    ]);
    await nextFrame();
    const relief = new DataTexture(new Uint8Array(decoded.shelter), 2048, 2048, RedFormat);
    relief.minFilter = relief.magFilter = LinearFilter;
    relief.needsUpdate = true;
    live.add(relief);
    gl.initTexture(relief);
    textureBytes += decoded.shelter.byteLength;
    for (const [key, image] of images) {
      await nextFrame();
      textureBytes += estimateBytes(image.width, image.height);
      upload(gl, image, key === 'albedo' || key === 'diffuse' || key === 'mural', 4, textures[key]);
      images.delete(key);
    }
    const fence = transferFence(gl);
    try {
      while (!fence.ready()) await nextFrame();
      checkDevice(gl);
    } finally {
      fence.dispose();
    }
    return { tiles: decoded.tiles, relief };
  }

  async function park(textures: Surfaces, light: ReturnType<typeof regionalLight>) {
    await nextFrame();
    const sun = nearShadow(request);
    cleanup.push(sun.dispose);
    const finishes = parkFinishes(scene, textures, light, view, sun);
    cleanup.push(finishes.dispose);
    gl.initTexture(finishes.contact.texture);
    textureBytes += finishes.textureBytes;
    const detail = architecture(scene, light, finishes.lawn);
    cleanup.push(detail.dispose);
    await nextFrame();
    const ridesDetail = rides(scene);
    cleanup.push(ridesDetail.dispose);
    detail.group.add(ridesDetail.group);
    await nextFrame();
    const grass = nearGrass();
    cleanup.push(grass.dispose);
    detail.group.add(grass.group);
    await nextFrame();
    const atlas = view().leafAtlas;
    const grove = atlas ? groveDetail(request, atlas) : null;
    if (grove) {
      cleanup.push(grove.dispose);
      detail.group.add(grove.group);
    }
    const [readyForPath] = await Promise.all([
      preparePrograms(request,[finishes.warmup,detail.group],nextFrame),
      sun.proxy.children.length ? preparePrograms(request,[sun.proxy],nextFrame,sun.stage) : undefined,
    ]);
    return { finishes,detail,grass,grove,sun,ridesDetail,readyForPath };
  }

  async function prepare() {
    if (context.isContextLost()) { fail('context'); return; }
    if (!gl.capabilities.isWebGL2 || gl.capabilities.maxTextureSize < 2048 || !crypto.subtle
      || typeof createImageBitmap !== 'function' || typeof DecompressionStream !== 'function'
      || typeof Worker !== 'function') {
      fail('device');
      return;
    }
    canvas.dataset.ultraState = 'preparing';
    const manifest = await readPackage(signal);
    report({ phase: 'preparing', step: 'city' });
    // Local shaders use named samplers. Their layout is independent of the
    // arriving pixels, so the driver can link during the network transfer.
    // Nothing is mounted until every sampler contains its verified image.
    const light = regionalLight(scene);
    const textures = { diffuse:new Texture(), surface:new Texture(), albedo:new Texture(), canopy:new Texture(), mural:new Texture() };
    Object.values(textures).forEach(t => live.add(t));
    // Region and park have disjoint geometry. Submit the regional programs
    // as soon as their data is valid: waiting for every local driver pipeline
    // first would put two independent link queues on the critical path.
    const landscape = async () => {
      const { tiles,relief } = await resources(manifest,textures);
      await nextFrame();
      report({ phase: 'preparing', step: 'light' });
      const region = buildRegion(request, manifest, tiles, textures, light, relief, nextFrame);
      cleanup.push(region.dispose);
      const readyForRegion = await preparePrograms(request,[region.group],nextFrame);
      return { region,readyForRegion };
    };
    const [{ region,readyForRegion },{ finishes,detail,grass,grove,sun,ridesDetail,readyForPath }] =
      await Promise.all([landscape(), park(textures,light)]);
    if (!readyForPath() || !readyForRegion()) {
      await preparePrograms(request,[region.group,finishes.warmup,detail.group],nextFrame);
    }
    signal.throwIfAborted();
    const guide = horizonGuide(request, manifest, region.lens);
    cleanup.push(guide.dispose);
    let qualified = 0;
    region.group.visible = false;
    detail.group.visible = false;
    scene.add(region.group, detail.group, region.lens.group);
    update = () => {
      const { exterior, tier } = view();
      if (detail.group.visible !== exterior) gl.shadowMap.needsUpdate = true;
      detail.group.visible = exterior;
      detail.grade(exterior);
      ridesDetail.update(exterior,light.uniforms.ultraRain.value);
      region.group.visible = exterior;
      const changed = !!finishes.show(exterior);
      guide.update(exterior);
      if (!exterior) {
        region.suspend();
        return;
      }
      const { camera } = get();
      light.update(camera, tier);
      detail.update();
      grass.update(camera,tier === 'LOW' || tier === 'MEDIUM');
      grove?.update();
      sun.update(changed);
      region.update();
      if (!qualified) qualified = Math.round(performance.now() - started);
      if (commercialMapDiagnosticsEnabled) {
        canvas.dataset.ultraMetrics = JSON.stringify({ qualified, essentialTextureBytes: textureBytes, fittings: detail.count, windows:detail.windows, ...sun.stats(), ...grove?.stats(), ...region.stats() });
      }
    };
    resume();
  }

  function recover(error: unknown) {
    if (signal.aborted) return;
    if (commercialMapDiagnosticsEnabled) console.warn('Mapa • cenário regional indisponível', error);
    fail(context.isContextLost() ? 'context' : error instanceof RangeError ? 'device' : 'asset');
  }

  void prepare().catch(recover);
  return {
    resume,
    frame() {
      if (!update || signal.aborted || !presenting()) return;
      try { update(); } catch (error) { recover(error); }
    },
  };
}
