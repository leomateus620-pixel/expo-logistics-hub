import { markCommercialMapStage } from './performanceDiagnostics';
import { replaceEqualDeep } from '@tanstack/react-query';
import { HYDROLOGICAL_SUPPORT_CLASSIFICATIONS } from './hydrologicalInfrastructure';
import { hydrologyPreparationSteps, unpackHydrologyCoordinates, type HydrologyPreparationInput,
  type PackedHydrologyPreparation } from './hydrologyPreparation';

type Prepared = ReturnType<typeof unpackHydrologyCoordinates>;
interface Resource {
  input: HydrologyPreparationInput;
  promise: Promise<void>;
  controller: AbortController;
  owners: Set<object>;
  state: 'pending' | 'ready' | 'failed';
  value?: Prepared;
  error?: unknown;
}
const cache = new WeakMap<HydrologyPreparationInput['surfaces'], Resource>();
const ownerResources = new WeakMap<object, { input: HydrologyPreparationInput; resource: Resource }>();
const closedOwners = new WeakSet<object>();
const cancelledError = () => new DOMException('Hydrology preparation cancelled', 'AbortError');

function detachOwner(owner: object) {
  const resource = ownerResources.get(owner)?.resource;
  if (!resource) return;
  ownerResources.delete(owner);
  resource.owners.delete(owner);
  if (resource.state !== 'pending' || resource.owners.size) return;
  if (cache.get(resource.input.surfaces) === resource) cache.delete(resource.input.surfaces);
  resource.controller.abort();
}

/** A suspended child may never commit. The canvas owns its single current
 * preparation, including during retries and geometry changes. */
export function retainHydrologyPreparationOwner(owner: object) {
  closedOwners.delete(owner);
  return () => {
    closedOwners.add(owner);
    detachOwner(owner);
  };
}

function deferredFallback(input: HydrologyPreparationInput, signal: AbortSignal) {
  return new Promise<PackedHydrologyPreparation>((resolve, reject) => {
    if (signal.aborted) { reject(cancelledError()); return; }
    const steps = hydrologyPreparationSteps(input);
    const abort = () => { clearTimeout(timer); reject(cancelledError()); };
    const slice = () => {
      try {
        const deadline = performance.now() + 5;
        do {
          const result = steps.next();
          if (result.done) {
            signal.removeEventListener('abort', abort);
            resolve(result.value);
            return;
          }
        } while (performance.now() < deadline);
        timer = setTimeout(slice, 0);
      } catch (error) {
        signal.removeEventListener('abort', abort);
        reject(error);
      }
    };
    let timer = setTimeout(slice, 0);
    signal.addEventListener('abort', abort, { once: true });
  });
}

function prepareInWorker(input: HydrologyPreparationInput, signal: AbortSignal): Promise<PackedHydrologyPreparation> {
  if (signal.aborted) return Promise.reject(cancelledError());
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./hydrologyPreparation.worker.ts', import.meta.url), { type: 'module' });
    let finished = false;
    const finish = () => {
      if (finished) return false;
      finished = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      return true;
    };
    const abort = () => { if (finish()) reject(cancelledError()); };
    const timeout = setTimeout(() => {
      if (finish()) reject(new Error('Hydrology preparation worker timed out'));
    }, 30000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = (event: MessageEvent<PackedHydrologyPreparation>) => { if (finish()) resolve(event.data); };
    worker.onerror = (event) => { if (finish()) reject(new Error(event.message)); };
    try {
      // The worker receives geometry/classification, never commercial relations.
      worker.postMessage({ ...input, surfaces: input.surfaces.filter(surface => HYDROLOGICAL_SUPPORT_CLASSIFICATIONS.has(surface.classification)).map((surface) => ({
        id: surface.id, classification: surface.classification, geometry: surface.geometry,
      })) });
    } catch (error) { if (finish()) reject(error); }
  });
}

// React may retry an uncommitted scene with new array identities. Compare
// immutable inputs only on a cache miss, including the actual geometry when
// revisions are absent (legacy and local fixtures).
function sameHydrologyInput(previous: HydrologyPreparationInput, next: HydrologyPreparationInput) {
  if (previous.reducedGraphics !== next.reducedGraphics
    || replaceEqualDeep(previous.nodes, next.nodes) !== previous.nodes
    || replaceEqualDeep(previous.segments, next.segments) !== previous.segments) return false;
  if (previous.surfaces === next.surfaces) return true;
  const supports = (input: HydrologyPreparationInput) =>
    input.surfaces.filter(entity => HYDROLOGICAL_SUPPORT_CLASSIFICATIONS.has(entity.classification));
  const a = supports(previous), b = supports(next);
  return a.length === b.length && a.every((surface, i) => {
    const other = b[i];
    return surface === other || (surface.id === other.id && surface.classification === other.classification
      && replaceEqualDeep(surface.geometry, other.geometry) === surface.geometry);
  });
}

/** Suspense resource cached by the exact immutable inventory and quality. */
export function readPreparedHydrology(input: HydrologyPreparationInput, owner?: object): Prepared {
  if (owner && closedOwners.has(owner)) throw cancelledError();
  const previous = owner && ownerResources.get(owner);
  const cached = cache.get(input.surfaces);
  let resource: Resource | undefined;
  if (previous && sameHydrologyInput(previous.input, input)) resource = previous.resource;
  else if (cached && sameHydrologyInput(cached.input, input)) resource = cached;
  if (!resource) {
    const startedAt = performance.now();
    markCommercialMapStage('hydrology-cpu:start');
    resource = { input, promise: Promise.resolve(), controller: new AbortController(), owners: new Set(), state: 'pending' };
    const target = resource;
    const preparation = typeof Worker === 'undefined' ? deferredFallback(input, target.controller.signal)
      : prepareInWorker(input, target.controller.signal).catch((error) => {
        if (target.controller.signal.aborted) throw error;
        markCommercialMapStage('hydrology-worker-fallback');
        return deferredFallback(input, target.controller.signal);
      });
    target.promise = preparation.then((packed) => {
      if (target.controller.signal.aborted) return;
      target.value = unpackHydrologyCoordinates(input, packed);
      target.state = 'ready';
      markCommercialMapStage('hydrology-cpu:end', performance.now() - startedAt);
    }).catch((error) => {
      target.state = 'failed';
      target.error = error;
      if (!target.controller.signal.aborted) markCommercialMapStage('hydrology-cpu:end', performance.now() - startedAt, true);
    });
    cache.set(input.surfaces, target);
  }
  if (owner) {
    if (previous?.resource !== resource) {
      detachOwner(owner);
      resource.owners.add(owner);
    }
    ownerResources.set(owner, { input, resource });
  }
  if (resource.state === 'failed') throw resource.error;
  if (!resource.value) throw resource.promise;
  return resource.value;
}
