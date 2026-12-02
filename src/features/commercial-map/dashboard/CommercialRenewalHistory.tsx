import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight, BarChart3, Building2, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, FileCheck2, History, Info,
  LandPlot, Layers3, ReceiptText, RotateCcw, Signature, Table2, TrendingUp,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { formatDay } from '../timeline/timeline';
import { renewalCalendarContext } from './renewalCalendarContext';
import { COMMERCIAL_RENEWAL_HISTORY_KEY } from '../queries/commercialMapRefresh';
import './commercial-renewal-history.css';

type Metric = 'exhibitors' | 'lots' | 'signatures';
type Detail = Metric | 'other';
type View = 'chart' | 'table' | 'explore';

interface SaleMovement extends Record<'sales' | 'lots' | 'signatures', number> {
  order: string;
  company: string | null;
  name: string | null;
  state: string;
  refs: string[];
  cancelledLots: number;
}

interface DailyReport extends Record<'sales' | 'lots' | 'signatures', number> {
  day: string;
  records: SaleMovement[];
}

interface DailyMovement extends DailyReport {
  exhibitors: number;
  exhibitorIds: string[];
}

interface RenewalReport {
  start: string;
  end: string;
  firstSale: string | null;
  days: DailyReport[];
  afterWindow: { order: string; day: string; name: string | null; refs: string[] }[];
  coverage: { unplacedLots: number; legacyWithoutConfirmation: number; salesWithoutStage: number };
}

type RenewalHistory = Omit<RenewalReport, 'days'> & { days: DailyMovement[] };

const METRICS = [
  { id: 'exhibitors', label: 'Expositores', full: 'Expositores com vendas', unit: 'expositor', plural: 'expositores', icon: Building2, overviewIcon: Building2 },
  { id: 'lots', label: 'Lotes', full: 'Lotes vinculados', unit: 'lote', plural: 'lotes', icon: Layers3, overviewIcon: LandPlot },
  { id: 'signatures', label: 'Assinaturas', full: 'Assinaturas confirmadas', unit: 'assinatura', plural: 'assinaturas', icon: Signature, overviewIcon: FileCheck2 },
] as const;

const integer = new Intl.NumberFormat('pt-BR');
const saleCount = (count: number) => `${integer.format(count)} ${count === 1 ? 'venda' : 'vendas'}`;
const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const monthName = (day: string) => month.format(new Date(day + 'T00:00:00Z'));
const reportDb = supabase as unknown as {
  rpc: (name: 'commercial_renewal_history', args: { p_project_id: string }) =>
    PromiseLike<{ data: RenewalReport | null; error: { message: string } | null }>;
};

function linkedExhibitorId({ company, order }: SaleMovement) {
  // The report uses the order UUID as a fallback when the order has no exhibitor.
  return company && company !== order ? company : null;
}

async function loadHistory(projectId: string): Promise<RenewalHistory> {
  const { data, error } = await reportDb.rpc('commercial_renewal_history', { p_project_id: projectId });
  if (error || !data) throw error ?? new Error('RENEWAL_HISTORY_UNAVAILABLE');
  const days = data.days.map((day) => {
    const exhibitorIds = [...new Set(day.records.flatMap((record) => {
      const id = linkedExhibitorId(record);
      return record.sales > 0 && id ? [id] : [];
    }))];
    return { ...day, exhibitorIds, exhibitors: exhibitorIds.length };
  });
  return { ...data, days };
}

function lotReference(value: string) {
  const external = /^Q-([A-Z]{1,2})-([0-9]+)$/.exec(value);
  return external ? `Quadra ${external[1]} · Lote ${external[2]}` : value;
}

function metricSummaries(days: DailyMovement[]) {
  const uniqueExhibitors = new Set(days.flatMap((day) => day.exhibitorIds)).size;
  return METRICS.map((metric) => {
    const total = metric.id === 'exhibitors' ? uniqueExhibitors : days.reduce((sum, day) => sum + day[metric.id], 0);
    const peak = Math.max(0, ...days.map((day) => day[metric.id]));
    const peakDays = peak > 0 ? days.filter((day) => day[metric.id] === peak) : [];
    const zero = days.filter((day) => day[metric.id] === 0).length;
    return { ...metric, total, peak, peakDays, zero };
  });
}

function weekTotals(days: DailyMovement[]) {
  const weeks: { key: string; end: string; startIndex: number; endIndex: number; exhibitorIds: Set<string>; signatures: number }[] = [];
  days.forEach((day, index) => {
    if (!weeks.length || new Date(day.day + 'T00:00:00Z').getUTCDay() === 1) {
      weeks.push({ key: day.day, end: day.day, startIndex: index, endIndex: index, exhibitorIds: new Set(), signatures: 0 });
    }
    const week = weeks[weeks.length - 1];
    day.exhibitorIds.forEach((id) => week.exhibitorIds.add(id));
    week.signatures += day.signatures;
    week.end = day.day;
    week.endIndex = index;
  });
  return weeks.map((week) => ({ ...week, exhibitors: week.exhibitorIds.size }));
}

const EXPLORER_LABELS = { exhibitors: 'Expositores por semana', lots: 'Calendário de lotes', signatures: 'Assinaturas acumuladas' };
const explorerLabel = (metric: Metric) => `Explorar ${EXPLORER_LABELS[metric].toLowerCase()}`;

function MetricPreview({ metric, days, total, onOpen }: { metric: Metric; days: DailyMovement[]; total: number; onOpen: () => void }) {
  if (metric === 'lots') {
    const max = Math.max(1, ...days.map((day) => day.lots));
    return (
      <button type="button" className="renewal-history__mini" aria-label={explorerLabel(metric)} onClick={onOpen}>
        <span className="renewal-history__mini-parcels" aria-hidden="true">
          {days.map(({ day, lots }) => <i key={day} data-level={lots ? Math.ceil(lots / max * 4) : 0} />)}
        </span>
        <span>Calendário de lotes <ChevronRight aria-hidden="true" /></span>
      </button>
    );
  }

  const weeks = weekTotals(days);
  if (metric === 'exhibitors') {
    const max = Math.max(1, ...weeks.map((week) => week.exhibitors));
    return (
      <button type="button" className="renewal-history__mini" aria-label={explorerLabel(metric)} onClick={onOpen}>
        <span className="renewal-history__mini-exhibitors" aria-hidden="true">
          {weeks.map(({ key, exhibitors }) => <i key={key} data-empty={exhibitors === 0} data-peak={exhibitors === max}
            style={{ '--height': `${exhibitors / max * 100}%` } as CSSProperties} />)}
        </span>
        <span>{EXPLORER_LABELS.exhibitors} <ChevronRight aria-hidden="true" /></span>
      </button>
    );
  }

  let accumulated = 0;
  return (
    <button type="button" className="renewal-history__mini" aria-label={explorerLabel(metric)} onClick={onOpen}>
      <span className="renewal-history__mini-signatures" aria-hidden="true">
        {weeks.map(({ key, signatures }) => {
          accumulated += signatures;
          return <i key={key} style={{
            '--height': `${accumulated / Math.max(1, total) * 92}%`,
            '--change': `${signatures / Math.max(1, total) * 92}%`,
          } as CSSProperties} />;
        })}
      </span>
      <span>Assinaturas acumuladas <ChevronRight aria-hidden="true" /></span>
    </button>
  );
}

function DailyChart({
  days, metric, selected, dayAnchor, onSelect,
}: {
  days: DailyMovement[];
  metric: ReturnType<typeof metricSummaries>[number];
  dayAnchor: string;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const visible = Math.min(hovered ?? focused ?? selected, days.length - 1);
  const day = days[visible];
  const peakDays = new Set(metric.peakDays.map((value) => value.day));
  const months = days.flatMap((value, index) => (
    index === 0 || value.day.slice(0, 7) !== days[index - 1].day.slice(0, 7) ? [{ value, index }] : []
  ));
  const interval = Math.max(1, Math.ceil(metric.peak / 4));
  const scale = interval * 4;

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = {
      ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: days.length - 1,
    }[event.key];
    if (target == null) return;
    event.preventDefault();
    setHovered(null);
    buttons.current.get(Math.max(0, Math.min(target, days.length - 1)))?.focus();
  };

  return (
    <figure className="renewal-history__chart" aria-label={`Gráfico de ${metric.full.toLowerCase()} por dia`} data-metric={metric.id}>
      <figcaption className="renewal-history__chart-caption">
        <div className="renewal-history__preview">
          <span>{formatDay(day.day, true)}</span>
          <strong>{integer.format(day[metric.id])}</strong>
          <span>{day[metric.id] === 1 ? metric.unit : metric.plural}</span>
          {metric.id === 'exhibitors' && day.sales > 0 && <span className="renewal-history__sale-count">{saleCount(day.sales)}</span>}
          {peakDays.has(day.day) && <span className="renewal-history__peak"><TrendingUp aria-hidden="true" /> Pico</span>}
        </div>
        <span className="renewal-history__quiet"><i aria-hidden="true" />{metric.zero} {metric.zero === 1 ? 'dia' : 'dias'} sem {metric.plural}</span>
      </figcaption>
      <div className="renewal-history__month-jumps" aria-label="Ir para o mês">
        {months.map(({ value, index }) => <button type="button" key={value.day} onClick={() => {
          setHovered(null);
          buttons.current.get(index)?.focus();
        }}>{monthName(value.day)}</button>)}
      </div>
      <div className="renewal-history__plot-scroll">
        <div className="renewal-history__plot" style={{ '--days': days.length } as CSSProperties}>
          <div className="renewal-history__axis" aria-hidden="true">
            {[4, 3, 2, 1, 0].map((tick) => <span key={tick}>{integer.format(tick * interval)}</span>)}
          </div>
          <div className="renewal-history__grid">
            <div className="renewal-history__months" aria-hidden="true">
              {months.map(({ value, index }, position) => {
                const columns = (months[position + 1]?.index ?? days.length) - index;
                const label = monthName(value.day);
                return <span key={value.day} style={{ gridColumn: `span ${columns}` }}
                  data-short={columns < 5} title={label}>{columns < 5 ? `${label.slice(0, 3)}.` : label}</span>;
              })}
            </div>
            <div
              className="renewal-history__lanes"
              role="group"
              aria-label="Dias do gráfico. Use as setas para consultar e Enter para fixar um dia."
              onPointerLeave={() => setHovered(null)}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null); }}
            >
              <div className="renewal-history__grid-lines" aria-hidden="true">
                {[4, 3, 2, 1, 0].map((tick) => <i key={tick} />)}
              </div>
              {days.map((entry, index) => {
                const value = entry[metric.id];
                const peak = peakDays.has(entry.day);
                return (
                  <button
                    key={entry.day}
                    id={dayAnchor + '-' + index}
                    type="button"
                    className="renewal-history__lane"
                    tabIndex={Math.min(focused ?? selected, days.length - 1) === index ? 0 : -1}
                    ref={(node) => { if (node) buttons.current.set(index, node); else buttons.current.delete(index); }}
                    aria-pressed={selected === index}
                    aria-label={`${formatDay(entry.day)}, ${value} ${value === 1 ? metric.unit : metric.plural}${peak ? ', pico' : ''}${renewalCalendarContext[entry.day] ? ', com contexto' : ''}`}
                    data-preview={visible === index}
                    data-month-start={index > 0 && entry.day.endsWith('-01')}
                    onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(index); }}
                    onFocus={() => setFocused(index)}
                    onClick={() => { setHovered(null); setFocused(null); onSelect(index); }}
                    onKeyDown={(event) => move(event, index)}
                  >
                    <span className="renewal-history__bar-space" aria-hidden="true">
                      <span className="renewal-history__bar" data-peak={peak} data-zero={value === 0}
                        style={{ '--bar': `${value / scale * 100}%` } as CSSProperties} />
                    </span>
                    <span className="renewal-history__tick" aria-hidden="true">{entry.day.slice(-2)}
                      {renewalCalendarContext[entry.day] && <i className="renewal-history__event-dot" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {days.some((value) => renewalCalendarContext[value.day]) && <p className="renewal-history__context-legend">
        <i className="renewal-history__event-dot" aria-hidden="true" /> Datas com contexto
      </p>}
    </figure>
  );
}

function DailyTable({
  days, selected, metric, peak, onSelect,
}: {
  days: DailyMovement[];
  selected: number;
  metric: Metric;
  peak: number;
  onSelect: (index: number) => void;
}) {
  const [focused, setFocused] = useState<number | null>(null);
  const dates = useRef(new Map<number, HTMLButtonElement>());
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: days.length - 1 }[event.key];
    if (target == null) return;
    event.preventDefault();
    dates.current.get(Math.max(0, Math.min(target, days.length - 1)))?.focus();
  };
  return (
    <div className="renewal-history__table" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
    }}>
      <table>
        <caption className="sr-only">Expositores, vendas, lotes e assinaturas por dia</caption>
        <thead>
          <tr><th scope="col">Dia</th>{METRICS.map(({ id, label }) => <th key={id} scope="col" data-active={metric === id}>{label}</th>)}</tr>
        </thead>
        <tbody>{days.map((day, index) => (
          <tr key={day.day} data-selected={selected === index} data-month-start={day.day.endsWith('-01')}>
            <th scope="row">
              <button type="button" aria-label={`Selecionar ${formatDay(day.day)}${renewalCalendarContext[day.day] ? ', com contexto' : ''}`} aria-pressed={selected === index}
                tabIndex={Math.min(focused ?? selected, days.length - 1) === index ? 0 : -1}
                ref={(node) => { if (node) dates.current.set(index, node); else dates.current.delete(index); }}
                onFocus={() => setFocused(index)} onKeyDown={(event) => move(event, index)}
                onClick={() => onSelect(index)}>
                <strong>{day.day.slice(-2)}</strong><span>{monthName(day.day).slice(0, 3)}.</span>
                {renewalCalendarContext[day.day] && <i className="renewal-history__event-dot" title="Contexto da data" />}
                <ChevronRight aria-hidden="true" />
              </button>
            </th>
            {METRICS.map(({ id }) => (
              <td key={id} data-active={id === metric} data-zero={day[id] === 0}>
                {id === metric && peak > 0 && day[id] === peak && <TrendingUp aria-label="Pico" />}
                {integer.format(day[id])}
                {id === 'exhibitors' && day.sales > 0 && <small>{saleCount(day.sales)}</small>}
              </td>
            ))}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function ExplorerDay({ day, metric, onSelect }: { day: DailyMovement; metric: Metric; onSelect: () => void }) {
  const measure = METRICS.find(({ id }) => id === metric) ?? METRICS[0];
  return (
    <button type="button" aria-label={`Ver ${formatDay(day.day)}, ${day[metric]} ${day[metric] === 1 ? measure.unit : measure.plural}${renewalCalendarContext[day.day] ? ', com contexto' : ''}`}
      data-zero={day[metric] === 0} onClick={onSelect}>
      <time dateTime={day.day}>{day.day.slice(-2)}</time>
      <strong>{integer.format(day[metric])}</strong>
      {renewalCalendarContext[day.day] && <i className="renewal-history__event-dot" aria-label="Contexto da data" />}
    </button>
  );
}

function LotsCalendar({ days, onSelect }: { days: DailyMovement[]; onSelect: (index: number) => void }) {
  const months = new Map<string, { day: DailyMovement; index: number }[]>();
  days.forEach((day, index) => {
    const key = day.day.slice(0, 7);
    const entries = months.get(key) ?? [];
    entries.push({ day, index });
    months.set(key, entries);
  });
  const max = Math.max(1, ...days.map((day) => day.lots));

  return (
    <div className="renewal-history__calendars">
      {[...months].map(([monthKey, entries]) => (
        <section key={monthKey} aria-label={monthName(entries[0].day.day)}>
          <h4>{monthName(entries[0].day.day)}</h4>
          <div className="renewal-history__calendar-grid">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((label) => <span key={label} aria-hidden="true">{label}</span>)}
            {entries.map(({ day, index }, position) => (
              <div key={day.day} style={{
                gridColumnStart: position === 0 ? ((new Date(day.day + 'T00:00:00Z').getUTCDay() + 6) % 7) + 1 : undefined,
                '--intensity': `${day.lots / max * 100}%`,
              } as CSSProperties}>
                <ExplorerDay day={day} metric="lots" onSelect={() => onSelect(index)} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function WeeklyExplorer({ days, metric, onSelect }: {
  days: DailyMovement[];
  metric: 'exhibitors' | 'signatures';
  onSelect: (index: number) => void;
}) {
  let total = 0;
  const weeks = weekTotals(days).map((week) => {
    total += week[metric];
    return { ...week, accumulated: total };
  });
  const [selection, setSelected] = useState(() => weeks.reduce((best, item, i) => item[metric] > weeks[best][metric] ? i : best, 0));
  const selected = Math.min(selection, weeks.length - 1);
  const week = weeks[selected];
  const isCumulative = metric === 'signatures';
  const max = Math.max(1, ...(isCumulative ? [total] : weeks.map((value) => value.exhibitors)));
  const measure = isCumulative ? METRICS[2] : METRICS[0];
  const unit = (count: number) => count === 1 ? measure.unit : measure.plural;
  const weekDays = days.slice(week.startIndex, week.endIndex + 1);

  return (
    <div className="renewal-history__weekly">
      <div className="renewal-history__week-list" role="group" aria-label="Semanas do período">
        {weeks.map((entry, index) => {
          const range = `${formatDay(entry.key, true)} a ${formatDay(entry.end, true)}`;
          const value = isCumulative ? entry.accumulated : entry.exhibitors;
          return (
            <button key={entry.key} type="button" aria-pressed={selected === index}
              aria-label={`Ver dias de ${range}, ${entry[metric]} ${unit(entry[metric])} na semana`} onClick={() => setSelected(index)}>
              <span>{range}</span>
              <span className="renewal-history__week-meter" aria-hidden="true"><i style={{ width: `${value / max * 100}%` }} /></span>
              <strong>{integer.format(value)}</strong>
              {isCumulative && <small>+{integer.format(entry.signatures)}</small>}
            </button>
          );
        })}
      </div>
      <section className="renewal-history__week-days" aria-label="Dias da semana selecionada">
        <h4>{formatDay(week.key, true)} a {formatDay(week.end, true)}</h4>
        <p>{integer.format(week[metric])} {unit(week[metric])} na semana
          {isCumulative && <> · {integer.format(week.accumulated)} no acumulado</>}
        </p>
        <div>
          {weekDays.map((day, index) => (
            <ExplorerDay key={day.day} day={day} metric={metric} onSelect={() => onSelect(week.startIndex + index)} />
          ))}
        </div>
        {metric === 'exhibitors' && weekDays.some((day) => day.sales > 0) && (
          <details key={week.key} className="renewal-history__exhibitor-disclosure">
            <summary><Building2 aria-hidden="true" /> Expositores da semana <ChevronDown aria-hidden="true" /></summary>
            <ExhibitorSales days={weekDays} showDates />
          </details>
        )}
      </section>
    </div>
  );
}

function MetricExplorer({ days, metric, headingId, onSelect }: {
  days: DailyMovement[];
  metric: Metric;
  headingId: string;
  onSelect: (index: number) => void;
}) {
  return (
    <section className="renewal-history__explorer" data-metric={metric} aria-labelledby={headingId}>
      <header>
        <h3 id={headingId} tabIndex={-1}>{EXPLORER_LABELS[metric]}</h3>
        <p>{metric === 'lots' ? 'Escolha um dia para ver seus lotes.' : 'Escolha uma semana e abra o dia que quer consultar.'}</p>
      </header>
      {days.some((day) => renewalCalendarContext[day.day]) && <p className="renewal-history__context-legend">
        <i className="renewal-history__event-dot" aria-hidden="true" /> Datas com contexto
      </p>}
      {metric === 'lots'
        ? <LotsCalendar days={days} onSelect={onSelect} />
        : <WeeklyExplorer key={metric} days={days} metric={metric} onSelect={onSelect} />}
    </section>
  );
}

function SaleReferences({ event }: { event: SaleMovement }) {
  return <>
    {event.lots > 0 && <small>{event.lots} {event.lots === 1 ? 'lote vinculado' : 'lotes vinculados'}</small>}
    {event.refs.length ? event.refs.map(lotReference).join(' · ') : 'Sem referência de lote'}
    {event.cancelledLots > 0 && <small>{event.cancelledLots} {event.cancelledLots === 1 ? 'lote cancelado' : 'lotes cancelados'}</small>}
  </>;
}

function ExhibitorSales({ days, showDates = false }: { days: DailyMovement[]; showDates?: boolean }) {
  const records = days.flatMap(({ day, records }) => records.filter((event) => event.sales > 0).map((event) => ({ day, event })));
  const groups = new Map<string | null, { name: string | null; orders: typeof records; count: number }>();
  records.forEach((record) => {
    const id = linkedExhibitorId(record.event);
    const group = groups.get(id) ?? { name: null, orders: [], count: 0 };
    group.name ??= record.event.name;
    group.orders.push(record);
    group.count += record.event.sales;
    groups.set(id, group);
  });
  const exhibitors = [...groups.entries()].filter(([id]) => id !== null);
  const unlinked = groups.get(null);
  if (unlinked) exhibitors.push([null, unlinked]);

  return (
    <div className="renewal-history__exhibitors" role="group" aria-label="Vendas por expositor">
      {exhibitors.map(([id, { name, orders, count }]) => (
        <details key={id ?? 'unlinked'} className="renewal-history__exhibitor-disclosure">
          <summary>
            <Building2 aria-hidden="true" />
            <strong>{id ? name || 'Expositor sem nome no registro' : 'Vendas sem expositor vinculado'}</strong>
            <span>{saleCount(count)}</span><ChevronDown aria-hidden="true" />
          </summary>
          <ul aria-label="Vendas vinculadas">
            {orders.map(({ day, event }) => (
              <li key={event.order}>
                <ReceiptText aria-hidden="true" />
                <div>
                  <strong>{showDates && <><time dateTime={day}>{formatDay(day, true)}</time> · </>}{event.state}</strong>
                  {!id && event.name && <small>{event.name}</small>}
                  <div><SaleReferences event={event} /></div>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function DayInspector({
  day, index, days, detail, onDetail, onSelect,
}: {
  day: DailyMovement;
  index: number;
  days: DailyMovement[];
  detail: Detail | null;
  onDetail: (detail: Detail | null) => void;
  onSelect: (index: number) => void;
}) {
  const detailId = useId();
  const context = renewalCalendarContext[day.day];
  const other = day.records.filter((event) => event.cancelledLots > 0 || (!event.sales && !event.lots && !event.signatures));
  const records = detail === 'other' ? other : detail === 'lots' || detail === 'signatures' ? day.records.filter((event) => event[detail] > 0) : [];
  const detailLabel = detail === 'other' ? 'Outros movimentos' : METRICS.find(({ id }) => id === detail)?.full;
  const toggle = (id: Detail) => onDetail(detail === id ? null : id);

  return (
    <section className="renewal-history__inspector" aria-label="Dia selecionado">
      <div className="renewal-history__inspector-bar">
        <div className="renewal-history__date-controls">
          <button type="button" aria-label="Dia anterior" disabled={index === 0} onClick={() => onSelect(index - 1)}><ChevronLeft aria-hidden="true" /></button>
          <h3 aria-live="polite"><time dateTime={day.day}><strong>{day.day.slice(-2)}</strong> <span>{monthName(day.day)}</span></time></h3>
          <button type="button" aria-label="Próximo dia" disabled={index === days.length - 1} onClick={() => onSelect(index + 1)}><ChevronRight aria-hidden="true" /></button>
        </div>
        <div className="renewal-history__day-metrics" aria-label="Detalhes do dia">
          {METRICS.map(({ id, label, full, icon: Icon }) => {
            const content = <><Icon aria-hidden="true" /><strong>{integer.format(day[id])}</strong><span>{label}</span></>;
            return (id === 'exhibitors' ? day.sales : day[id]) > 0 ? (
              <button type="button" key={id} data-metric={id} aria-label={`${full} do dia, ${day[id]}`}
                aria-expanded={detail === id} aria-controls={detailId} onClick={() => toggle(id)}>
                {content}<ChevronDown aria-hidden="true" />
              </button>
            ) : <span key={id} data-metric={id}>{content}</span>;
          })}
          {other.length > 0 && (
            <button type="button" aria-label="Outros movimentos do dia" title="Outros movimentos" aria-expanded={detail === 'other'}
              aria-controls={detailId} onClick={() => toggle('other')}><RotateCcw aria-hidden="true" /></button>
          )}
        </div>
      </div>
      {day.records.length === 0 && <p className="renewal-history__empty">Sem movimento registrado.</p>}
      {context && <details className="renewal-history__day-context" key={day.day}>
        <summary><CalendarDays aria-hidden="true" /> Contexto da data <ChevronDown aria-hidden="true" /></summary>
        <ul>{context.map((event) => (
          <li key={event.title}><strong>{event.title}</strong><p>{event.description}</p>
            <a href={event.url} target="_blank" rel="noreferrer">{event.source} <ArrowUpRight aria-hidden="true" /></a>
          </li>
        ))}</ul>
        <table className="renewal-history__nearby">
          <caption>Movimento em torno da data</caption>
          <thead><tr><th scope="col">Dia</th><th scope="col">Vendas</th><th scope="col">Lotes</th><th scope="col">Assinaturas</th></tr></thead>
          <tbody>{days.slice(Math.max(0, index - 1), index + 2).map((nearby) => (
            <tr key={nearby.day} data-selected={nearby.day === day.day}>
              <th scope="row">{formatDay(nearby.day, true)}</th>
              <td>{integer.format(nearby.sales)}</td><td>{integer.format(nearby.lots)}</td><td>{integer.format(nearby.signatures)}</td>
            </tr>
          ))}</tbody>
        </table>
        <p>A proximidade das datas serve como contexto para análise. A relação com as vendas precisa ser investigada.</p>
      </details>}
      <div id={detailId} className="renewal-history__records" hidden={!detail}>
        {detail === 'exhibitors' ? <ExhibitorSales key={day.day} days={[day]} /> : detail && <table>
          <caption>{detailLabel}</caption>
          <thead><tr><th scope="col">Empresa</th><th scope="col">Lotes</th><th scope="col">Situação</th></tr></thead>
          <tbody>{records.map((event) => (
            <tr key={event.order}>
              <th scope="row">{event.name || 'Empresa não identificada'}</th>
              <td><SaleReferences event={event} /></td>
              <td>{event.state}</td>
            </tr>
          ))}</tbody>
        </table>}
      </div>
    </section>
  );
}

function ReportNotes({ history }: { history: RenewalHistory }) {
  const unlinkedSales = history.days.flatMap((day) => day.records).reduce((sum, event) => sum + (linkedExhibitorId(event) ? 0 : event.sales), 0);
  const gaps = [
    [unlinkedSales, 'vendas sem expositor vinculado'],
    [history.coverage.unplacedLots, 'vínculos de lote sem data comprovada'],
    [history.coverage.legacyWithoutConfirmation, 'vendas legadas sem confirmação comprovada'],
    [history.coverage.salesWithoutStage, 'registros avulsos sem etapa vinculada'],
  ].filter(([count]) => count);
  return (
    <div className="renewal-history__notes">
      {history.afterWindow.length > 0 && <details>
        <summary><Signature aria-hidden="true" /> Assinaturas após o período ({history.afterWindow.length}) <ChevronDown aria-hidden="true" /></summary>
        <ul>{history.afterWindow.map((item) => <li key={item.order}>
          <time dateTime={item.day}>{formatDay(item.day, true)}</time> · {item.name ?? 'Empresa não identificada'}
          {item.refs.length > 0 && <small>{item.refs.map(lotReference).join(' · ')}</small>}
        </li>)}</ul>
      </details>}
      <details>
        <summary><Info aria-hidden="true" /> {gaps.length ? 'Cobertura parcial dos dados' : 'Sobre os dados'} <ChevronDown aria-hidden="true" /></summary>
        <p>Cada expositor vinculado é contado uma vez no dia, na semana ou no período selecionado. As vendas, os lotes e as assinaturas usam a data de cada registro, no horário de Brasília.</p>
        <p>As vendas sem vínculo aparecem no detalhe do dia. Estornos e cancelamentos aparecem na situação do dia.</p>
        {history.firstSale && <p>Primeiro pedido registrado em {formatDay(history.firstSale)}.</p>}
        {gaps.length > 0 && <ul>{gaps.map(([count, label]) => <li key={label}>{count} · {label}</li>)}</ul>}
      </details>
    </div>
  );
}

function DailySeries({ history }: { history: RenewalHistory }) {
  const [metric, setMetric] = useState<Metric>('exhibitors');
  const [view, setView] = useState<View>('chart');
  const [hasExplored, setHasExplored] = useState(false);
  const explorerHeading = useId();
  const dayAnchor = useId();
  const [selection, setSelected] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const summary = metricSummaries(history.days);
  const registeredSales = history.days.reduce((sum, day) => sum + day.sales, 0);
  const active = summary.find(({ id }) => id === metric) ?? summary[0];
  const selected = Math.min(selection, history.days.length - 1);
  const day = history.days[selected];
  const pinDay = (index: number) => {
    if (index === selection) return;
    setSelected(index);
    setDetail(null);
  };
  if (!day) return <p className="renewal-history__empty">Sem dias registrados para este período.</p>;

  const openExplorer = (id: Metric) => {
    setMetric(id);
    setHasExplored(true);
    setView('explore');
    requestAnimationFrame(() => document.getElementById(explorerHeading)?.focus());
  };
  const openDay = (index: number) => {
    pinDay(index);
    setView('chart');
    requestAnimationFrame(() => document.getElementById(dayAnchor + '-' + index)?.focus());
  };

  const inspector = <DayInspector day={day} index={selected} days={history.days}
    detail={selected === selection ? detail : null} onDetail={setDetail} onSelect={pinDay} />;

  return (
    <>
      <div className="renewal-history__totals" role="group" aria-label="Totais do período e métricas do gráfico">
        {summary.map(({ id, full, total, peak, peakDays, overviewIcon: Icon }) => (
          <div key={id} className="renewal-history__total" data-metric={id} data-active={metric === id}>
            <button type="button" className="renewal-history__kpi" aria-pressed={metric === id} onClick={() => {
              setMetric(id);
              if (view === 'explore') setView('chart');
            }}>
              <span className="renewal-history__total-label">
                <span className="renewal-history__kpi-icon"><Icon aria-hidden="true" /></span>{full}
              </span>
              <strong>{integer.format(total)}</strong>
              {id === 'exhibitors' && <span className="renewal-history__sale-count">{saleCount(registeredSales)} {registeredSales === 1 ? 'registrada' : 'registradas'}</span>}
              <span className="renewal-history__total-peak">
                {peak > 0 ? <>
                  <TrendingUp aria-hidden="true" /> Pico {integer.format(peak)} · {formatDay(peakDays[0].day, true)}
                  {peakDays.length > 1 && <span title={peakDays.slice(1).map(({ day: date }) => formatDay(date, true)).join(', ')}> +{peakDays.length - 1}</span>}
                </> : 'Sem registros'}
              </span>
            </button>
            <MetricPreview metric={id} days={history.days} total={total} onOpen={() => openExplorer(id)} />
          </div>
        ))}
      </div>
      <Tabs value={view} onValueChange={(value) => setView(value as View)} className="renewal-history__views">
        <div className="renewal-history__toolbar">
          <h2>Movimento diário</h2>
          <TabsList aria-label="Visualização do histórico">
            <TabsTrigger value="chart"><BarChart3 aria-hidden="true" /> Gráfico</TabsTrigger>
            <TabsTrigger value="table"><Table2 aria-hidden="true" /> Tabela</TabsTrigger>
            {hasExplored && <TabsTrigger value="explore"><CalendarDays aria-hidden="true" /> Explorar</TabsTrigger>}
          </TabsList>
        </div>
        <TabsContent value="chart" className="renewal-history__panel">
          <DailyChart days={history.days} metric={active} selected={selected} dayAnchor={dayAnchor} onSelect={pinDay} />
          {inspector}
        </TabsContent>
        <TabsContent value="table" className="renewal-history__panel">
          <div className="renewal-history__table-layout">
            <DailyTable days={history.days} selected={selected} metric={metric} peak={active.peak} onSelect={pinDay} />
            {inspector}
          </div>
        </TabsContent>
        <TabsContent value="explore" className="renewal-history__panel">
          <MetricExplorer days={history.days} metric={metric} headingId={explorerHeading} onSelect={openDay} />
        </TabsContent>
      </Tabs>
      <ReportNotes history={history} />
    </>
  );
}

function RenewalHistoryBody({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: [...COMMERCIAL_RENEWAL_HISTORY_KEY, projectId],
    queryFn: () => loadHistory(projectId),
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
    meta: { persist: false },
  });
  if (query.isPending) return <p role="status" className="renewal-history__message">Carregando histórico…</p>;
  if (query.isError) return <p role="alert" className="renewal-history__message">Não foi possível consultar o histórico. <button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></p>;
  return <>
    <p className="renewal-history__period">
      <time dateTime={query.data.start}>{Number(query.data.start.slice(-2))} de {monthName(query.data.start)}</time> a <time dateTime={query.data.end}>{formatDay(query.data.end)}</time>
    </p>
    <DailySeries history={query.data} />
  </>;
}

export function CommercialRenewalHistory({ projectId }: { projectId: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="renewal-history-trigger" aria-label="Histórico da Renovação" title="Histórico da Renovação">
          <History aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="renewal-history" data-commercial-map-escape-priority="true">
        <div className="renewal-history__header">
          <span className="renewal-history__header-icon"><History aria-hidden="true" /></span>
          <div>
            <DialogTitle>Histórico da Renovação</DialogTitle>
            <DialogDescription>Fenasoja 2028</DialogDescription>
          </div>
        </div>
        <div className="renewal-history__body">
          <RenewalHistoryBody key={projectId} projectId={projectId} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
