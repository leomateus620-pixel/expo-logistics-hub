import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_MAP_PREFERENCES, type MapPreferences } from './mapPreferences';
import { MapPreferencesDialog } from './MapPreferencesDialog';

const fixture = vi.hoisted(() => ({ user: 'account-a', load: vi.fn(), save: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: fixture.user } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({
    select: () => ({ eq: (_key: string, user: string) => ({ limit: () => ({ abortSignal: () => fixture.load(user) }) }) }),
    upsert: (row: MapPreferences & { user_id: string }) => ({ select: () => ({ abortSignal: () => ({ single: () => fixture.save(row) }) }) }),
  }) },
}));
afterEach(cleanup);

it('confirms the write before closing and restores the choices only for their owner', async () => {
  const rows = new Map<string, MapPreferences>();
  fixture.load.mockImplementation(async (user: string) => ({ data: rows.has(user) ? [rows.get(user)] : [], error: null }));
  fixture.save.mockResolvedValueOnce({ data: null, error: { status: 503 } }).mockImplementation(async ({ user_id, ...values }) => {
    rows.set(user_id, values);
    return { data: values, error: null };
  });
  function open(user: string) {
    fixture.user = user;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MapPreferencesDialog /></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Configurar Mapa Comercial' }));
  }
  open('account-a');
  fireEvent.change(await screen.findByLabelText('Qualidade ao abrir'), { target: { value: 'fluidity' } });
  fireEvent.change(screen.getByLabelText('Cor do mapa'), { target: { value: 'classic' } });
  fireEvent.click(screen.getByRole('switch', { name: 'Rede hidrológica' }));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar preferências' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('confirmar o salvamento');
  expect(rows.size).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Salvar preferências' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  cleanup();
  open('account-a');
  expect(await screen.findByLabelText('Cor do mapa')).toHaveValue('classic');
  expect(screen.getByRole('switch', { name: 'Rede hidrológica' })).not.toBeChecked();
  expect(screen.getByRole('switch', { name: 'Modo chuva' })).toBeChecked();
  cleanup();
  open('account-b');
  expect(await screen.findByLabelText('Qualidade ao abrir')).toHaveValue(DEFAULT_MAP_PREFERENCES.quality);
  expect(screen.getByRole('switch', { name: 'Rede hidrológica' })).toBeChecked();
});
