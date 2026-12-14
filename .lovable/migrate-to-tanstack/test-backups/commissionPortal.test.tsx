import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CommissionPortalPage from '@/pages/commissions/CommissionPortalPage';
import AdminFrame from '@/components/commissions/AdminFrame';
import { markAlvoradaIntroStarted } from '@/features/alvorada/introSession';
import { SELECTED_COMMISSION_STORAGE_KEY } from '@/modules/commissions/commissionRegistry';

const state = vi.hoisted(() => ({
  president: false,
  financial: false,
  gastronomy: false,
  signOut: vi.fn(),
  authLoading: false,
  capabilitiesLoading: false,
  organizationLoading: false,
  orgId: 'fixture-org' as string | null,
  role: 'leitura' as string,
  full: false,
  capabilities: new Set<string>(),
  units: new Set<string>(),
}));

vi.mock('@/features/commercial-map/presidency/access', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/features/commercial-map/presidency/access')>(),
  usePresidentScopes: () => ({ isSuccess: true, data: state.president ? [{ slug: 'exporural', commission_id: 'commission', project_id: 'project' }] : [] }),
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'authenticated' }, session: null, loading: state.authLoading, signOut: state.signOut }),
}));
vi.mock('@/hooks/useCapabilities', () => ({
  useCapabilities: () => ({
    capSet: state.capabilities, hasFullAccess: state.full, isLoading: state.capabilitiesLoading,
    hasCapability: (name: string) => state.full || state.capabilities.has(name),
  }),
}));
vi.mock('@/hooks/useCurrentOrg', () => ({
  useCurrentOrg: () => ({ hasOrg: !!state.orgId, orgId: state.orgId, isLoading: state.organizationLoading, myRole: state.role }),
}));
vi.mock('@/hooks/useOrgCommissions', () => ({
  useOrgCommissions: () => ({ units: [], error: null, isLoading: false }),
}));
vi.mock('@/hooks/useCommissionPeople', () => ({
  useCommissionPeople: () => ({ byUnit: new Map(), memberUnitSlugs: state.units, isLoading: false }),
}));
vi.mock('@/hooks/useFinancialModuleAccess', () => ({
  useFinancialModuleAccess: () => ({ canAccess: state.financial, isLoading: false, isError: false }),
}));
vi.mock('@/features/gastronomia/context', () => ({
  useGastroContext: () => ({ data: state.gastronomy ? { edition: 2028 } : null, isPending: false, isError: false, isFetchedAfterMount: true }),
}));

function LocationMarker() {
  return <span data-testid="current-location">{useLocation().pathname}</span>;
}

function portalElement() {
  return <MemoryRouter initialEntries={['/portal']}>
    <LocationMarker />
    <Routes>
      <Route path="/portal" element={<CommissionPortalPage />} />
      <Route path="*" element={<span>Destino aberto</span>} />
    </Routes>
  </MemoryRouter>;
}

beforeEach(() => {
  markAlvoradaIntroStarted();
  localStorage.clear();
  sessionStorage.clear();
  state.president = false;
  state.financial = false;
  state.gastronomy = false;
  state.signOut.mockClear();
  state.authLoading = false;
  state.capabilitiesLoading = false;
  state.organizationLoading = false;
  state.orgId = 'fixture-org';
  state.role = 'leitura';
  state.full = false;
  state.capabilities = new Set();
  state.units = new Set();
});

describe('destinos efetivos do portal', () => {
  it('mantém agenda, restaurante e mapa como entradas diretas', () => {
    state.capabilities = new Set(['cronograma_eventos_access', 'venue_events_access', 'map.view', 'mobility_access']);
    render(portalElement());
    expect(screen.getByRole('link', { name: 'Abrir agenda: Agenda Fenasoja' })).toHaveAttribute('href', '/cronograma-eventos');
    expect(screen.getByRole('link', { name: 'Abrir agenda: Agenda Restaurante e Arena' })).toHaveAttribute('href', '/eventos-restaurante-arena');
    expect(screen.getByRole('link', { name: 'Abrir mapa: Mapa Comercial' })).toHaveAttribute('href', '/mapa-comercial');
    expect(screen.queryByRole('link', { name: 'Diretório de equipes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Autorização de mobilidade' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Comissões/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Financeiro|Administrador/ })).not.toBeInTheDocument();
  });

  it('reserva o diretório e o atalho autorizado de mobilidade para o menu Administrador', () => {
    state.role = 'admin';
    state.capabilities.add('mobility_access');
    const home = render(portalElement());
    expect(screen.queryByRole('link', { name: 'Diretório de equipes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Autorização de mobilidade' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Sair da conta' })).toBeVisible();
    home.unmount();

    const admin = <MemoryRouter initialEntries={['/admin']}><AdminFrame title="Administração" description="">Conteúdo</AdminFrame></MemoryRouter>;
    const { rerender } = render(admin);
    const menu = within(screen.getByRole('navigation', { name: 'Admin' }));
    expect(menu.getByRole('link', { name: 'Diretório de equipes' })).toHaveAttribute('href', '/equipes');
    expect(menu.getByRole('link', { name: 'Autorização de mobilidade' })).toHaveAttribute('href', '/mobility-auth');
    state.capabilities.delete('mobility_access');
    rerender(<MemoryRouter initialEntries={['/admin']}><AdminFrame title="Administração" description="">Conteúdo</AdminFrame></MemoryRouter>);
    expect(menu.queryByRole('link', { name: 'Autorização de mobilidade' })).not.toBeInTheDocument();
  });

  it('expande apenas as frentes do usuário e mantém destinos cumulativos', () => {
    state.capabilities = new Set(['cronograma_eventos_access']);
    state.units = new Set(['acolhimento-e-bem-comum', 'assessoria-de-marketing']);
    render(portalElement());

    fireEvent.click(screen.getByRole('button', { name: /Ver comissões/ }));
    expect(screen.getByRole('link', { name: /Abrir frente: Acolhimento e Bem Comum/ })).toHaveAttribute('href', '/comissoes/acolhimento-e-bem-comum/dashboard');
    expect(screen.getByRole('link', { name: /Abrir frente: Assessoria de Marketing/ })).toHaveAttribute('href', '/comissoes/assessoria-de-marketing/dashboard');
    expect(screen.queryByText('Soja Store')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir agenda: Agenda Fenasoja' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /Recolher comissões/ }));
    expect(screen.queryByRole('link', { name: /Abrir frente/ })).not.toBeInTheDocument();
  });

  it('oferece a dashboard pela atribuição, inclusive sem capability de mapa', () => {
    state.president = true;
    const view = render(portalElement());
    const link = screen.getByRole('link', { name: /Abrir dashboard: Dashboard da Exporural/ });
    expect(link).toHaveAttribute('href', '/comissoes/exporural/mapa-comercial/dashboard');
    expect(link.closest('article')).toHaveClass('portal-primary-entry');
    expect(screen.getByRole('link', { name: 'Abrir mapa: Mapa Comercial' })).toHaveAttribute('href', '/mapa-comercial');
    state.president = false;
    view.rerender(portalElement());
    expect(screen.queryByRole('link', { name: /Abrir dashboard: Dashboard da Exporural/ })).toBeNull();
  });

  it('preserva o portal setorial para uma conta sem acesso ao mapa integral', () => {
    state.capabilities = new Set(['exporural_access']);
    render(portalElement());
    expect(screen.queryByRole('link', { name: 'Abrir mapa: Mapa Comercial' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ver comissões/ }));
    expect(screen.getByRole('link', { name: 'Abrir frente: Exporural' })).toHaveAttribute('href', '/comissoes/exporural/mapa-comercial');
    expect(screen.queryByRole('link', { name: /Indústria, Comércio e Serviços/ })).not.toBeInTheDocument();
  });

  it('consulta o acesso específico de Gastronomia e remove o destino após a revogação', () => {
    state.gastronomy = true;
    const { rerender } = render(portalElement());
    fireEvent.click(screen.getByRole('button', { name: /Ver comissões/ }));
    expect(screen.getByRole('link', { name: 'Abrir frente: Gastronomia' })).toHaveAttribute('href', '/comissoes/gastronomia/dashboard');
    state.gastronomy = false;
    rerender(portalElement());
    expect(screen.queryByRole('link', { name: /Gastronomia/ })).not.toBeInTheDocument();
  });

  it.each([
    ['admin', null], ['gestor', null], ['membro', 'admin_access'], ['membro', 'full_access'],
  ])('abre a área administrativa com seu acesso efetivo (%s / %s)', (role, cap) => {
    state.role = role;
    if (cap) state.capabilities.add(cap);
    render(portalElement());
    const link = screen.getByRole('link', { name: 'Abrir administração: Administrador' });
    expect(link).toHaveAttribute('href', '/admin');
    fireEvent.click(link);
    expect(screen.getByTestId('current-location')).toHaveTextContent('/admin');
    expect(localStorage.getItem(SELECTED_COMMISSION_STORAGE_KEY)).toBe('admin');
  });

  it('exige permissão financeira explícita mesmo para a administração', () => {
    state.role = 'admin';
    state.full = true;
    const { rerender } = render(portalElement());
    expect(screen.queryByRole('link', { name: /Financeiro/ })).not.toBeInTheDocument();
    state.financial = true;
    rerender(portalElement());
    expect(screen.getByRole('link', { name: 'Abrir financeiro: Financeiro' })).toHaveAttribute('href', '/comissoes/financeiro-gerencial/dashboard');
    fireEvent.click(screen.getByRole('button', { name: /Ver comissões/ }));
    expect(screen.getAllByRole('link', { name: /Abrir financeiro/ })).toHaveLength(1);
  });

  it.each(['authLoading', 'capabilitiesLoading', 'organizationLoading'] as const)('aguarda %s antes de montar atalhos ou ecossistema', (loading) => {
    state.role = 'admin';
    state[loading] = true;
    render(portalElement());
    expect(screen.getByRole('status')).toHaveTextContent('Verificando seus acessos');
    expect(screen.queryByRole('link', { name: /Administrador/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('portal-ecosystem-launcher')).not.toBeInTheDocument();
  });

  it('mostra a saída quando não há organização', () => {
    state.orgId = null;
    render(portalElement());
    expect(screen.getByText(/Nenhum acesso foi liberado/)).toBeVisible();
    expect(screen.queryByRole('link', { name: /Diretório de equipes/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sair da conta' }));
    expect(state.signOut).toHaveBeenCalledOnce();
  });

  it('mantém a contagem institucional e protege o atalho para a experiência expandida', () => {
    const { rerender } = render(portalElement());
    expect(screen.getAllByRole('timer')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Abrir contagem oficial da Fenasoja 2028' })).not.toBeInTheDocument();
    state.capabilities.add('cronograma_eventos_access');
    rerender(portalElement());
    fireEvent.click(screen.getByRole('button', { name: 'Abrir contagem oficial da Fenasoja 2028' }));
    expect(screen.getByTestId('current-location')).toHaveTextContent('/cronograma-eventos/contagem-oficial');
  });

  it('mantém uma marca vetorial quando a imagem oficial falha', () => {
    render(portalElement());
    const launcher = screen.getByTestId('portal-ecosystem-launcher');
    expect(within(launcher).getByRole('img', { name: /Fenasoja/ })).toBeInTheDocument();
    const mark = launcher.querySelector('.fenasoja-brand__mark')!;
    fireEvent.error(mark.querySelector('img')!);
    expect(mark.querySelector('img')).toBeNull();
    expect(mark.querySelector('svg')).toBeInTheDocument();
  });
});
