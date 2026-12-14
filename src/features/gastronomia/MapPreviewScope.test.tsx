import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, useLocation } from '@/lib/app-router';
import { MemoryRouter } from '@/lib/app-router-testing';
import { describe, expect, it, vi } from 'vitest';
import { DashboardMapSlot, GastroMapPreviewScope } from './MapPreviewScope';

const fixture = vi.hoisted(() => ({ allowed: true, user: 'account-a', mounts: 0, unmounts: 0 }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: fixture.user } }) }));
vi.mock('./context', () => ({
  useGastroContext: () => ({
    isSuccess: true,
    isFetchedAfterMount: true,
    data: fixture.allowed
      ? {
          project_id: 'project',
          org_id: 'org',
          edition: 2028,
          starts_on: null,
          ends_on: null,
          version: 1,
        }
      : null,
  }),
}));
vi.mock('./DashboardMap', () => ({
  default: function MapProbe() {
    const [selected, setSelected] = useState(false);
    useEffect(() => {
      fixture.mounts++;
      return () => {
        fixture.unmounts++;
      };
    }, []);
    return <button onClick={() => setSelected(true)}>{selected ? 'Alameda selecionada' : 'Selecionar Alameda'}</button>;
  },
}));

function Pages() {
  const { pathname } = useLocation();
  return (
    <>
      <nav>
        {['fornecedores', 'dashboard', 'agenda', 'equipe', 'mapa-comercial'].map((menu) => (
          <Link key={menu} to={'/comissoes/gastronomia/' + menu}>
            {menu}
          </Link>
        ))}
        <Link to="/portal">portal</Link>
      </nav>
      {pathname.endsWith('/dashboard') && <DashboardMapSlot />}
    </>
  );
}
describe('mapa persistente da Gastronomia', () => {
  it('inicia fora do painel, preserva a instância e a seleção, limpa ao revogar, trocar de conta ou sair', async () => {
    const client = new QueryClient();
    const tree = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/comissoes/gastronomia/fornecedores']}>
          <GastroMapPreviewScope>
            <Pages />
          </GastroMapPreviewScope>
        </MemoryRouter>
      </QueryClientProvider>
    );
    const view = render(tree());
    await waitFor(() => expect(fixture.mounts).toBe(1));
    expect(screen.queryByRole('button', { name: 'Selecionar Alameda' })).toBeNull();
    fireEvent.click(screen.getByText('dashboard'));
    const original = await screen.findByRole('button', { name: 'Selecionar Alameda' });
    fireEvent.click(original);
    for (const name of ['agenda', 'fornecedores', 'equipe', 'mapa-comercial']) {
      fireEvent.click(screen.getByText(name));
      expect(screen.queryByRole('button', { name: 'Alameda selecionada' })).toBeNull();
      fireEvent.click(screen.getByText('dashboard'));
      expect(await screen.findByRole('button', { name: 'Alameda selecionada' })).toBe(original);
    }
    client.setQueryData(['gastronomia', fixture.user, 'project', 'aerial-preview'], { points: ['private'] });
    fixture.allowed = false;
    view.rerender(tree());
    expect(screen.queryByRole('button', { name: 'Alameda selecionada' })).toBeNull();
    expect(client.getQueryData(['gastronomia', fixture.user, 'project', 'aerial-preview'])).toBeUndefined();
    fixture.allowed = true;
    view.rerender(tree());
    expect(await screen.findByRole('button', { name: 'Selecionar Alameda' })).not.toBe(original);
    fixture.user = 'account-b';
    view.rerender(tree());
    await waitFor(() => expect(fixture.mounts).toBe(3));
    fireEvent.click(screen.getByText('portal'));
    await waitFor(() => expect(fixture.unmounts).toBe(3));
  });
});
