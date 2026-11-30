import type { MapClassification } from '../../types';
import { getPublicArea } from '../publicAreaRegistry';
import type { PublicLot } from '../publicMapTypes';

export const PARK_PATH = '/parque-completo';
export const sectorNames: Record<string, string> = {
  exporural: 'Exporural',
  'industria-comercio-servicos-externo': 'Indústria, Comércio e Serviços — área externa',
  'espaco-automovel': 'Espaço do Automóvel',
};
export const scopeName = (slug: string) => sectorNames[slug] ?? getPublicArea(slug)?.shortName ?? '';
export type Point = [number, number];
export interface ParkShape {
  id: string;
  code: string;
  scope?: string;
  kind: MapClassification;
  rings: Point[][];
  height?: number;
  elevation?: number;
  rotation?: number;
  parent?: string;
  roof?: string;
  label?: string;
  anchor?: Point;
  outline?: boolean;
  rural?: boolean;
  revised?: boolean;
}
export type ParkLot = PublicLot & { scope: string; cell?: string };
export type ParkManifest = { scopes: string[]; allowed: boolean; access: string; geometry: string; revision: string };

export class ParkUnavailable extends Error {}
const endpoint = import.meta.env.VITE_SUPABASE_URL;
const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// A park visit always uses the project's anonymous key, including on preview
// hosts where the same browser may also be signed into the management app.
async function request(path: string, body: object, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = window.setTimeout(abort, 20_000);
  try {
    const response = await fetch(endpoint + path, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { apikey: apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if ([401, 403, 404].includes(response.status)) throw new ParkUnavailable();
    if (!response.ok) throw new Error('PARK_NETWORK');
    return path.startsWith('/functions/') ? await response.blob() : await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
const rpc = (name: string, body: object, signal?: AbortSignal) =>
  request('/rest/v1/rpc/public_park_' + name, body, signal);

export async function getManifest(view: string | null, signal: AbortSignal): Promise<ParkManifest> {
  const data: ParkManifest = await rpc('manifest', { _view: view }, signal);
  return { ...data, scopes: data.scopes.filter((slug) => Boolean(getPublicArea(slug))) };
}
export const getGeometry = (view: string | null, signal: AbortSignal): Promise<ParkShape[]> =>
  rpc('geometry', { _view: view }, signal);

// Defaults for the dedicated list/sheet components. The list uses a link to
// the two official stages in the sheet and never receives price or infrastructure.
function present(lot: ParkLot): ParkLot {
  return {
    ...lot,
    buyerName: lot.buyerName ?? null,
    block: lot.block ?? null,
    lotNumber: lot.lotNumber ?? null,
    infrastructure: lot.infrastructure ?? [],
    pricing: lot.pricing ?? {
      resolutionStatus: 'SEM_REGRA',
      renovacaoPricePerSqm: null,
      renovacaoTotal: null,
      renovacaoRuleLabel: null,
      segundaPricePerSqm: null,
      segundaTotal: null,
      segundaRuleLabel: null,
    },
  };
}
export async function getLots(view: string | null, signal: AbortSignal): Promise<ParkLot[]> {
  const rows: ParkLot[] = await rpc('inventory', { _view: view }, signal);
  return rows.map(present);
}
export async function getDetail(scope: string, lot: string, signal: AbortSignal): Promise<ParkLot> {
  return present(await rpc('inventory', { _view: scope, _lot: lot }, signal));
}
export const getLogo = (scope: string, lot: string, signal: AbortSignal): Promise<Blob> =>
  request('/functions/v1/public-park-logo', { scope, lot }, signal);
export const trackPark = (view: string | null, event: 'visit' | 'list_ready' | 'map_ready' | 'detail') =>
  void rpc('track', { _view: view, _event: event }).catch(() => undefined);
