import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import WorkersLauncher from '@/components/WorkersLauncher';
import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
const access = vi.hoisted(() => ({ eligible: true }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'test-user' } }) }));
vi.mock('@/hooks/useCurrentOrg', () => ({ useCurrentOrg: () => ({ orgId: 'test-org' }) }));
vi.mock('@/features/workers/WorkersSessionRunner', () => ({ default: () => null }));
vi.mock('@/features/workers/WorkersAccessGate', () => ({
  useWorkersUnlock: () => ({ unlocked: false, unlock: vi.fn() }),
  useWorkersEligibility: () => access,
  PasswordPrompt: () => <p>Confirme sua senha</p>,
}));
afterEach(() => {
  cleanup();
  access.eligible = true;
});
describe('Bot FENASOJA placement', () => {
  it.each([
    ['/mapa-comercial', 'map'],
    ['/cronograma-eventos', 'agenda'],
    ['/comissoes/gastronomia/mapa-comercial/', 'map'],
    ['/cronograma-eventos/', 'agenda'],
  ] as const)('mounts exactly once inside the %s header slot', async (route, surface) => {
    render(
      <MemoryRouter initialEntries={[route]}>
        <WorkersLauncherSlot surface={surface} />
        <WorkersLauncher />
      </MemoryRouter>,
    );
    const trigger = screen.getByRole('button', { name: 'Abrir BOT FENASOJA' });
    expect(trigger.closest('[data-workers-launcher-slot]')).toHaveAttribute(
      'data-workers-launcher-slot',
      surface,
    );
    expect(document.querySelectorAll('[data-workers-launcher]')).toHaveLength(1);
    expect(trigger).not.toHaveClass('workers-launcher-button--floating');
    fireEvent.click(trigger);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Confirme sua senha');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
  it.each(['/portal', '/portal/'])(
    'hides the launcher on %s and keeps the password gate on the keyboard shortcut',
    async (route) => {
      const portal = (
        <MemoryRouter initialEntries={[route]}>
          <WorkersLauncher />
        </MemoryRouter>
      );
      const view = render(portal);
      expect(screen.queryByRole('button', { name: 'Abrir BOT FENASOJA' })).not.toBeInTheDocument();
      act(() => fireEvent.keyDown(window, { key: 'k', ctrlKey: true }));
      expect(await screen.findByRole('dialog')).toHaveTextContent('Confirme sua senha');
      access.eligible = false;
      view.rerender(
        <MemoryRouter initialEntries={[route]}>
          <WorkersLauncher />
        </MemoryRouter>,
      );
      expect(screen.queryByRole('button', { name: 'Abrir BOT FENASOJA' })).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );
  it.each([
    '/equipes',
    '/eventos-restaurante-arena',
    '/comissoes/soja-store/estoque',
    '/admin/geral',
    '/mapa-comercial',
  ])('never falls back to a floating button on %s', (route) => {
    render(
      <MemoryRouter initialEntries={[route]}>
        <WorkersLauncher />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: 'Abrir BOT FENASOJA' })).not.toBeInTheDocument();
  });
});

describe('Bot da Equipe nos menus internos', () => {
  const label = 'Abrir BOT FENASOJA';
  function moduleHeader(route: string) {
    return (
      <MemoryRouter initialEntries={[route]}>
        <header>
          <WorkersLauncherSlot />
        </header>
        <WorkersLauncher />
      </MemoryRouter>
    );
  }

  it.each([
    '/comissoes/logistica/dashboard',
    '/comissoes/soja-store/estoque',
    '/comissoes/financeiro-gerencial/simulacoes',
    '/comissoes/gastronomia',
    '/equipes',
    '/admin/geral',
    '/eventos-restaurante-arena/arena',
    '/comissoes/soy-summit/centro-civico-3d',
  ])('keeps one icon, focus and password gate on %s', async (route) => {
    const view = render(moduleHeader(route));
    const trigger = screen.getByRole('button', { name: label });
    expect(trigger.closest('header')).not.toBeNull();
    expect(trigger).toHaveTextContent('');
    expect(trigger).toHaveAttribute('aria-keyshortcuts', 'Control+k Meta+k');
    fireEvent.click(trigger);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Confirme sua senha');
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    access.eligible = false;
    view.rerender(moduleHeader(route));
    expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    expect(document.querySelector('[data-workers-launcher-slot]')).toBeEmptyDOMElement();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    '/login',
    '/areas/test/token',
    '/cronograma-eventos/contagem-oficial',
    '/comissoes/soja-store/qr',
    '/admin/workers/uso',
    '/equipe-ia',
    '/unsubscribe',
    '/',
  ])('excludes %s even with a header slot', (route) => {
    render(moduleHeader(route));
    expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('returns to the map header after the scoped dashboard closes', () => {
    const map = (dashboard: boolean) => (
      <MemoryRouter initialEntries={['/mapa-comercial']}>
        <WorkersLauncherSlot surface="map" />
        {dashboard && <WorkersLauncherSlot surface="dashboard" />}
        <WorkersLauncher />
      </MemoryRouter>
    );
    const view = render(map(false));
    const placement = () =>
      screen.getByRole('button', { name: label }).parentElement?.dataset.workersLauncherSlot;
    expect(placement()).toBe('map');
    view.rerender(map(true));
    expect(placement()).toBe('dashboard');
    view.rerender(map(false));
    expect(placement()).toBe('map');
  });

  it('retains the current slot when a neighboring header unmounts', () => {
    const shell = (headers: string[]) => (
      <MemoryRouter initialEntries={['/equipes']}>
        {headers.map((id) => (
          <header key={id} id={id}>
            <WorkersLauncherSlot />
          </header>
        ))}
        <WorkersLauncher />
      </MemoryRouter>
    );
    const view = render(shell(['a', 'b']));
    const header = () => screen.getByRole('button', { name: label }).closest('header')?.id;
    expect(header()).toBe('a');
    view.rerender(shell(['a']));
    expect(header()).toBe('a');
    view.rerender(shell(['a', 'b']));
    expect(header()).toBe('a');
    view.rerender(shell(['b']));
    expect(header()).toBe('b');
    view.rerender(shell([]));
    expect(document.querySelector('[data-workers-launcher]')).toBeNull();
  });
});
