import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createReplaySession } from '../features/commercial-map/timeline/replaySession';
import { TimelineControls } from '../features/commercial-map/timeline/TimelineControls';
import type { TimelineData } from '../features/commercial-map/timeline/timeline';

const data: TimelineData = {
  firstAt: '2020-01-01T12:00Z',
  asOf: '2020-01-12T15:00Z',
  lots: [],
  events: [],
  shapes: [],
  states: [],
  undatedSales: 0,
  unverifiedCompletions: 0,
};
afterEach(cleanup);
it('descarta o lote de dados atrasado de uma sessão anterior', async () => {
  let complete: (d: TimelineData) => void;
  const slow = vi.fn(
    (_project: string, _signal: AbortSignal) =>
      new Promise<TimelineData>((resolve) => {
        complete = resolve;
      }),
  );
  const onClose = vi.fn(),
    first = createReplaySession();
  const view = render(<TimelineControls session={first} project="anterior" load={slow} onClose={onClose} />);
  expect(screen.getByRole('status')).toHaveTextContent('Carregando');
  const second = createReplaySession(),
    load = vi.fn(async () => data);
  view.rerender(<TimelineControls session={second} project="novo" load={load} onClose={onClose} />);
  const slider = await screen.findByRole('slider');
  fireEvent.change(slider, { target: { value: '10' } });
  expect(slow.mock.calls[0][1].aborted).toBe(true);
  await act(async () => complete({ ...data, firstAt: null }));
  expect(screen.getByRole('heading', { name: '10 de janeiro de 2020' })).toBeInTheDocument();
  expect(first.store.getState().frame).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Ir para hoje' }));
  expect(screen.getByText(/Atualizado às 12:00:00/)).toBeInTheDocument();
});
it('distingue erro, repetição e dia sem venda', async () => {
  const session = createReplaySession(),
    load = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(data);
  render(<TimelineControls session={session} project="projeto" load={load} onClose={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Primeiro dia' }));
  expect(screen.getByText('Nenhuma venda neste dia.')).toBeInTheDocument();
  expect(screen.queryByText('Histórico incompleto')).toBeNull();
  expect(load).toHaveBeenCalledTimes(2);
});
