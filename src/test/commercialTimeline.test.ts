import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  civilDay,
  indexTimeline,
  type Movement,
  type TimelineData,
} from '../features/commercial-map/timeline/timeline';
import { createReplaySession } from '../features/commercial-map/timeline/replaySession';

const born = '2020-11-01T01:00:00Z',
  opened = '2020-11-02T02:59:59Z',
  firstSign = '2020-11-02T03:00:00Z',
  signed = '2020-11-10T15:00:00Z';
function history(): TimelineData {
  const data: TimelineData = {
    lots: [],
    shapes: [],
    events: [],
    states: [],
    asOf: '2020-11-12T15:09:00Z',
    firstAt: opened,
    undatedSales: 0,
    unverifiedCompletions: 0,
  };
  for (const lot of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
    data.lots.push({
      id: lot,
      sector: lot === 'B' ? 'exporural' : 'espaco-automovel',
      born,
      retired: null,
      current: 'SOLD',
      conflict: false,
    });
    data.shapes.push({
      lot,
      since: born,
      until: null,
      rings: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
        ],
      ],
      height: 0.1,
    });
    const order = 'ABCD'.includes(lot) ? 'order1' : 'order' + lot;
    const company = 'ABCDE'.includes(lot) ? 'canonical-1' : lot === 'F' ? 'canonical-2' : null;
    const item = (at: string, kind: Movement['kind']) => ({
      lot,
      order,
      company,
      name: company ? 'Mesmo nome' : null,
      at,
      kind,
    });
    data.events.push(
      item(opened, 'open'),
      item(lot === 'A' ? firstSign : signed, 'signed'),
      item(signed, 'completed'),
    );
    data.states.push(
      { lot, status: 'AVAILABLE', at: born },
      { lot, status: 'SALE_OPEN', at: opened },
      { lot, status: 'SOLD', at: lot === 'A' ? firstSign : signed },
    );
  }
  return data;
}
describe('Linha do tempo comercial', () => {
  afterEach(() => vi.useRealTimers());
  it('reconstrói o início, a virada civil, a assinatura parcial e os dias sem movimento', () => {
    const index = indexTimeline(history());
    expect(civilDay(opened)).toBe('2020-11-01');
    expect(civilDay(firstSign)).toBe('2020-11-02');
    expect(index.frame(0).sold).toBe(0);
    expect(index.frame(1).opened).toBe(4);
    expect(index.frame(2)).toMatchObject({ sold: 1, signed: 1, completed: 0 });
    expect(index.frame(3)).toMatchObject({ sold: 1, cards: [], changed: new Set() });
    expect(index.frame(10)).toMatchObject({ sold: 7, completed: 4, covered: 7, signed: 6 });
    expect(index.frame(1).polygons.every((p) => p.status === 'SALE_OPEN')).toBe(true);
  });
  it('conta IDs distintos, pedidos multissetor, homônimos e registros sem identidade', () => {
    const d = history();
    d.lots.push({ ...d.lots[6], id: 'H' });
    d.events.push({ ...d.events[d.events.length - 1], lot: 'H', order: 'unknown-order' });
    const f = indexTimeline(d).frame(10);
    expect(f.cards).toHaveLength(5);
    expect(f.cards.find((c) => c.id === 'order1')).toMatchObject({
      completed: 1,
      lots: ['A', 'B', 'C', 'D'],
      sectors: ['espaco-automovel', 'exporural'],
    });
    expect(f.cards.find((c) => c.id === 'orderE')).toMatchObject({ name: 'Mesmo nome', lots: ['E'] });
    expect(f.cards.find((c) => c.id === 'orderF').name).toBe('Mesmo nome');
    expect(f.cards.filter((c) => c.name === 'Empresa não identificada')).toHaveLength(2);
  });
  it('usa o azul no fechamento quando registro e assinatura ocorrem no mesmo dia civil', () => {
    const data = history();
    const at = '2020-11-02T02:59:59.900Z';
    data.states.find((s) => s.lot === 'A' && s.status === 'SOLD')!.at = at;
    data.events.find((e) => e.lot === 'A' && e.kind === 'signed')!.at = at;
    const frame = indexTimeline(data).frame(1);
    expect(frame.polygons.find((p) => p.shape.lot === 'A')?.status).toBe('SOLD');
    expect(frame).toMatchObject({ signed: 1, completed: 0 });
  });
  it('cancelamento, revenda no mesmo dia, cessão e geometria substituída', () => {
    const d = history(),
      at = '2020-11-11T12:00Z',
      later = '2020-11-11T13:00Z';
    d.events.push(
      { lot: 'A', order: 'order1', at, kind: 'cancelled', company: 'canonical-1', name: 'Mesmo nome' },
      { lot: 'A', order: 'resale', at: later, kind: 'open', company: 'new', name: 'Nova' },
    );
    d.states.push(
      { lot: 'A', at, status: 'AVAILABLE' },
      { lot: 'A', at: later, status: 'SALE_OPEN' },
      { lot: 'D', at, status: 'CEDED' },
    );
    d.shapes[0].until = at;
    d.shapes.push({ ...d.shapes[0], since: at, until: null, height: 0.15 });
    const index = indexTimeline(d),
      f = index.frame(11);
    expect(f).toMatchObject({ sold: 5, completed: 0, opened: 1 });
    expect(f.polygons.find((p) => p.shape.lot === 'A')).toMatchObject({
      status: 'SALE_OPEN',
      shape: { height: 0.15 },
    });
    expect(index.frame(10).polygons[0].shape.height).toBe(0.1);
    expect(f.polygons.find((p) => p.shape.lot === 'D').status).toBe('CEDED');
  });
  it('expõe lacunas, concilia o estoque atual e não projeta cadastro posterior', () => {
    const d = history();
    d.states = d.states.filter((s) => s.lot !== 'B');
    d.shapes[0].since = signed;
    d.undatedSales = 1;
    d.firstAt = null;
    d.lots[0].current = 'BLOCKED';
    expect(indexTimeline(d).frame(0)).toMatchObject({ unmatched: 1, conflicts: 1, date: '2020-11-12' });
    d.firstAt = opened;
    const f = indexTimeline(d).frame(1);
    expect(f).toMatchObject({ unknown: 1, missingShapes: 1 });
    expect(f.polygons.some((p) => p.shape.lot === 'A')).toBe(false);
  });
  it('pausa no Dia 10, preserva o quadro e só continua após novo intervalo completo', () => {
    vi.useFakeTimers();
    const session = createReplaySession();
    session.ready(history());
    expect(session.store.getState().playing).toBe(false);
    session.move(9);
    session.play();
    vi.advanceTimersByTime(2400);
    session.pause();
    const paused = session.store.getState().frame;
    expect(paused.day).toBe(10);
    vi.advanceTimersByTime(10000);
    expect(session.store.getState().frame).toBe(paused);
    session.select('order1');
    session.move(10);
    expect(session.store.getState()).toMatchObject({ selected: 'order1', flash: new Set() });
    session.fix();
    session.play();
    vi.advanceTimersByTime(2399);
    expect(session.store.getState().frame.day).toBe(10);
    vi.advanceTimersByTime(1);
    expect(session.store.getState()).toMatchObject({ fixed: true, camera: null, frame: { day: 11 } });
    session.move(1);
    session.move(10);
    session.move(2);
    vi.advanceTimersByTime(10000);
    expect(session.store.getState()).toMatchObject({ playing: false, frame: { day: 2, sold: 1 } });
    session.play();
    session.select('order1');
    vi.advanceTimersByTime(3000);
    expect(session.store.getState().frame.day).toBe(2);
    session.dispose();
  });
});
