import { requestPublicMap } from '../publicMapRequest';
export { PublicMapUnavailable as ParkUnavailable } from '../publicMapRequest';
import type { MapClassification } from '../../types';
import { getPublicArea } from '../publicAreaRegistry';
import type { PublicLot } from '../publicMapTypes';

export const parkNumberOrder = new Intl.Collator('pt-BR', { numeric: true });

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
  cadGrid?: boolean;
  revised?: boolean;
}
export type ParkLot = PublicLot & { scope: string; cell?: string };
export type ParkLotDetail = ParkLot & { logoWebp?: string };
export type ParkManifest = { scopes: string[]; allowed: boolean; access: string; geometry: string; revision: string };

const rpc = (name: string, body: object, signal?: AbortSignal) =>
  requestPublicMap('/rest/v1/rpc/public_park_' + name, body, signal);

export const getParkPublicationStatus = (signal: AbortSignal): Promise<boolean> => rpc('is_published', {}, signal);

export async function getManifest(view: string | null, signal: AbortSignal): Promise<ParkManifest> {
  const data: ParkManifest = await rpc('manifest', { _view: view }, signal);
  return { ...data, scopes: data.scopes.filter((slug) => Boolean(getPublicArea(slug))) };
}
export const getGeometry = (view: string | null, signal: AbortSignal): Promise<ParkShape[]> =>
  rpc('geometry', { _view: view }, signal);

export const getLots = (view: string | null, signal: AbortSignal): Promise<ParkLot[]> =>
  rpc('inventory', { _view: view }, signal);
export const getDetail = (scope: string, lot: string, signal: AbortSignal): Promise<ParkLotDetail> =>
  rpc('lot', { _view: scope, _lot: lot }, signal);
export const resolveParkQr = (code: string, signal: AbortSignal): Promise<'active' | 'expired' | 'unavailable' | null> =>
  rpc('qr_resolve', { _code: code }, signal);
export const trackPark = (view: string | null, event: 'visit' | 'list_ready' | 'map_ready' | 'detail') =>
  void rpc('track', { _view: view, _event: event }).catch(() => undefined);
