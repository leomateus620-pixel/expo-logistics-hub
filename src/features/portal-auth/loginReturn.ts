import { getModuleRoute } from '@/modules/commissions/commissionRegistry';
import { resolveCommissionRouteModule, resolveOfficialUnit } from '@/modules/commissions/officialCommissionCatalog';
import { getCommissionMapPortal } from '@/modules/commissions/commissionMapPortalRegistry';
import { WORKSPACE_SECTION_PATHS } from '@/features/commission-agenda/lib/workspace-navigation';
import { SOJA_STORE_IMPORTS_PATH, SOJA_STORE_SECTION_PATHS } from '@/features/soja-store/navigation';

const LEGACY_PATHS = new Set([
  'dashboard', 'vehicles', 'electric-carts', 'electric-carts/report', 'scooters', 'transports', 'guests',
  'agenda', 'fenasoja-events', 'checklist', 'team', 'ver-escala', 'km-emissoes', 'settings',
  'system-report', 'expenses', 'mobility-auth',
]);
const WORKSPACE_PATHS = new Set<string>(Object.values(WORKSPACE_SECTION_PATHS));
const STORE_PATHS = new Set<string>(Object.values(SOJA_STORE_SECTION_PATHS));

/** Match application routes only. OAuth, token links and public maps keep their own entry flows. */
export function recognizeLoginReturn(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\/(?!\/)/.test(value) || value.includes('\\') || /\p{Cc}/u.test(value)) return null;
  const [rawPath] = value.split(/[?#]/, 1);
  if (!/^\/[a-z0-9/-]*$/i.test(rawPath) || rawPath.includes('//')) return null;
  const url = new URL(value, 'https://fenasoja.invalid');
  const path = url.pathname.replace(/\/$/, '');
  const [_, base, slug, ...parts] = path.split('/');
  const section = parts.join('/');
  let recognized =
    path === '' || path === '/portal' || path === '/equipes' || path === '/mapa-comercial'
    || path === '/cronograma-eventos' || path === '/cronograma-eventos/contagem-oficial'
    || /^\/eventos-restaurante-arena(?:\/[a-z0-9-]+){0,2}$/.test(path)
    || /^\/equipe-ia$/.test(path)
    || /^\/admin(?:\/(?:geral|workers\/(?:design|uso)))?$/.test(path)
    || (base === 'admin' && slug === 'comissoes' && parts.length === 1 && Boolean(resolveCommissionRouteModule(parts[0])))
    || LEGACY_PATHS.has(path.slice(1));

  if (base === 'comissoes' && slug) {
    const module = resolveCommissionRouteModule(slug);
    const official = resolveOfficialUnit(slug);
    const mapPortal = getCommissionMapPortal(slug);
    const workspace = official && !official.reusesExistingModule && !mapPortal;
    recognized = section === 'equipe' || Boolean(module && (
      !section || official && (section === 'agenda' || section === WORKSPACE_SECTION_PATHS.documents)
      || mapPortal && section === 'mapa-comercial'
      || (mapPortal || module.slug === 'gastronomia') && /^mapa-comercial\/(consulta|dashboard)$/.test(section)
      || module.menus.some((menu) => menu.path === section)
      || workspace && WORKSPACE_PATHS.has(section)
      || module.slug === 'logistica' && section === 'agenda-operacional'
      || module.slug === 'soy-summit' && section === 'centro-civico-3d'
      || module.slug === 'soja-store' && (
        STORE_PATHS.has(section) || section === SOJA_STORE_IMPORTS_PATH || /^(?:compras|produtos)\/[a-z0-9-]+$/i.test(section)
      )
    ));
  }
  if (!recognized) return null;

  // Keep the application's deep-link parameters, excluding authentication material.
  for (const field of ['access_token', 'refresh_token', 'token', 'token_hash', 'code', 'password', 'provider_token', 'provider_refresh_token']) {
    url.searchParams.delete(field);
  }
  const anchor = /^#[a-z0-9_-]+$/i.test(url.hash) ? url.hash : '';
  return `${path || '/portal'}${url.search}${anchor}`;
}

export function legacyLoginDestination(slug?: string): string | null {
  if (slug === 'admin') return '/admin';
  if (slug === 'mapa-comercial' || slug === 'cronograma-eventos' || slug === 'eventos-restaurante-arena') return `/${slug}`;
  const map = getCommissionMapPortal(slug);
  if (map) return map.mapPath;
  const module = resolveCommissionRouteModule(slug);
  return module ? getModuleRoute(module) : null;
}

export function isLoginResume(state: unknown): boolean {
  return !!state && typeof state === 'object' && 'resumingLogin' in state && state.resumingLogin === true;
}
