import {
  Building2,
  CalendarRange,
  MapPinned,
  type LucideIcon,
} from 'lucide-react';
import {
  getCommissionModule,
  getModuleRoute,
  type CommissionModule,
} from '@/modules/commissions/commissionRegistry';
import { getOfficialUnitGroups } from '@/modules/commissions/officialCommissionCatalog';
import { PUBLIC_PARK_URL } from '@/features/commercial-map/public/publicMapHost';

export type PortalEntryId =
  | 'agenda-fenasoja'
  | 'agenda-restaurante-arena'
  | 'mapa-comercial'
  | 'comissoes'
  | 'financeiro'
  | 'administrador';
export type PortalEntryKind = 'expandable' | 'direct';

export interface PortalDestination {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  capability: string;
  loginPath: string;
  route: string;
  storageSlug: string;
}

/** Primary entries render their emblem from `PORTAL_MODULE_SYMBOLS[id]`. */
export interface PortalPrimaryEntry {
  id: PortalEntryId;
  kind: PortalEntryKind;
  title: string;
  description: string;
}


export const agendaFenasojaDestination: PortalDestination = {
  id: 'cronograma-eventos',
  title: 'Agenda Fenasoja',
  description: 'Planejamento, calendário e execução do ciclo oficial.',
  icon: CalendarRange,
  capability: 'cronograma_eventos_access',
  loginPath: '/login/cronograma-eventos',
  route: '/cronograma-eventos',
  storageSlug: 'cronograma-eventos',
};

export const agendaVenueDestination: PortalDestination = {
  id: 'eventos-restaurante-arena',
  title: 'Agenda Restaurante e Arena',
  description: 'Reservas, aprovações e operação dos espaços.',
  icon: Building2,
  capability: 'venue_events_access',
  loginPath: '/login/eventos-restaurante-arena',
  route: '/eventos-restaurante-arena',
  storageSlug: 'eventos-restaurante-arena',
};

export const portalAgendaDestinations: PortalDestination[] = [
  agendaFenasojaDestination,
  agendaVenueDestination,
];


export const commercialMapDestination: PortalDestination = {
  id: 'mapa-comercial',
  title: 'Mapa Comercial',
  description: 'Gestão visual dos lotes, pavilhões, espaços comerciais e disponibilidade do parque.',
  icon: MapPinned,
  capability: 'map.view',
  loginPath: '/login/mapa-comercial',
  route: '/mapa-comercial',
  storageSlug: 'mapa-comercial',
};

/** Permissão só de apresentação: mostra no portal o atalho para o mapa público. Não libera dado algum. */
export const PUBLIC_MAP_SHORTCUT_CAPABILITY = 'public_map_shortcut';

export const publicMapShortcut = {
  title: 'Mapa da Fenasoja',
  description: 'Mapa público do parque, no endereço oficial.',
  url: PUBLIC_PARK_URL,
} as const;

export function canShowPublicMapShortcut(capSet: ReadonlySet<string>) {
  return capSet.has(PUBLIC_MAP_SHORTCUT_CAPABILITY);
}

const financeModule = getCommissionModule('financeiro-gerencial');

if (!financeModule) {
  throw new Error('O módulo Financeiro Gerencial precisa permanecer registrado no portal.');
}

export const financePortalModule: CommissionModule = financeModule;

export const portalPrimaryEntries: PortalPrimaryEntry[] = [
  {
    id: 'agenda-fenasoja',
    kind: 'direct',
    title: agendaFenasojaDestination.title,
    description: agendaFenasojaDestination.description,
  },
  {
    id: 'agenda-restaurante-arena',
    kind: 'direct',
    title: agendaVenueDestination.title,
    description: agendaVenueDestination.description,
  },

  {
    id: 'mapa-comercial',
    kind: 'direct',
    title: commercialMapDestination.title,
    description: 'Lotes, pavilhões e disponibilidade comercial do parque.',
  },
  {
    id: 'comissoes',
    kind: 'expandable',
    title: 'Comissões',
    description: 'Frentes responsáveis pela operação da Fenasoja.',
  },
  {
    id: 'financeiro',
    kind: 'direct',
    title: 'Financeiro',
    description: 'Orçamento e gestão executiva conforme o perfil.',
  },
  {
    id: 'administrador',
    kind: 'direct',
    title: 'Administrador',
    description: 'Administração do sistema conforme as permissões do perfil.',
  },
];

export function getPortalCommissionGroups() {
  return getOfficialUnitGroups();
}

export function getPortalCommissionModules() {
  return getOfficialUnitGroups().flatMap((group) => group.items.map((item) => item.module));
}


export function getCommissionLoginPath(module: CommissionModule) {
  return `/login/${module.slug}`;
}

export function getCommissionDestination(module: CommissionModule) {
  return getModuleRoute(module);
}
