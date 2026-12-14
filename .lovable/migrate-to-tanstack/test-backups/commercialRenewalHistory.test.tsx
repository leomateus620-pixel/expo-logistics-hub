import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommercialRenewalHistory } from '@/features/commercial-map/dashboard/CommercialRenewalHistory';

const database = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: database }));

const firstSale = {
  order: 'first-order',
  company: 'first-company',
  name: 'Empresa Araucária',
  state: 'Registrada',
  sales: 1,
  lots: 4,
  signatures: 0,
  cancelledLots: 0,
  refs: ['Q-S-08', 'Q-S-09', 'Q-S-10', 'Q-S-11'],
};
const peakSales = Array.from({ length: 36 }, (_, index) => ({
  ...firstSale,
  order: `peak-order-${index}`,
  company: `peak-company-${Math.floor(index / 2)}`,
  name: `Empresa Ipê ${Math.floor(index / 2) + 1}`,
  lots: index === 0 ? 8 : 2,
  refs: ['Q-J-13'],
}));
const lateSignature = {
  ...firstSale,
  state: 'Assinatura confirmada',
  sales: 0,
  lots: 0,
  signatures: 1,
};
const days = Array.from({ length: 61 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10);
  const records = date === '2026-10-01' ? [firstSale]
    : date === '2026-10-07' ? peakSales
    : date === '2026-11-01' ? [lateSignature] : [];
  return {
    day: date,
    records,
    sales: records.reduce((sum, record) => sum + record.sales, 0),
    lots: records.reduce((sum, record) => sum + record.lots, 0),
    signatures: records.reduce((sum, record) => sum + record.signatures, 0),
  };
});
const history = {
  start: '2026-10-01',
  end: '2026-11-30',
  firstSale: '2026-10-01',
  days,
  afterWindow: [],
  coverage: { unplacedLots: 0, legacyWithoutConfirmation: 0, salesWithoutStage: 0 },
};

beforeEach(() => {
  database.rpc.mockReset().mockResolvedValue({ data: history, error: null });
});

function mountHistory(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const user = userEvent.setup();
  render(<QueryClientProvider client={client}><CommercialRenewalHistory projectId="edition-2028" /></QueryClientProvider>);
  return user;
}

async function openHistory(client?: QueryClient) {
  const user = mountHistory(client);
  expect(database.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Histórico da Renovação' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Histórico da Renovação' }));
  await dialog.findByRole('figure', { name: /Gráfico de expositores/i });
  expect(database.rpc).toHaveBeenCalledExactlyOnceWith('commercial_renewal_history', { p_project_id: 'edition-2028' });
  return { user, dialog };
}

describe('Histórico da Renovação', () => {
  it('atualiza dezembro até a última data com movimento e mantém expositores únicos no total', async () => {
    const client = new QueryClient();
    const { user, dialog } = await openHistory(client);
    expect(dialog.queryByRole('button', { name: /^1 de dez/i })).not.toBeInTheDocument();
    const extension = [
      { day: '2026-12-01', sales: 0, lots: 0, signatures: 0, records: [] },
      { day: '2026-12-02', sales: 2, lots: 3, signatures: 1, records: [
        { ...firstSale, order: 'retorno-dezembro', lots: 2 },
        { ...firstSale, order: 'novo-dezembro', company: 'novo-expositor', lots: 1, signatures: 1 },
      ] },
    ];
    database.rpc.mockResolvedValue({ data: { ...history, end: '2026-12-02', days: [...days, ...extension] }, error: null });
    await act(async () => { await client.invalidateQueries({ queryKey: ['commercial-renewal-history'] }); });
    const december = await dialog.findByRole('button', { name: /^2 de dez.*2 expositores/i });
    expect(dialog.getByRole('button', { name: /Expositores com vendas 20 39 vendas registradas/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /Lotes vinculados 85/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /Assinaturas confirmadas 2/ })).toBeVisible();
    expect(dialog.queryByRole('button', { name: /^15 de dez/i })).not.toBeInTheDocument();
    await user.click(december);
    expect(december).toHaveAttribute('aria-pressed', 'true');

    database.rpc.mockResolvedValue({ data: history, error: null });
    await act(async () => { await client.invalidateQueries({ queryKey: ['commercial-renewal-history'] }); });
    expect(await dialog.findByRole('button', { name: /^30 de nov/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens on the chart and updates the daily scale when switching metrics', async () => {
    const { user, dialog } = await openHistory();
    expect(dialog.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true');
    expect(dialog.getByRole('tab', { name: 'Tabela' })).toBeVisible();
    expect(dialog.queryByRole('table')).not.toBeInTheDocument();

    const totals = within(dialog.getByRole('group', { name: /Totais do período/ }));
    expect(totals.getByRole('button', { name: /Expositores com vendas 19 37 vendas registradas Pico 18/ })).toHaveAttribute('aria-pressed', 'true');
    await user.click(totals.getByRole('button', { name: /Lotes vinculados 82 Pico 78/ }));
    expect(dialog.getByRole('button', { name: /7 de out.*78.*lote.*pico/i })).toBeInTheDocument();
    await user.click(totals.getByRole('button', { name: /Assinaturas confirmadas 1 Pico 1/ }));
    expect(dialog.getByRole('button', { name: /1 de nov.*1.*assinatura.*pico/i })).toBeInTheDocument();
  });

  it('previews days without replacing the retained day until clicked', async () => {
    const { user, dialog } = await openHistory();
    const first = dialog.getByRole('button', { name: /^1 de out.*1.*expositor/i });
    const peak = dialog.getByRole('button', { name: /^7 de out.*18.*expositor/i });
    const empty = dialog.getByRole('button', { name: /^8 de out.*0.*expositor/i });

    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'true');
    const chart = within(dialog.getByRole('figure', { name: /Gráfico de expositores/ }));
    await user.hover(peak);
    expect(chart.getByText('Pico', { exact: true })).toBeVisible();
    await user.hover(empty);
    expect(chart.getByText(/^8 de out/)).toBeVisible();
    expect(chart.queryByText('Pico', { exact: true })).not.toBeInTheDocument();
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(empty).toHaveAttribute('aria-pressed', 'false');
    await user.hover(chart.getByText('59 dias sem expositores'));
    expect(chart.getByText(/^1 de out/)).toBeVisible();
    expect(first).toHaveAttribute('aria-pressed', 'true');

    await user.click(peak);
    expect(peak).toHaveAttribute('aria-pressed', 'true');
    expect(first).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard('{ArrowRight}');
    expect(empty).toHaveFocus();
    expect(peak).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Enter}');
    expect(empty).toHaveAttribute('aria-pressed', 'true');
    expect(dialog.getByText('Sem movimento registrado.')).toBeVisible();

    await user.pointer({ keys: '[TouchA]', target: peak });
    expect(peak).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows all dates in the table and preserves the selected date when returning to the chart', async () => {
    const { user, dialog } = await openHistory();
    await user.click(dialog.getByRole('tab', { name: 'Tabela' }));
    const table = within(dialog.getByRole('table'));
    const dailyRows = table.getAllByRole('row').filter((row) => within(row).queryAllByRole('cell').length > 0);
    expect(dailyRows).toHaveLength(61);
    const signatureDay = dailyRows[31];
    expect(within(signatureDay).getAllByRole('cell').slice(0, 3).map((cell) => cell.textContent?.trim())).toEqual(['0', '0', '1']);
    await user.click(within(signatureDay).getByRole('button'));
    await user.click(dialog.getByRole('tab', { name: 'Gráfico' }));
    expect(dialog.getByRole('button', { name: /^1 de nov.*0.*expositor/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens weekly exhibitors from the miniature and pins an individual day from the selected week', async () => {
    const { user, dialog } = await openHistory();
    await user.click(dialog.getByRole('button', { name: /Explorar expositores por semana/i }));
    expect(dialog.getByRole('tab', { name: 'Explorar' })).toHaveAttribute('aria-selected', 'true');
    const exploration = within(dialog.getByRole('tabpanel', { name: 'Explorar' }));
    const heading = exploration.getByRole('heading', { name: 'Expositores por semana' });
    await waitFor(() => expect(heading).toHaveFocus());

    await user.click(exploration.getByRole('button', { name: /Ver dias de 1 de out.*1 expositor na semana/i }));
    expect(exploration.getByRole('button', { name: /Ver 1 de out.*1 expositor/i })).toBeVisible();
    expect(exploration.queryByRole('button', { name: /Ver 7 de out.*18 expositores/i })).not.toBeInTheDocument();
    await user.click(exploration.getByRole('button', { name: /Ver dias de 5 de out.*18 expositores na semana/i }));
    await user.click(exploration.getByRole('button', { name: /Ver 7 de out.*18 expositores/i }));
    expect(dialog.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true');
    const pinned = dialog.getByRole('button', { name: /^7 de out.*18 expositores/i });
    expect(pinned).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(pinned).toHaveFocus());
  });

  it('opens the lots calendar and lets a zero-lot day be selected', async () => {
    const { user, dialog } = await openHistory();
    await user.click(dialog.getByRole('button', { name: /Explorar calendário de lotes/i }));
    const exploration = within(dialog.getByRole('tabpanel', { name: 'Explorar' }));
    expect(exploration.getByRole('heading', { name: 'Calendário de lotes' })).toBeVisible();
    expect(exploration.getByRole('button', { name: /Ver 7 de out.*78 lotes/i })).toBeVisible();

    await user.click(exploration.getByRole('button', { name: /Ver 8 de out.*0 lotes/i }));
    expect(dialog.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true');
    expect(dialog.getByRole('button', { name: /^8 de out.*0 lotes/i })).toHaveAttribute('aria-pressed', 'true');
    expect(dialog.getByText('Sem movimento registrado.')).toBeVisible();
  });

  it('opens the cumulative signatures view and drills down to the confirmation date', async () => {
    const { user, dialog } = await openHistory();
    await user.click(dialog.getByRole('button', { name: /Explorar assinaturas acumuladas/i }));
    const exploration = within(dialog.getByRole('tabpanel', { name: 'Explorar' }));
    expect(exploration.getByRole('heading', { name: 'Assinaturas acumuladas' })).toBeVisible();

    await user.click(exploration.getByRole('button', { name: /Ver dias de 26 de out.*1 assinaturas? na semana/i }));
    expect(exploration.getByText(/1 no acumulado/)).toBeVisible();
    await user.click(exploration.getByRole('button', { name: /Ver 1 de nov.*1 assinatura/i }));
    expect(dialog.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true');
    expect(dialog.getByRole('button', { name: /^1 de nov.*1 assinatura/i })).toHaveAttribute('aria-pressed', 'true');
    const day = within(dialog.getByRole('region', { name: 'Dia selecionado' }));
    expect(day.getByRole('button', { name: 'Assinaturas confirmadas do dia, 1' })).toBeVisible();
    expect(day.queryByRole('button', { name: /Expositores com vendas do dia/ })).not.toBeInTheDocument();
  });

  it('shows the public source and adjacent report days without changing the selected date metrics', async () => {
    const { user, dialog } = await openHistory();
    await user.click(dialog.getByRole('tab', { name: 'Tabela' }));
    await user.click(dialog.getByRole('button', { name: /Selecionar 4 de outubro.*com contexto/i }));
    const day = within(dialog.getByRole('region', { name: 'Dia selecionado' }));
    expect(day.getByText('Sem movimento registrado.')).toBeVisible();
    await user.click(day.getByText('Contexto da data', { exact: true }));

    const source = day.getByRole('link', { name: 'Tribunal Superior Eleitoral' });
    expect(source).toHaveAttribute('href', expect.stringMatching(/^https:\/\/www\.tse\.jus\.br\//));
    const nearby = within(day.getByRole('table', { name: 'Movimento em torno da data' }));
    expect(nearby.getAllByRole('rowheader').map((date) => date.textContent)).toEqual(['3 de out.', '4 de out.', '5 de out.']);
    expect(within(nearby.getByRole('rowheader', { name: '4 de out.' }).closest('tr')!).getAllByRole('cell')
      .map((cell) => cell.textContent)).toEqual(['0', '0', '0']);
    expect(day.getByText(/A relação com as vendas precisa ser investigada/)).toBeVisible();
  });

  it('reveals the company and all lot references only when pressing the selected sale’s icon', async () => {
    const { user, dialog } = await openHistory();
    await user.click(dialog.getByRole('button', { name: /^1 de out.*1.*expositor/i }));
    const day = within(dialog.getByRole('region', { name: 'Dia selecionado' }));
    const sales = day.getByRole('button', { name: 'Expositores com vendas do dia, 1' });
    expect(sales).toHaveAttribute('aria-expanded', 'false');
    expect(day.queryByRole('table')).not.toBeInTheDocument();

    await user.click(sales);
    expect(sales).toHaveAttribute('aria-expanded', 'true');
    const orders = within(day.getByRole('group', { name: 'Vendas por expositor' }));
    await user.click(orders.getByText('Empresa Araucária'));
    const sale = within(orders.getByRole('list', { name: 'Vendas vinculadas' }));
    expect(sale.getByRole('listitem')).toHaveTextContent('Quadra S · Lote 08');
    expect(sale.getByRole('listitem')).toHaveTextContent('Quadra S · Lote 11');

    await user.click(day.getByRole('button', { name: 'Próximo dia' }));
    expect(day.queryByRole('group', { name: 'Vendas por expositor' })).not.toBeInTheDocument();
    expect(day.getByText('Sem movimento registrado.')).toBeVisible();
  });

  it('counts exhibitors once across days, keeps same-name accounts separate, and exposes unlinked orders', async () => {
    const secondDayRecords = [
      { ...firstSale, order: 'repeat-order', refs: ['Q-S-25'] },
      { ...firstSale, order: 'other-order', company: 'other-company', refs: ['Q-J-07'] },
      { ...firstSale, order: 'legacy-without-company', company: 'legacy-without-company', refs: ['Q-J-09'] },
    ];
    database.rpc.mockResolvedValueOnce({ data: {
      ...history,
      days: days.map((day) => day.day === '2026-10-02' ? { ...day, sales: 3, records: secondDayRecords } : day),
    }, error: null });

    const { user, dialog } = await openHistory();
    expect(dialog.getByRole('button', { name: /Expositores com vendas 20 40 vendas registradas/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /^2 de out.*2 expositores/i })).toBeVisible();
    await user.click(dialog.getByRole('button', { name: /Explorar expositores por semana/i }));
    await user.click(dialog.getByRole('button', { name: /Ver dias de 1 de out.*2 expositores na semana/i }));
    await user.click(dialog.getByText('Expositores da semana', { exact: true }));
    const exhibitors = within(dialog.getByRole('group', { name: 'Vendas por expositor' }));
    expect(exhibitors.getAllByText('Empresa Araucária', { exact: true, selector: 'summary strong' })).toHaveLength(2);

    const multiSaleCount = exhibitors.getByText('2 vendas', { exact: true });
    await user.click(multiSaleCount);
    const repeated = within(within(multiSaleCount.closest('details')!).getByRole('list', { name: 'Vendas vinculadas' }));
    expect(repeated.getAllByRole('listitem')).toHaveLength(2);
    expect(repeated.getByText('Quadra S · Lote 25')).toBeVisible();
    expect(exhibitors.getByText('Vendas sem expositor vinculado')).toBeVisible();
    await user.click(dialog.getByText('Cobertura parcial dos dados'));
    expect(dialog.getByText(/1 · vendas sem expositor vinculado/)).toBeVisible();
  });
});
