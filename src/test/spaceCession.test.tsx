import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { LotCessionAction, CreateCession } from '@/features/commercial-map/cessions/CreateCession';
import { registerCession, pendingCession } from '@/features/commercial-map/cessions/cessionService';
import { useSalesStore } from '@/features/commercial-map/sales/useSalesSelection';
import type { CommercialLot, MapEntity } from '@/features/commercial-map/types';
import { externalLotStatusValue } from '@/features/commercial-map/utils/externalLotStatus';
import { publicAvailability } from '@/features/commercial-map/public/publicAvailability';
import { resolveDashboardLotValue } from '@/features/commercial-map/dashboard/commercialDashboardAnalytics';
import { matchesExhibitor, type CommercialExhibitor } from '@/features/commercial-map/sales/exhibitorService';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'seller' } }) }));
vi.mock('@/features/commercial-map/sales/salesEligibility', () => ({
  useLotEligibility: () => ({ eligible: new Set(['a', 'b', 'c', 'd']), query: { data: [] } }),
}));
vi.mock('@/features/commercial-map/queries/commercialMapRefresh', () => ({
  scheduleCommercialMapRefresh: vi.fn(),
}));
vi.mock('@/features/commercial-map/sales/components/ExhibitorBookDialog', () => ({
  ExhibitorBookDialog: () => null,
}));
const lots = ['a', 'b', 'c', 'd'].map((id, i) => ({
  id,
  entityId: 'entity-' + id,
  publicIdentifier: 'Lot-' + id,
  lotNumber: String(i + 1),
  block: i ? 'V' : 'S',
  officialAreaSqm: 450,
  displayName: 'Lote ' + id,
  status: 'AVAILABLE',
  commercialUnit: 'SQUARE_METER',
})) as CommercialLot[];
const entities = lots.map((l, i) => ({
  id: l.entityId,
  projectId: i === 3 ? 'other' : 'p',
  publicIdentifier: l.publicIdentifier,
  classification: 'SELLABLE_LOT',
  segmentId: 'exporural',
  segmentSource: 'database',
  isSellable: true,
  metadata: {},
  geometry: {
    coordinates: [
      [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
        [0, 0],
      ],
    ],
    type: 'Polygon',
  },
})) as unknown as MapEntity[];
const props = { projectId: 'p', lots, entities, onRegistered: vi.fn() };
beforeEach(() => {
  vi.clearAllMocks();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  useSalesStore.setState({
    selection: ['b', 'c'].map((lotId) => ({ lotId })) as ReturnType<
      typeof useSalesStore.getState
    >['selection'],
  });
});

it('starts from the sidebar UUID and only removes confirmed lots from an unrelated cart', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LotCessionAction {...props} lot={lots[0]} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('Ceder espaço'));
  expect(screen.getByText('Lot-a')).toBeVisible();
  expect(screen.getByText('Lot-b')).not.toBeVisible();
  expect(screen.queryByText('Lot-d')).toBeNull();
  fireEvent.click(screen.getByText('Cancelar'));
  expect(useSalesStore.getState().selection.map((l) => l.lotId)).toEqual(['b', 'c']);
  fireEvent.click(screen.getByText('Ceder espaço'));
  fireEvent.click(screen.getByText('Adicionar lotes'));
  fireEvent.click(screen.getByText('Lot-b'));
  fireEvent.click(screen.getByText('Uso FenaSoja'));
  fireEvent.change(screen.getByLabelText('Finalidade'), { target: { value: 'Palco' } });
  fireEvent.click(screen.getByText(/Revisar cessão · 2/));
  expect(screen.getByText(/2 lotes · 900/)).toBeVisible();
  expect(screen.getByText('Valor da cessão · R$ 0,00')).toBeVisible();
  rpc.mockImplementationOnce((_, args) => Promise.resolve({ data: args.p_id }));
  fireEvent.click(screen.getByText('Registrar e abrir contrato'));
  await waitFor(() => expect(props.onRegistered).toHaveBeenCalledTimes(1));
  expect(rpc).toHaveBeenCalledWith('register_fair_space_cession', {
    p_id: expect.any(String),
    p_project: 'p',
    p_purpose: 'Palco',
    p_lots: ['a', 'b'],
  });
  expect(useSalesStore.getState().selection.map((l) => l.lotId)).toEqual(['c']);
});
it('preserves explicit Sales selection and never infers a fair marker from a name', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CreateCession {...props} operatorId="seller" initialLotIds={['b', 'c']} onClose={vi.fn()} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText('Beneficiário'), { target: { value: 'Fenasoja' } });
  fireEvent.change(screen.getByLabelText('Finalidade'), { target: { value: 'Projeto' } });
  fireEvent.click(screen.getByText(/Revisar cessão · 2/));
  rpc.mockImplementationOnce((_, args) => Promise.resolve({ data: args.p_id }));
  fireEvent.click(screen.getByText('Registrar e abrir contrato'));
  await waitFor(() => expect(props.onRegistered).toHaveBeenCalled());
  expect(rpc).toHaveBeenCalledWith(
    'register_space_cession',
    expect.objectContaining({ p_beneficiary: 'Fenasoja', p_lots: ['b', 'c'] }),
  );
});
it('keeps one recoverable intent per project and operator', async () => {
  const intent = {
    id: 'k',
    projectId: 'p',
    operatorId: 'x',
    fair: false,
    beneficiary: 'A',
    purpose: 'Evento',
    exhibitor: null,
    lots: ['a'],
  };
  rpc.mockRejectedValueOnce(new Error('network'));
  await expect(registerCession(intent)).rejects.toThrow();
  expect(pendingCession('p', 'x')).toBe(intent);
  expect(pendingCession('p', 'seller')).toBeUndefined();
  expect(pendingCession('q', 'x')).toBeUndefined();
  await expect(registerCession({ ...intent, id: 'z' })).rejects.toThrow('anterior');
  rpc.mockResolvedValueOnce({ data: 'k' });
  await registerCession(intent);
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[0]);
  expect(pendingCession('p', 'x')).toBeUndefined();
});
it('keeps both cession markers on plain turf and reserves hatching for sales', () => {
  for (const marker of [null, 'FENASOJA'] as const) {
    expect(externalLotStatusValue(entities[0], {
      ...lots[0],
      status: 'CEDED',
      cession: { marker, beneficiary: marker ? 'Fenasoja' : 'Instituição', purpose: 'Espaço' },
    })).toBe(0);
  }
  expect(externalLotStatusValue(entities[0], lots[0])).toBe(0);
  expect(externalLotStatusValue(entities[0], { ...lots[0], status: 'SALE_OPEN' })).toBe(1);
  expect(externalLotStatusValue(entities[0], { ...lots[0], status: 'SOLD' })).toBe(2);
});

it('retains the public cession status and excludes both prices', () => {
  const ceded: CommercialLot = {
    ...lots[0],
    status: 'CEDED',
    cession: { marker: null, beneficiary: 'Instituição', purpose: 'Espaço' },
  };
  expect(publicAvailability('UNAVAILABLE', ceded.cession ?? undefined)).toBe('CEDED');
  expect(resolveDashboardLotValue(ceded, 'RENOVACAO')).toBeNull();
  expect(resolveDashboardLotValue(ceded, 'SEGUNDA_ETAPA')).toBeNull();
  expect(matchesExhibitor({ name: 'UNIJUÍ CAMPUS SANTA ROSA' } as CommercialExhibitor, 'UNIJUI')).toBe(true);
});
