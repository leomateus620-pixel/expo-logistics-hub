import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useParams } from '@/lib/app-router';
import { MemoryRouter } from '@/lib/app-router-testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { recognizeLoginReturn } from '@/features/portal-auth/loginReturn';
import { presidentPath, type PresidentScope, type ScopedLot } from './access';
import PresidentEntry from './PresidentEntry';

const fixture = vi.hoisted(() => ({ user: 'profile-a', active: true, status: 'AVAILABLE', revision: '1', calls: [] as string[] }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: fixture.user } }) }));
vi.mock('@/hooks/useCurrentOrg', () => ({ useCurrentOrg: () => ({ orgId: 'org' }) }));
const polygon = { type: 'Polygon' as const, coordinates: [[[0,0],[1,0],[1,1],[0,1],[0,0]]] as [number,number][][] };
let slug: PresidentScope['slug'];
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
let qc: QueryClient;
function lot(): ScopedLot {
  return { id: 'lot', entity_id: 'entity', identifier: 'L-8', number: '08', label: 'Espaço oito',
    block: 'U', unit: slug === 'gastronomia' ? 'FOOD_POINT' : 'SQUARE_METER', area: slug === 'gastronomia' ? null : 100,
    module_key: null, group_id: 'group', geometry: polygon, status: fixture.status as ScopedLot['status'] };
}
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (name: string, args: Record<string,string>) => {
  fixture.calls.push(name);
  const authorized = fixture.active && fixture.user === 'profile-a';
  const error = { code: '42501' };
  const denied = { data: null, error };
  let data: unknown;
  if (name === 'president_map_scopes') data = authorized ? [{ commission_id: 'commission', project_id: 'project', slug }] : [];
  else if (args.p_slug === slug && authorized) {
    if (name === 'president_map_detail' && args.p_lot_id === 'lot') data = { ...lot(), renewal: 123, second: 234 };
    if (name === 'president_map_inventory') data = args.p_known_revision === fixture.revision
      ? { revision: fixture.revision, lots: null, contexts: null }
      : { revision: fixture.revision, lots: [{ ...lot(), unexpected_field: 'discard' }],
        contexts: [{ id: 'group', identifier: 'U', label: 'Quadra U', kind: slug === 'gastronomia' ? 'structure' : 'block', footprint_sqm: 250, geometry: polygon }] };
  }
  return { abortSignal: async () => data ? { data, error: null } : denied };
} } }));
function ActiveRoute() {
  const { surface } = useParams();
  return <PresidentEntry slug={slug} surface={surface === 'consulta' ? 'consulta' : 'dashboard'} />;
}
function host(path: string) {
  return <QueryClientProvider client={qc}><TooltipProvider><MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/comissoes/:slug/mapa-comercial/:surface" element={<ActiveRoute />} /></Routes>
  </MemoryRouter></TooltipProvider></QueryClientProvider>;
}
beforeEach(() => { qc = client(); slug = 'exporural'; fixture.user = 'profile-a'; fixture.active = true;
  fixture.status = 'AVAILABLE'; fixture.revision = '1'; fixture.calls = []; });
afterEach(() => { cleanup(); qc.clear(); });

describe('consulta autenticada das presidências', () => {
  it.each(['exporural', 'industria-comercio-servicos', 'espaco-automovel', 'gastronomia'] as const)('abre %s por link direto e consulta preço individual', async portal => {
    slug = portal;
    const url = presidentPath(slug, 'dashboard') + '?ficha=lot';
    expect(recognizeLoginReturn(url)).toBe(url);
    render(host(url));
    // The first direct link also loads the lazy PresidentWorkspace chunk.
    const dialog = await screen.findByRole('dialog', {}, { timeout: 4000 });
    expect(screen.getByText('Total de espaços')).toBeInTheDocument();
    if (slug === 'gastronomia') {
      expect(screen.getByText('250,00 m²')).toBeInTheDocument();
      expect(screen.getByAltText('Vista superior da maquete do parque Fenasoja')).toBeInTheDocument();
    }
    expect(await within(dialog).findByText(/123,00/)).toBeInTheDocument();
    expect(within(dialog).getByText(slug === 'gastronomia' ? 'Sem metragem cadastrada' : '100,00 m²')).toBeInTheDocument();
    const cached = qc.getQueryData<{ lots: ScopedLot[] }>(['president-inventory','profile-a','org','project','commission',slug])!;
    expect(cached.lots[0]).not.toHaveProperty('renewal');
    expect(cached.lots[0]).not.toHaveProperty('unexpected_field');
    expect(new Set(fixture.calls)).toEqual(new Set(['president_map_scopes','president_map_inventory','president_map_detail']));
  });

  it('alterna entre mapa e dashboard mantendo a quadra selecionada', async () => {
    render(host(presidentPath(slug, 'consulta') + '?recorte=group'));
    fireEvent.click(await screen.findByRole('link', { name: 'Dashboard' }));
    expect(await screen.findByText('Total de espaços')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Quadra U' })).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'Mapa' }));
    expect(screen.queryByText('Total de espaços')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Quadra U' })).toBeVisible();
    expect(new Set(fixture.calls)).toEqual(new Set(['president_map_scopes','president_map_inventory']));
  });

  it('recusa membro sem atribuição antes de buscar inventário ou preço', async () => {
    fixture.user = 'member';
    render(host(presidentPath(slug, 'dashboard') + '?ficha=lot'));
    expect(await screen.findByText(/exige uma atribuição ativa/)).toBeVisible();
    expect(fixture.calls).toEqual(['president_map_scopes']);
  });

  it('descarta ficha e cache quando a sessão muda', async () => {
    const url = presidentPath(slug, 'dashboard') + '?ficha=lot';
    const view = render(host(url));
    await screen.findByText(/123,00/);
    fixture.user = 'member';
    view.rerender(host(url));
    expect(screen.queryByRole('dialog')).toBeNull();
    await screen.findByText(/exige uma atribuição ativa/);
    await waitFor(() => expect(qc.getQueryCache().findAll({ queryKey: ['president-detail'] })).toHaveLength(0));
    expect(qc.getQueryCache().findAll({ queryKey: ['president-inventory'] })).toHaveLength(0);
  });

  it('revalida a busca, atualiza situação e fecha o recorte após revogação', async () => {
    render(host(presidentPath(slug, 'dashboard')));
    const field = await screen.findByRole('searchbox');
    fixture.revision = '2';
    fixture.status = 'CEDED';
    fireEvent.change(field, { target: { value: 'oito' } });
    await screen.findByText('Cedidos');
    expect(screen.getByText('Sem base elegível', { exact: false })).toBeVisible();
    expect(screen.queryByRole('button', { name: /Ceder espaço|Consultar operação e contrato/ })).toBeNull();
    expect(fixture.calls).not.toContain('space_cession_detail');
    expect(await screen.findByRole('button', { name: /Lote 08 Quadra U.*Espaço cedido/ })).toBeVisible();
    fixture.active = false;
    fireEvent.change(field, { target: { value: '08' } });
    await screen.findByText(/exige uma atribuição ativa/);
    expect(screen.queryByRole('searchbox')).toBeNull();
    await waitFor(() => expect(qc.getQueryCache().findAll({ queryKey: ['president-inventory'] })).toHaveLength(0));
  });

  it('recusa uma ficha por ID alheio', async () => {
    render(host(presidentPath(slug, 'dashboard') + '?ficha=outro'));
    expect(await screen.findByText('Ficha indisponível para este recorte.')).toBeVisible();
    expect(screen.queryByText(/123,00/)).toBeNull();
  });
});
