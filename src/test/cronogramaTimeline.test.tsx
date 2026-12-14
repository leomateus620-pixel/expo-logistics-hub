// @vitest-environment jsdom
import './cronogramaFormFixtures';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CronogramaTimelineBoard } from '@/components/cronograma-eventos/CronogramaTimelineBoard';
import { CronogramaViewTabs } from '@/components/cronograma-eventos/CronogramaViewTabs';
import { resolveCronogramaView } from '@/components/cronograma-eventos/cronogramaViews';
import { EventDrawer } from '@/components/cronograma-eventos/EventDrawer';
import type { CronogramaEvent, CronogramaFilters } from '@/components/cronograma-eventos/types';
import {
  buildCronogramaYearSummaries,
  getFirstRelevantMonthForYear,
  isCycleMonthKey,
} from '@/lib/cronograma-cycle';
import {
  buildCronogramaViewSearchParams,
  classifyCronogramaEvent,
  deriveOperationalStatus,
  filterTimelineEvents,
  getInitialTimelineMonth,
  getMonthOperationalSummary,
  getSubeventProgress,
  getTimelineSnapshot,
  getTodayKey,
  groupTimelineByMonth,
  partitionCronogramaEvents,
  resetCronogramaTemporalFilters,
} from '@/lib/cronograma-timeline';
import { resolveCronogramaReturnFocus } from '@/lib/cronograma-focus';

import { CronogramaShellProvider } from '@/components/cronograma-eventos/CronogramaShellContext';
import { CronogramaTemporalControls } from '@/components/cronograma-eventos/CronogramaTemporalControls';

vi.mock('@/components/cronograma-eventos/EventoAnexosSection', () => ({ EventoAnexosSection: () => null }));

const baseEvent: CronogramaEvent = {
  id: 'event-2026-july',
  sourceKey: 'official-event-2026-july',
  title: 'Reunião da Comissão Central',
  summary: 'Definição institucional da programação e dos responsáveis.',
  date: '2026-07-15',
  year: 2026,
  category: 'governanca',
  status: 'planned',
  priority: 'high',
  kind: 'meeting',
  owner: 'Comissão Central',
  commission: 'Comissão Central',
  location: 'Parque de Exposições',
  isOfficial: true,
  sourceSheet: 'Cronograma oficial 2026',
};

const cycleEvents: CronogramaEvent[] = [
  baseEvent,
  { ...baseEvent, id: 'event-2026-august', sourceKey: 'official-event-2026-august', title: 'Marco de agosto', date: '2026-08-10' },
  { ...baseEvent, id: 'event-2027-february', sourceKey: 'official-event-2027-february', title: 'Abertura do ciclo 2027', date: '2027-02-09', year: 2027 },
  { ...baseEvent, id: 'event-2028-january', sourceKey: 'official-event-2028-january', title: 'Reta final 2028', date: '2028-01-18', year: 2028 },
];

const undated2027: CronogramaEvent = {
  ...baseEvent,
  id: 'event-2027-undated',
  sourceKey: 'official-event-2027-undated',
  title: 'Definição contratual de 2027',
  date: null,
  year: 2027,
  status: 'undated',
};

const emptyFilters: CronogramaFilters = {
  query: '',
  year: 'all',
  month: 'all',
  category: 'all',
  status: 'all',
  priority: 'all',
  period: 'all',
  commission: 'all',
  owner: 'all',
  officialOnly: false,
  missingOwner: false,
  fromDate: '',
  toDate: '',
};

const scrollIntoView = vi.fn();
let observerRecords: Array<{ callback: IntersectionObserverCallback; observed: Set<Element> }> = [];

function setMediaMatches({ mobile = false, reducedMotion = false } = {}) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width') ? mobile : query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function triggerIntersection(target: Element, ratio = 0.8) {
  const record = [...observerRecords].reverse().find((item) => item.observed.has(target));
  if (!record) throw new Error('Elemento não observado');
  act(() => {
    record.callback([{
      target,
      isIntersecting: true,
      intersectionRatio: ratio,
    } as IntersectionObserverEntry], {} as IntersectionObserver);
  });
}

function renderTimeline(overrides: Partial<React.ComponentProps<typeof CronogramaTimelineBoard>> = {}) {
  return render(
    <CronogramaTimelineBoard
      events={cycleEvents}
      allEvents={cycleEvents}
      onOpen={vi.fn()}
      onClearFilters={vi.fn()}
      onReturnToFullCycle={vi.fn()}
      onOpenUndated={vi.fn()}
      todayKey="2026-07-14"
      {...overrides}
    />,
  );
}

beforeAll(() => {
  Object.defineProperty(window.HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView,
  });
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    value: (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 0),
  });
  Object.defineProperty(window, 'cancelAnimationFrame', {
    configurable: true,
    value: (id: number) => window.clearTimeout(id),
  });

  class IntersectionObserverMock {
    readonly record: { callback: IntersectionObserverCallback; observed: Set<Element> };

    constructor(callback: IntersectionObserverCallback) {
      this.record = { callback, observed: new Set() };
      observerRecords.push(this.record);
    }

    observe(element: Element) { this.record.observed.add(element); }
    disconnect() { this.record.observed.clear(); }
    unobserve(element: Element) { this.record.observed.delete(element); }
    takeRecords() { return []; }
  }

  Object.defineProperty(window, 'IntersectionObserver', {
    configurable: true,
    value: IntersectionObserverMock,
  });
});

beforeEach(() => {
  observerRecords = [];
  scrollIntoView.mockClear();
  setMediaMatches();
});

describe('domínio temporal do cronograma', () => {
  it('abre a Linha do tempo por padrão e preserva deep links de visões válidas', () => {
    expect(resolveCronogramaView(new URLSearchParams())).toBe('timeline');
    expect(resolveCronogramaView(new URLSearchParams('event=evento-1'))).toBe('timeline');
    expect(resolveCronogramaView(new URLSearchParams('view=year'))).toBe('timeline');
    expect(resolveCronogramaView(new URLSearchParams('view=overview'))).toBe('overview');
    expect(resolveCronogramaView(new URLSearchParams('view=timeline'))).toBe('timeline');
    expect(resolveCronogramaView(new URLSearchParams('timelineYear=2027&timelineMonth=2027-03'))).toBe('timeline');
    expect(resolveCronogramaView(new URLSearchParams('view=calendar'))).toBe('calendar');
  });

  it('deriva atrasos sem alterar estados finais ou itens sem data', () => {
    expect(deriveOperationalStatus(baseEvent, '2026-07-14')).toBe('planned');
    expect(deriveOperationalStatus({ ...baseEvent, date: '2026-07-13' }, '2026-07-14')).toBe('overdue');
    expect(deriveOperationalStatus({ ...baseEvent, date: '2026-07-13', endDate: '2026-07-14' }, '2026-07-14')).toBe('planned');
    expect(deriveOperationalStatus({ ...baseEvent, date: '2026-07-12', endDate: '2026-07-13' }, '2026-07-14')).toBe('overdue');
    expect(deriveOperationalStatus({ ...baseEvent, date: '2026-07-13', status: 'completed' }, '2026-07-14')).toBe('completed');
    expect(deriveOperationalStatus({ ...baseEvent, date: null }, '2026-07-14')).toBe('undated');
    expect(deriveOperationalStatus({ ...baseEvent, date: null, status: 'cancelled' }, '2026-07-14')).toBe('cancelled');
  });

  it('respeita a virada de dia no fuso de São Paulo', () => {
    expect(getTodayKey(new Date('2026-07-15T02:30:00.000Z'))).toBe('2026-07-14');
    expect(getTodayKey(new Date('2026-07-15T03:30:00.000Z'))).toBe('2026-07-15');
  });

  it('separa timeline, concluídos e pendências sem mutar o status persistido', () => {
    const yesterday = { ...baseEvent, id: 'yesterday', date: '2026-07-13', status: 'overdue' as const };
    const today = { ...baseEvent, id: 'today', date: '2026-07-14' };
    const futureCompleted = { ...baseEvent, id: 'future-completed', date: '2026-08-10', status: 'completed' as const };
    const undated = { ...baseEvent, id: 'undated', date: null, status: 'undated' as const };
    const completedWithoutDate = { ...undated, id: 'completed-without-date', status: 'completed' as const };
    const multiDayInProgress = { ...baseEvent, id: 'multi-day', date: '2026-07-13', endDate: '2026-07-14' };

    expect(classifyCronogramaEvent(yesterday, '2026-07-14')).toBe('completed');
    expect(classifyCronogramaEvent(today, '2026-07-14')).toBe('timeline');
    expect(classifyCronogramaEvent(futureCompleted, '2026-07-14')).toBe('completed');
    expect(classifyCronogramaEvent(undated, '2026-07-14')).toBe('undated');
    expect(classifyCronogramaEvent(completedWithoutDate, '2026-07-14')).toBe('completed');
    expect(classifyCronogramaEvent(multiDayInProgress, '2026-07-14')).toBe('timeline');

    const events = [yesterday, today, futureCompleted, undated, completedWithoutDate, multiDayInProgress];
    const originalStatuses = events.map((event) => event.status);
    const buckets = partitionCronogramaEvents(events, '2026-07-14');

    expect(buckets.timeline.map((event) => event.id)).toEqual(['today', 'multi-day']);
    expect(buckets.completed.map((event) => event.id)).toEqual(['yesterday', 'future-completed', 'completed-without-date']);
    expect(buckets.undated.map((event) => event.id)).toEqual(['undated']);
    expect(events.map((event) => event.status)).toEqual(originalStatuses);
  });

  it('mantém a Timeline explícita e reserva a URL canônica para o Dashboard', () => {
    const current = new URLSearchParams('view=completed&timelineYear=2026&timelineMonth=2026-07&event=evento-1');
    const next = buildCronogramaViewSearchParams(current, 'completed', 'timeline');

    expect(next.get('view')).toBeNull();
    expect(next.get('timelineYear')).toBeNull();
    expect(next.get('timelineMonth')).toBeNull();
    expect(next.get('event')).toBe('evento-1');
    expect(current.get('timelineYear')).toBe('2026');

    const dashboard = buildCronogramaViewSearchParams(next, 'timeline', 'overview');
    expect(dashboard.get('view')).toBe('overview');
    expect(dashboard.get('event')).toBe('evento-1');
  });

  it('preserva o período quando a visão selecionada não muda', () => {
    const current = new URLSearchParams('view=completed&timelineYear=2026&timelineMonth=2026-07');
    const next = buildCronogramaViewSearchParams(current, 'completed', 'completed');

    expect(next.get('timelineYear')).toBe('2026');
    expect(next.get('timelineMonth')).toBe('2026-07');
  });

  it('neutraliza filtros temporais incompatíveis ao trocar de visão', () => {
    const filters: CronogramaFilters = {
      query: 'comissão',
      year: 2028,
      month: 7,
      category: 'governanca',
      status: 'overdue',
      priority: 'high',
      period: '30days',
      commission: 'all',
      owner: 'all',
      officialOnly: true,
      missingOwner: false,
      fromDate: '2026-07-01',
      toDate: '2026-07-31',
    };

    expect(resetCronogramaTemporalFilters(filters)).toEqual({
      ...filters,
      month: 'all',
      period: 'all',
      fromDate: '',
      toDate: '',
    });
  });

  it('abre o mês atual ou o mês futuro mais próximo e agrupa em ordem cronológica', () => {
    const events = [
      { ...baseEvent, id: 'august', date: '2026-08-02' },
      { ...baseEvent, id: 'july', date: '2026-07-20' },
      { ...baseEvent, id: 'undated', date: null },
    ];
    expect(getInitialTimelineMonth(events, '2026-07-14')).toBe('2026-07');
    expect(Array.from(groupTimelineByMonth(events).keys())).toEqual(['2026-07', '2026-08']);
    expect(getInitialTimelineMonth(events.filter((event) => event.id !== 'july'), '2026-07-14')).toBe('2026-08');
  });

  it('escolhe o mês mais relevante de cada etapa do ciclo', () => {
    expect(getFirstRelevantMonthForYear(cycleEvents, 2026, '2026-07-14')).toBe('2026-07');
    expect(getFirstRelevantMonthForYear(cycleEvents, 2027, '2026-07-14')).toBe('2027-02');
    expect(getFirstRelevantMonthForYear(cycleEvents, 2026, '2028-07-14')).toBe('2026-08');
  });

  it('agrega totais reais e resultados filtrados por ano', () => {
    const summaries = buildCronogramaYearSummaries([...cycleEvents, undated2027], [baseEvent, undated2027]);
    expect(summaries.map(({ year, total, filtered, undatedFiltered }) => ({ year, total, filtered, undatedFiltered }))).toEqual([
      { year: 2026, total: 2, filtered: 1, undatedFiltered: 0 },
      { year: 2027, total: 2, filtered: 1, undatedFiltered: 1 },
      { year: 2028, total: 1, filtered: 0, undatedFiltered: 0 },
    ]);
  });

  it('recalcula o ciclo quando um evento muda de ano', () => {
    const before = buildCronogramaYearSummaries(cycleEvents, cycleEvents);
    const moved = cycleEvents.map((event) => event.id === baseEvent.id ? { ...event, year: 2027, date: '2027-07-15' } : event);
    const after = buildCronogramaYearSummaries(moved, moved);
    expect(before.find((item) => item.year === 2026)?.total).toBe(2);
    expect(after.find((item) => item.year === 2026)?.total).toBe(1);
    expect(after.find((item) => item.year === 2027)?.total).toBe(2);
  });

  it('valida meses persistidos no histórico da URL', () => {
    expect(isCycleMonthKey('2027-02')).toBe(true);
    expect(isCycleMonthKey('2029-02')).toBe(false);
    expect(isCycleMonthKey('2027-13')).toBe(false);
  });

  it('combina busca sem acento, período, responsabilidade e origem oficial', () => {
    const events = [
      baseEvent,
      { ...baseEvent, id: 'manual', title: 'Ação comercial', commission: 'Comercial', owner: undefined, isOfficial: false, date: '2026-08-20' },
    ];
    expect(filterTimelineEvents(events, { ...emptyFilters, query: 'comissao central' }, '2026-07-14')).toEqual([baseEvent]);
    expect(filterTimelineEvents(events, { ...emptyFilters, officialOnly: true }, '2026-07-14')).toEqual([baseEvent]);
    expect(filterTimelineEvents(events, { ...emptyFilters, missingOwner: true }, '2026-07-14')).toEqual([events[1]]);
    expect(filterTimelineEvents(events, { ...emptyFilters, period: '30days' }, '2026-07-14')).toEqual([baseEvent]);
    expect(filterTimelineEvents([
      baseEvent,
      { ...baseEvent, id: 'completed', status: 'completed' },
    ], { ...emptyFilters, period: 'upcoming' }, '2026-07-14')).toEqual([baseEvent]);
  });

  it('usa o prazo efetivo, e não apenas o rótulo persistido, nos totais de atraso', () => {
    const events = [
      { ...baseEvent, id: 'planned-overdue', date: '2026-07-12', status: 'planned' as const },
      { ...baseEvent, id: 'in-progress-overdue', date: '2026-07-13', status: 'in_progress' as const },
      { ...baseEvent, id: 'multi-day-active', date: '2026-07-12', endDate: '2026-07-14', status: 'in_progress' as const },
      { ...baseEvent, id: 'completed', date: '2026-07-12', status: 'completed' as const },
    ];

    expect(getMonthOperationalSummary(events, '2026-07-14')).toMatchObject({
      total: 4,
      completed: 1,
      overdue: 2,
    });
    expect(filterTimelineEvents(events, { ...emptyFilters, period: 'overdue' }, '2026-07-14')
      .map((event) => event.id)).toEqual(['planned-overdue', 'in-progress-overdue']);
  });

  it('calcula progresso de checklist e próxima ação oficial', () => {
    const event = {
      ...baseEvent,
      subevents: [
        { title: 'Concluído', status: 'completed' as const },
        { title: 'Pendente', status: 'planned' as const },
        { title: 'Cancelado', status: 'cancelled' as const },
      ],
    };
    expect(getSubeventProgress(event)).toEqual({ completed: 1, total: 2, percent: 50 });
    expect(getTimelineSnapshot([event], '2026-07-14')).toMatchObject({
      nextOfficialAction: event,
      overdue: 0,
      undated: 0,
    });
  });
});

describe('navegador do ciclo na linha do tempo', () => {
  it('renderiza ano atual, etapas, totais e mantém botões semanticamente focáveis', () => {
    renderTimeline();
    const cycle = screen.getByRole('group', { name: 'Ciclo 2026–2028' });
    const yearButtons = within(cycle).getAllByRole('button');
    expect(yearButtons).toHaveLength(3);
    expect(yearButtons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(yearButtons[0]).toHaveAccessibleName(/2026, etapa Estruturação, 2 eventos/i);
    expect(yearButtons[1]).toHaveAccessibleName(/2027, etapa Consolidação, 1 evento/i);
    yearButtons[1].focus();
    expect(yearButtons[1]).toHaveFocus();
  });

  it('seleciona 2027 e 2028 rapidamente, abre o mês correto e não limpa filtros', async () => {
    const onClearFilters = vi.fn();
    const onPositionChange = vi.fn();
    renderTimeline({ onClearFilters, onPositionChange });
    const preservedMonthNode = document.querySelector('[data-focus-key="month:2026-07"]');

    fireEvent.click(screen.getByRole('button', { name: /2027, etapa Consolidação/i }));
    expect(screen.getByRole('button', { name: /^2027, etapa/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Fevereiro de 2027').closest('[data-month]')).toHaveAttribute('data-active', 'true');

    fireEvent.click(screen.getByRole('button', { name: /2028, etapa Realização/i }));
    expect(screen.getByRole('button', { name: /^2028, etapa/i })).toHaveAttribute('aria-pressed', 'true');
    expect(onClearFilters).not.toHaveBeenCalled();
    expect(document.querySelector('[data-focus-key="month:2026-07"]')).toBe(preservedMonthNode);
    expect(onPositionChange).toHaveBeenLastCalledWith(expect.objectContaining({
      year: 2028,
      month: '2028-01',
      reason: 'year-select',
      replace: false,
    }));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
  });

  it('mostra contagem filtrada e recuperação explícita sem trocar o ano', () => {
    const onClearFilters = vi.fn();
    const onReturnToFullCycle = vi.fn();
    renderTimeline({
      events: cycleEvents.filter((event) => event.year === 2026),
      onClearFilters,
      onReturnToFullCycle,
    });

    const year2027 = screen.getByRole('button', { name: /2027, etapa Consolidação, 1 evento/i });
    expect(year2027).toBeEnabled();
    expect(year2027).toHaveTextContent('0/1');
    fireEvent.click(year2027);
    expect(screen.getByText('Nenhum evento encontrado em 2027 com os filtros atuais.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^2027, etapa/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Ver todo o ciclo' }));
    expect(onReturnToFullCycle).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Limpar filtros/i }));
    expect(onClearFilters).toHaveBeenCalledOnce();
  });

  it('distingue ano com eventos apenas sem data', () => {
    const onOpenUndated = vi.fn();
    renderTimeline({
      events: [undated2027],
      allEvents: [...cycleEvents, undated2027],
      requestedYear: 2027,
      onOpenUndated,
    });

    expect(screen.getByText('1 evento atende aos filtros, mas ainda não possui data.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver sem data' }));
    expect(onOpenUndated).toHaveBeenCalledOnce();
  });

  it('mantém anos sem eventos visíveis, identificados e indisponíveis', () => {
    renderTimeline({ events: [baseEvent], allEvents: [baseEvent] });
    const unavailableYear = screen.getByRole('button', {
      name: /2027, etapa Consolidação, 0 eventos/i,
    });
    expect(unavailableYear).toBeDisabled();
  });

  it('preserva o foco de uma URL válida mesmo quando o ano ficou sem eventos', async () => {
    const onPositionChange = vi.fn();
    renderTimeline({
      events: [baseEvent],
      allEvents: [baseEvent],
      requestedYear: 2027,
      onPositionChange,
    });

    expect(screen.getByRole('button', { name: /^2027, etapa/i })).toHaveAttribute('aria-pressed', 'true');
    expect(onPositionChange).not.toHaveBeenCalledWith(expect.objectContaining({ reason: 'reconcile' }));
  });

  it('Ir para hoje restaura julho de 2026 e atualiza o ano', () => {
    render(
      <CronogramaShellProvider>
        <CronogramaTemporalControls />
        <CronogramaTimelineBoard events={cycleEvents} allEvents={cycleEvents} onOpen={vi.fn()}
          onClearFilters={vi.fn()} todayKey="2026-07-14" requestedYear={2027} requestedMonth="2027-02" />
      </CronogramaShellProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ir para o período de hoje' }));
    expect(screen.getByRole('button', { name: /^2026, etapa/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Julho de 2026').closest('[data-month]')).toHaveAttribute('data-active', 'true');
  });

  it('restaura ano e mês ao navegar pelo histórico externo', async () => {
    const { rerender } = renderTimeline();
    rerender(
      <CronogramaTimelineBoard
        events={cycleEvents}
        allEvents={cycleEvents}
        onOpen={vi.fn()}
        onClearFilters={vi.fn()}
        requestedYear={2028}
        requestedMonth="2028-01"
        todayKey="2026-07-14"
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /^2028, etapa/i })).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getByText('Janeiro de 2028').closest('[data-month]')).toHaveAttribute('data-active', 'true');
  });

  it('acompanha rolagem manual e bloqueia realimentação durante navegação programática', () => {
    renderTimeline();
    fireEvent.wheel(window);
    const month2027 = document.querySelector('[data-focus-key="month:2027-02"]');
    if (!month2027) throw new Error('Mês 2027 não renderizado');
    triggerIntersection(month2027);
    expect(screen.getByRole('button', { name: /^2027, etapa/i })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /2028, etapa Realização/i }));
    const month2026 = document.querySelector('[data-focus-key="month:2026-07"]');
    if (!month2026) throw new Error('Mês 2026 não renderizado');
    triggerIntersection(month2026, 1);
    expect(screen.getByRole('button', { name: /^2028, etapa/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sincroniza filtros temporais com o ano do período principal', async () => {
    const { rerender } = renderTimeline({ requestedYear: 2028, requestedMonth: '2028-01' });
    rerender(
      <CronogramaTimelineBoard
        events={[baseEvent]}
        allEvents={cycleEvents}
        onOpen={vi.fn()}
        onClearFilters={vi.fn()}
        onReturnToFullCycle={vi.fn()}
        onOpenUndated={vi.fn()}
        requestedYear={2028}
        requestedMonth="2028-01"
        temporalFocusKey="period:week"
        todayKey="2026-07-14"
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /^2026, etapa/i })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('mantém o ano após refetch e abertura de detalhes', () => {
    const onOpen = vi.fn();
    const { rerender } = renderTimeline({ onOpen });
    fireEvent.click(screen.getByRole('button', { name: /2027, etapa Consolidação/i }));

    const refreshed = cycleEvents.map((event) => ({ ...event }));
    rerender(
      <CronogramaTimelineBoard
        events={refreshed}
        allEvents={refreshed}
        onOpen={onOpen}
        onClearFilters={vi.fn()}
        onReturnToFullCycle={vi.fn()}
        onOpenUndated={vi.fn()}
        todayKey="2026-07-14"
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Abertura do ciclo 2027/i }));
    expect(onOpen).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^2027, etapa/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('usa movimento reduzido e mantém um único seletor horizontal no mobile', async () => {
    setMediaMatches({ mobile: true, reducedMotion: true });
    renderTimeline();
    scrollIntoView.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /2027, etapa Consolidação/i }));

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView.mock.calls.some(([options]) => options?.behavior === 'auto')).toBe(true);
    expect(screen.getAllByRole('group', { name: 'Ciclo 2026–2028' })).toHaveLength(1);
  });
});

describe('componentes críticos preservados', () => {
  it('oferece as cinco visões desktop com foco roving e navegação por teclado', () => {
    const onChange = vi.fn();
    render(<CronogramaViewTabs activeView="timeline" onChange={onChange} />);
    const tablist = screen.getByRole('tablist');
    const tabs = within(tablist).getAllByRole('tab');

    expect(tabs).toHaveLength(5);
    expect(tabs[0]).toHaveAccessibleName('Dashboard');
    expect(tabs[0]).toHaveAttribute('tabindex', '-1');
    expect(tabs[1]).toHaveAttribute('tabindex', '0');

    tabs[1].focus();
    fireEvent.keyDown(tabs[1], { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('completed');
    expect(tabs[2]).toHaveFocus();

    fireEvent.keyDown(tabs[2], { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('calendar');
    expect(tabs[4]).toHaveFocus();
  });

  it('usa o painel ativo como retorno de foco quando o card foi removido da visão', () => {
    const removedTrigger = document.createElement('button');
    const panel = document.createElement('section');
    panel.id = 'cronograma-view-panel';
    document.body.append(removedTrigger, panel);
    removedTrigger.remove();

    expect(resolveCronogramaReturnFocus(removedTrigger)).toBe(panel);

    panel.remove();
  });

  it('mantém concluídos sem data visíveis no arquivo desktop', () => {
    const completedWithoutDate = {
      ...baseEvent,
      id: 'completed-without-date',
      title: 'Encerramento sem data histórica',
      date: null,
      status: 'completed' as const,
    };
    renderTimeline({
      events: [completedWithoutDate],
      allEvents: [completedWithoutDate],
      variant: 'completed',
    });

    expect(screen.getByRole('heading', { name: 'Concluídos sem data registrada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Encerramento sem data histórica/i })).toBeInTheDocument();
  });

  it('apresenta o histórico derivado sem substituir o status original do evento', () => {
    const historicalEvent = { ...baseEvent, date: '2026-07-13', status: 'overdue' as const };
    renderTimeline({
      events: [historicalEvent],
      allEvents: [historicalEvent],
      variant: 'completed',
    });

    expect(screen.getByRole('region', { name: 'Eventos concluídos por período' })).toBeInTheDocument();
    expect(screen.getByText('Encerrado por data')).toBeInTheDocument();
    expect(screen.getByText('Atrasado')).toBeInTheDocument();
  });

  it('seleciona um evento na Timeline', () => {
    const onOpen = vi.fn();
    renderTimeline({ events: [baseEvent], allEvents: cycleEvents, onOpen });
    fireEvent.click(screen.getByRole('button', { name: /Reunião da Comissão Central/i }));
    expect(onOpen).toHaveBeenCalledWith(baseEvent);
  });

  it('contém a colheita no card ativo e bloqueia reabertura durante a animação', () => {
    const onOpen = vi.fn();
    const { container } = renderTimeline({
      events: [baseEvent],
      allEvents: cycleEvents,
      onOpen,
      harvestJobs: {
        [baseEvent.sourceKey!]: {
          event: baseEvent,
          phase: 'harvesting',
          reducedMotion: false,
        },
      },
    });

    const card = screen.getByRole('button', {
      name: /Reunião da Comissão Central.*Colheita de conclusão em andamento/i,
    });
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(card).toHaveAttribute('aria-disabled', 'true');
    expect(card.closest('.cronograma-harvest-slot')).toHaveAttribute('data-harvest-phase', 'harvesting');
    expect(container.querySelector('.cronograma-harvest-animation')).toBeInTheDocument();
    expect(container.querySelector('.cronograma-harvest-animation')).toHaveTextContent('Concluído');
    expect(container.querySelector(".cronograma-harvest-animation[data-phase='harvesting'] svg")).toBeInTheDocument();

    fireEvent.click(card);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('mantém o card congelado em preparação enquanto o backend confirma a conclusão', () => {
    const onOpen = vi.fn();
    const { container } = renderTimeline({
      events: [baseEvent],
      allEvents: cycleEvents,
      onOpen,
      harvestJobs: {
        [baseEvent.sourceKey!]: {
          event: baseEvent,
          phase: 'preparing',
          reducedMotion: false,
        },
      },
    });

    const card = screen.getByRole('button', {
      name: /Reunião da Comissão Central.*Conclusão sendo confirmada/i,
    });
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelector('.cronograma-harvest-animation')).toHaveAttribute('data-phase', 'preparing');
    fireEvent.click(card);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('separa leitura e edição e protege alterações não salvas', async () => {
    const onOpenChange = vi.fn();
    const onSave = vi.fn();
    render(
      <EventDrawer
        event={baseEvent}
        open
        onOpenChange={onOpenChange}
        onSave={onSave}
        canManage
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByLabelText('Título')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /Editar evento/i }));
    expect(await screen.findByLabelText('Título')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Título alterado' } });
    await waitFor(() => expect(screen.getByText('Alterações não salvas.')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Fechar detalhes do evento' }));

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Descartar alterações?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continuar editando/i }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Título')).toHaveValue('Título alterado');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
