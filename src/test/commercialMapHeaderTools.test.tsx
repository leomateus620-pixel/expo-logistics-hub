import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fetchPublicMapLinks, type PublicMapLinkOverview } from '@/features/commercial-map/public/publicMapAdminService';
import { getParkPublicationStatus } from '@/features/commercial-map/public/park/parkData';
import { MemoryRouter } from 'react-router-dom';
import { parse } from 'postcss';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommercialMapHeaderTools } from '@/features/commercial-map/components/shell/CommercialMapHeaderTools';
import { CommercialMapShell } from '@/features/commercial-map/components/shell/CommercialMapShell';
import { useCommercialMapStore } from '@/features/commercial-map/state/useCommercialMapStore';
import { useSalesStore } from '@/features/commercial-map/sales/useSalesSelection';
import { useVisitStore } from '@/features/commercial-map/visit/useVisitStore';
import { COMMERCIAL_MAP_COMPACT_QUERY } from '@/features/commercial-map/utils/compactLayout';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'gestor' }, signOut: vi.fn() }) }));
vi.mock('@/features/commercial-map/public/publicMapAdminService', () => ({ fetchPublicMapLinks: vi.fn() }));
vi.mock('@/features/commercial-map/public/park/parkData', () => ({ getParkPublicationStatus: vi.fn() }));

beforeEach(() => {
  vi.mocked(getParkPublicationStatus).mockReset().mockResolvedValue(true);
  useVisitStore.getState().finishExit();
  useCommercialMapStore.setState(useCommercialMapStore.getInitialState(), true);
  useSalesStore.setState(useSalesStore.getInitialState(), true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useVisitStore.getState().finishExit();
  useCommercialMapStore.setState(useCommercialMapStore.getInitialState(), true);
  useSalesStore.setState(useSalesStore.getInitialState(), true);
});

describe('cabeçalho compacto do mapa comercial', () => {
  it('mantém Portal e Busca com ícones e nomes acessíveis e preserva busca, filtros e foco', async () => {
    useCommercialMapStore.setState({ activeSegmentId: 'exporural', statusFilters: ['BLOCKED'] });
    render(<MemoryRouter><CommercialMapShell><CommercialMapHeaderTools visitAvailable salesAvailable /></CommercialMapShell></MemoryRouter>);
    const header = screen.getByRole('banner');
    const portal = within(header).getByRole('link', { name: 'Voltar ao portal de acesso' });
    const search = within(header).getByRole('button', { name: 'Buscar no mapa comercial' });
    expect(portal.textContent).toBe('');
    expect(search.textContent).toBe('');
    expect(portal.querySelector('svg')).toBeInTheDocument();
    expect(search.querySelector('svg')).toBeInTheDocument();
    expect(search).toHaveAttribute('data-commercial-map-shell-search-trigger');
    expect(search).toHaveAttribute('aria-keyshortcuts', 'Control+K Meta+K');
    expect(within(header).getByLabelText('FENASOJA 2028')).toHaveTextContent('FENASOJA2028');
    expect(within(header).getByRole('button', { name: 'Modo Visita' }).textContent).toBe('');
    expect(within(header).getByRole('button', { name: 'Gestão' }).textContent).toBe('');
    expect(within(header).getByRole('button', { name: 'Vendas' })).toHaveTextContent('Vendas');

    fireEvent.click(search);
    const input = screen.getByRole('searchbox', { name: 'Buscar no mapa comercial' });
    await waitFor(() => expect(input).toHaveFocus());
    fireEvent.change(input, { target: { value: 'Quadra R' } });
    expect(useCommercialMapStore.getState().search).toBe('Quadra R');
    fireEvent.submit(screen.getByRole('search'));
    expect(useCommercialMapStore.getState().activePanel).toBe('results');
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Buscar no mapa comercial' })).toHaveFocus());
    expect(useCommercialMapStore.getState()).toMatchObject({ search: '', activeSegmentId: 'exporural', statusFilters: ['BLOCKED'] });
  });

  it('abre somente links públicos ativos, consulta sob demanda e copia o mesmo destino', async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    const link: PublicMapLinkOverview = { id: '1', slug: 'pavilhao-1', displayName: 'Pavilhão 1',
      scopeKey: 'B1', scopeKind: 'PAVILION', isActive: true, hasToken: true, token: 'teste',
      revokedAt: null, updatedAt: '', sortOrder: 1, tokenVersion: 1 };
    vi.mocked(fetchPublicMapLinks).mockResolvedValue([
      link,
      { ...link, id: '2', slug: 'exporural', scopeKind: 'SEGMENT', displayName: 'Exporural' },
      { ...link, id: '3', displayName: 'Inativo', isActive: false },
      { ...link, id: '4', displayName: 'Revogado', revokedAt: '2026-11-01' },
      { ...link, id: '5', displayName: 'Sem endereço', token: null },
    ]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (allowed: boolean) => <QueryClientProvider client={client}>
      <CommercialMapHeaderTools onStartTimeline={vi.fn()} publicLinksAvailable={allowed} />
    </QueryClientProvider>;
    const view = render(ui(false));
    expect(screen.queryByRole('button', { name: 'Links públicos' })).not.toBeInTheDocument();
    view.rerender(ui(true));
    const trigger = screen.getByRole('button', { name: 'Links públicos' });
    expect(trigger.previousElementSibling).toBe(screen.getByRole('button', { name: 'Linha do tempo comercial' }));
    expect(fetchPublicMapLinks).not.toHaveBeenCalled();
    expect(getParkPublicationStatus).not.toHaveBeenCalled();
    await user.click(trigger);
    const dialog = within(await screen.findByRole('dialog', { name: 'Links públicos' }));
    const pavilion = within(await dialog.findByRole('region', { name: 'Pavilhões' }));
    const target = pavilion.getByRole('link', { name: /Abrir Pavilhão 1/ });
    expect(target).toHaveAttribute('target', '_blank');
    expect(target.getAttribute('href')).toMatch(/\/areas\/pavilhao-1\/teste$/);
    const park = within(await dialog.findByRole('region', { name: 'Mapa geral' }));
    const parkTarget = await park.findByRole('link', { name: 'Abrir Parque Completo em nova aba' });
    const allLinks = dialog.getAllByRole('link');
    expect(allLinks).toHaveLength(3);
    expect(allLinks[allLinks.length - 1]).toBe(parkTarget);
    expect(parkTarget).toHaveAttribute('href', 'https://mapafenasoja.com/parque-completo');
    expect(parkTarget).toHaveAttribute('rel', 'noopener noreferrer');
    await user.click(park.getByRole('button', { name: 'Copiar link de Parque Completo' }));
    expect(copy).toHaveBeenLastCalledWith('https://mapafenasoja.com/parque-completo');
    expect(dialog.getByRole('region', { name: 'Áreas externas' })).toHaveTextContent('Exporural');
    expect(dialog.queryByText(/teste/)).not.toBeInTheDocument();
    await user.click(pavilion.getByRole('button', { name: 'Copiar link de Pavilhão 1' }));
    expect(copy).toHaveBeenCalledWith(target.getAttribute('href'));
    vi.mocked(getParkPublicationStatus).mockResolvedValue(false);
    await act(() => client.invalidateQueries({ queryKey: ['public-park-sharing'] }));
    expect(await park.findByText('Publicação pausada.')).toBeInTheDocument();
    expect(park.queryByRole('link')).not.toBeInTheDocument();
    expect(park.queryByRole('button', { name: /Copiar/ })).not.toBeInTheDocument();
    expect(pavilion.getByRole('link', { name: /Abrir Pavilhão 1/ })).toBe(target);
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    await user.click(trigger);
    view.rerender(ui(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('amplia o mapa no viewport e restaura o foco com Escape, preservando o mapa montado', async () => {
    render(<MemoryRouter><CommercialMapShell><div data-testid="mapa" /></CommercialMapShell></MemoryRouter>);
    const map = screen.getByTestId('mapa');
    const button = screen.getByRole('button', { name: 'Mapa em tela cheia' });
    fireEvent.click(button);
    expect(screen.getByRole('banner')).toHaveAttribute('data-map-expanded', 'true');
    expect(button).toHaveAccessibleName('Sair da tela cheia');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('mapa')).toBe(map);
  });

  it('sincroniza a saída nativa e encerra a tela cheia ao sair do módulo', async () => {
    let element: Element | null = null;
    const enter = vi.fn(async () => { element = document.documentElement; });
    const exit = vi.fn(async () => { element = null; });
    Object.defineProperties(document, {
      fullscreenElement: { configurable: true, get: () => element },
      fullscreenEnabled: { configurable: true, value: true },
      exitFullscreen: { configurable: true, value: exit },
    });
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: enter });
    try {
      const view = render(<MemoryRouter><CommercialMapShell><div /></CommercialMapShell></MemoryRouter>);
      const trigger = screen.getByRole('button', { name: 'Mapa em tela cheia' });
      fireEvent.click(trigger);
      await waitFor(() => expect(trigger).toHaveAttribute('aria-pressed', 'true'));
      expect(enter).toHaveBeenCalledOnce();
      element = null;
      fireEvent(document, new Event('fullscreenchange'));
      expect(trigger).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(trigger);
      await waitFor(() => expect(trigger).toHaveAttribute('aria-pressed', 'true'));
      view.unmount();
      expect(exit).toHaveBeenCalledOnce();
    } finally {
      for (const key of ['fullscreenElement', 'fullscreenEnabled', 'exitFullscreen']) Reflect.deleteProperty(document, key);
      Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    }
  });

  it('leva Lista para Gestão, preserva o contexto e devolve o foco ao fechar o popover', async () => {
    useCommercialMapStore.setState({ interiorEntityId: 'pavilion-context', selectedModuleId: 'module-context',
      activeSegmentId: 'exporural', statusFilters: ['BLOCKED'], selectedEntityId: 'entity-context' });
    render(<CommercialMapHeaderTools />);
    const management = screen.getByRole('button', { name: 'Gestão' });
    expect(screen.queryByRole('button', { name: 'Lista e tabela' })).not.toBeInTheDocument();
    fireEvent.click(management);
    const list = screen.getByRole('button', { name: 'Lista e tabela' });
    expect(list.closest('.commercial-map-header-management')).toHaveAttribute('data-commercial-map-full-motion');
    expect(list).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(list);
    await waitFor(() => expect(management).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Lista e tabela' })).not.toBeInTheDocument();
    expect(management).toHaveAttribute('aria-pressed', 'true');
    expect(useCommercialMapStore.getState()).toMatchObject({ workspaceMode: 'list', interiorEntityId: 'pavilion-context',
      selectedModuleId: 'module-context', activeSegmentId: 'exporural', statusFilters: ['BLOCKED'], selectedEntityId: 'entity-context' });
    fireEvent.click(management);
    expect(screen.getByRole('button', { name: 'Lista e tabela' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Lista e tabela' }));
    expect(useCommercialMapStore.getState().workspaceMode).toBe('3d');
    expect(useCommercialMapStore.getState().interiorEntityId).toBe('pavilion-context');
  });

  it('leva Busca e seleção para Gestão somente no layout compacto, reutilizando o painel de resultados', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia');
    const compact = (matches: boolean) => matchMedia.mockImplementation((query: string) => ({
      matches: matches && query === COMMERCIAL_MAP_COMPACT_QUERY,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    compact(false);
    useCommercialMapStore.setState({ workspaceMode: 'list', search: 'Quadra R', statusFilters: ['BLOCKED'] });
    render(<CommercialMapHeaderTools />);
    const management = screen.getByRole('button', { name: 'Gestão' });
    fireEvent.click(management);
    expect(screen.getByRole('button', { name: 'Lista e tabela' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Busca e seleção/ })).not.toBeInTheDocument();
    fireEvent.click(management);

    compact(true);
    fireEvent.click(management);
    const entry = screen.getByRole('button', { name: /^Busca e seleção/ });
    expect(entry).toHaveAttribute('data-commercial-map-management-search');
    expect(entry).toHaveAttribute('aria-pressed', 'false');
    expect(entry.compareDocumentPosition(screen.getByRole('button', { name: 'Lista e tabela' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(entry);
    await waitFor(() => expect(management).toHaveFocus());
    expect(screen.queryByRole('button', { name: /Busca e seleção/ })).not.toBeInTheDocument();
    expect(useCommercialMapStore.getState()).toMatchObject({ activePanel: 'results', workspaceMode: '3d', search: 'Quadra R', statusFilters: ['BLOCKED'] });

    fireEvent.click(management);
    const close = screen.getByRole('button', { name: /^Fechar busca e seleção/ });
    expect(close).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(close);
    expect(useCommercialMapStore.getState()).toMatchObject({ activePanel: null, search: 'Quadra R' });

    act(() => useCommercialMapStore.setState({ interiorEntityId: 'pavilion-context' }));
    fireEvent.click(management);
    expect(screen.getByRole('button', { name: 'Lista e tabela' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Busca e seleção/ })).not.toBeInTheDocument();
  });

  it('mantém menu funcional por teclado no fallback e só renderiza as ações autorizadas pelo chamador', async () => {
    const manage = vi.fn();
    const view = render(<CommercialMapHeaderTools />);
    expect(view.container.querySelector('.commercial-map-header-tools-fallback')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modo Visita' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vendas' })).not.toBeInTheDocument();
    const user = userEvent.setup();
    act(() => screen.getByRole('button', { name: 'Gestão' }).focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Lista e tabela' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Calibrar mapa' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Gestão' })).toHaveFocus();
    view.rerender(<CommercialMapHeaderTools managementActions={<button type="button" onClick={manage}>Calibrar mapa</button>} />);
    fireEvent.click(screen.getByRole('button', { name: 'Gestão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Calibrar mapa' }));
    expect(manage).toHaveBeenCalledOnce();
  });

  it.each([false, true])('oferece Dashboard independente de Vendas (%s), ao lado dela e fora de Gestão', async (salesAvailable) => {
    const openDashboard = vi.fn();
    render(<CommercialMapHeaderTools
      salesAvailable={salesAvailable}
      dashboardAvailable
      onOpenDashboard={openDashboard}
      managementActions={<button type="button">Calibrar mapa</button>}
    />);
    const dashboard = screen.getByRole('button', { name: 'Dashboard Comercial' });
    expect(dashboard).toHaveAttribute('data-commercial-dashboard-trigger');
    expect(dashboard).toHaveAttribute('aria-haspopup', 'dialog');
    expect(dashboard).toHaveAttribute('aria-pressed', 'false');
    expect(dashboard.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    if (salesAvailable) expect(dashboard.previousElementSibling).toBe(screen.getByRole('button', { name: 'Vendas' }));
    else expect(screen.queryByRole('button', { name: 'Vendas' })).not.toBeInTheDocument();

    const user = userEvent.setup();
    act(() => dashboard.focus());
    await user.keyboard('{Enter}');
    expect(openDashboard).toHaveBeenCalledOnce();
    expect(useSalesStore.getState().salesModeActive).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Gestão' }));
    const management = screen.getByText('Gestão do mapa').closest('.commercial-map-header-management') as HTMLElement;
    expect(within(management).queryByRole('button', { name: 'Dashboard Comercial' })).not.toBeInTheDocument();
    expect(within(management).getByRole('button', { name: 'Lista e tabela' })).toBeEnabled();
    expect(within(management).getByRole('button', { name: 'Calibrar mapa' })).toBeEnabled();
  });

  it('retira o acesso da Dashboard ao revogar sua disponibilidade sem remover Vendas', () => {
    const openDashboard = vi.fn();
    const view = render(<CommercialMapHeaderTools salesAvailable dashboardAvailable onOpenDashboard={openDashboard} />);
    expect(screen.getByRole('button', { name: 'Dashboard Comercial' })).toBeEnabled();
    view.rerender(<CommercialMapHeaderTools salesAvailable dashboardAvailable={false} onOpenDashboard={openDashboard} />);
    expect(screen.queryByRole('button', { name: 'Dashboard Comercial' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vendas' })).toBeEnabled();
    expect(openDashboard).not.toHaveBeenCalled();
  });

  it.each(['dashboard', 'visit'])('fecha imediatamente Gestão e retira interações quando %s assume o mapa', (blockedBy) => {
    const openDashboard = vi.fn();
    const view = render(<CommercialMapHeaderTools visitAvailable salesAvailable dashboardAvailable onOpenDashboard={openDashboard} />);
    fireEvent.click(screen.getByRole('button', { name: 'Gestão' }));
    expect(screen.getByRole('button', { name: 'Lista e tabela' })).toBeInTheDocument();
    if (blockedBy === 'dashboard') view.rerender(<CommercialMapHeaderTools dashboardOpen visitAvailable salesAvailable dashboardAvailable onOpenDashboard={openDashboard} />);
    else act(() => useVisitStore.getState().start());
    expect(screen.queryByRole('button', { name: 'Lista e tabela' })).not.toBeInTheDocument();
    const group = view.container.querySelector('.commercial-map-header-tools') as HTMLDivElement;
    expect(group.inert).toBe(true);
    expect(screen.queryByRole('button', { name: 'Gestão' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dashboard Comercial' })).not.toBeInTheDocument();
    if (blockedBy === 'dashboard') {
      expect(group).toHaveAttribute('aria-hidden', 'true');
      expect(group.querySelector('[data-commercial-dashboard-trigger]')).toHaveAttribute('aria-pressed', 'true');
      view.rerender(<CommercialMapHeaderTools visitAvailable salesAvailable dashboardAvailable onOpenDashboard={openDashboard} />);
    } else act(() => useVisitStore.getState().finishExit());
    expect(screen.getByRole('button', { name: 'Gestão' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Dashboard Comercial' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Lista e tabela' })).not.toBeInTheDocument();
    expect(group.inert).toBe(false);
  });

  it('reproduz o cart apenas na montagem e na ativação, sem remontar ao desativar ou atualizar props', () => {
    const view = render(<CommercialMapHeaderTools salesAvailable />);
    const initial = view.container.querySelector('[data-commercial-map-cart-entrance]')!;
    expect(initial).toHaveAttribute('data-commercial-map-cart-entrance', '0');
    expect(initial).toHaveAttribute('aria-hidden', 'true');
    expect(initial.querySelector('.commercial-map-header-sales__flame')).toBeInTheDocument();
    expect(initial.querySelector('.commercial-map-header-sales__cart')).toBeInTheDocument();
    view.rerender(<CommercialMapHeaderTools salesAvailable visitEntityId="new-selection" />);
    expect(view.container.querySelector('[data-commercial-map-cart-entrance]')).toBe(initial);
    fireEvent.click(screen.getByRole('button', { name: 'Vendas' }));
    const activated = view.container.querySelector('[data-commercial-map-cart-entrance]')!;
    expect(activated).not.toBe(initial);
    expect(activated).toHaveAttribute('data-commercial-map-cart-entrance', '1');
    expect(screen.getByRole('button', { name: 'Vendas' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Vendas' }));
    expect(view.container.querySelector('[data-commercial-map-cart-entrance]')).toBe(activated);
    act(() => useSalesStore.getState().openSalesMode());
    expect(view.container.querySelector('[data-commercial-map-cart-entrance]')).toHaveAttribute('data-commercial-map-cart-entrance', '2');
  });

  it('preserva o handler de Vendas ao ativar a partir da lista e as restrições de Visita durante checkout', () => {
    useCommercialMapStore.setState({ workspaceMode: 'list', interiorEntityId: 'pavilion-context', selectedModuleId: 'module-context' });
    render(<CommercialMapHeaderTools visitAvailable salesAvailable />);
    fireEvent.click(screen.getByRole('button', { name: 'Vendas' }));
    expect(useSalesStore.getState().salesModeActive).toBe(true);
    expect(useCommercialMapStore.getState()).toMatchObject({ workspaceMode: '3d', interiorEntityId: 'pavilion-context', selectedModuleId: 'module-context' });
    act(() => useSalesStore.getState().setCheckoutOpen(true));
    const visit = screen.getByRole('button', { name: 'Modo Visita' });
    expect(visit).toBeDisabled();
    fireEvent.click(visit);
    expect(useVisitStore.getState().enabled).toBe(false);
  });

  it('limita o voo a transform/opacity, uma iteração curta e retorno ao cart estático', () => {
    const css = parse(readFileSync(resolve('src/features/commercial-map/components/shell/commercial-map-shell.css'), 'utf8'));
    let duration = 0;
    let flight = '';
    let clip = '';
    css.walkRules((rule) => {
      if (rule.selector === '.commercial-map-header-tools') rule.walkDecls('--header-cart-flight-duration', (entry) => { duration = parseFloat(entry.value); });
      if (rule.selector === '.commercial-map-header-tools .commercial-map-header-sales__cart') rule.walkDecls('animation', (entry) => { flight = entry.value; });
      if (rule.selector === '.commercial-map-header-sales__motion') rule.walkDecls('overflow', (entry) => { clip = entry.value; });
    });
    expect(duration).toBeGreaterThanOrEqual(650);
    expect(duration).toBeLessThanOrEqual(900);
    expect(flight).toContain('1 both');
    expect(flight).not.toContain('infinite');
    expect(clip).toBe('hidden');
    css.walkAtRules('keyframes', (frames) => {
      if (!frames.params.startsWith('commercial-map-cart-')) return;
      frames.walkDecls((entry) => expect(['transform', 'opacity']).toContain(entry.prop));
      if (frames.params === 'commercial-map-cart-flight') {
        const end = frames.nodes?.find((node) => node.type === 'rule' && node.selector === '100%');
        expect(end?.toString()).toContain('opacity: 1');
        expect(end?.toString()).toContain('transform: none');
      }
    });
  });
});
