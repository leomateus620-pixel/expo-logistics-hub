import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, History } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { formatDay } from '../timeline/timeline';
import './commercial-renewal-history.css';

type Metric = 'sales' | 'lots' | 'signatures';

interface SaleMovement extends Record<Metric, number> {
  order: string;
  company: string;
  name: string | null;
  state: string;
  refs: string[];
  cancelledLots: number;
}

interface DailyMovement extends Record<Metric, number> {
  day: string;
  records: SaleMovement[];
}

interface RenewalHistory {
  start: string;
  end: string;
  firstSale: string | null;
  days: DailyMovement[];
  afterWindow: { order: string; day: string; name: string | null; refs: string[] }[];
  coverage: { unplacedLots: number; legacyWithoutConfirmation: number; salesWithoutStage: number };
}

const METRICS = [
  { id: 'sales', label: 'Vendas registradas' },
  { id: 'lots', label: 'Lotes vinculados' },
  { id: 'signatures', label: 'Assinaturas confirmadas' },
] as const;

const integer = new Intl.NumberFormat('pt-BR');
const reportDb = supabase as unknown as {
  rpc: (name: 'commercial_renewal_history', args: { p_project_id: string }) =>
    PromiseLike<{ data: RenewalHistory | null; error: { message: string } | null }>;
};

async function loadHistory(projectId: string) {
  const { data, error } = await reportDb.rpc('commercial_renewal_history', { p_project_id: projectId });
  if (error || !data) throw error ?? new Error('RENEWAL_HISTORY_UNAVAILABLE');
  return data;
}

function lotReference(value: string) {
  const external = /^Q-([A-Z]{1,2})-([0-9]+)$/.exec(value);
  return external ? `Quadra ${external[1]} · Lote ${external[2]}` : value;
}

function MovementDetails({ day }: { day: DailyMovement }) {
  const companies = new Map<string, SaleMovement[]>();
  for (const record of day.records) {
    const group = companies.get(record.company) ?? [];
    group.push(record);
    companies.set(record.company, group);
  }

  return (
    <section className="renewal-history__day" aria-label="Movimentos do dia">
      <h3>{formatDay(day.day)}</h3>
      <p>{METRICS.map(({ id, label }) => `${label} ${integer.format(day[id])}`).join(' · ')}</p>
      {!day.records.length && <p>Sem movimento registrado.</p>}
      {[...companies].map(([company, orders]) => (
        <div className="renewal-history__company" key={company}>
          <h4>{orders.find((o) => o.name)?.name || 'Empresa não identificada'}</h4>
          <ul>
            {orders.map((order) => <li key={order.order}>
              <strong>{order.state}</strong>
              <span>{[
                order.sales && `${order.sales} venda registrada`,
                order.lots && `${order.lots} ${order.lots === 1 ? 'lote' : 'lotes'}`,
                order.signatures && `${order.signatures} assinatura confirmada`,
                order.cancelledLots && `${order.cancelledLots} ${order.cancelledLots === 1 ? 'lote cancelado' : 'lotes cancelados'}`,
              ].filter(Boolean).join(' · ')}</span>
              <span>{order.refs.length ? order.refs.map(lotReference).join(' / ') : 'Lotes sem referência neste movimento'}</span>
            </li>)}
          </ul>
        </div>
      ))}
    </section>
  );
}

function DailySeries({ history }: { history: RenewalHistory }) {
  const peaks = METRICS.map((metric) => {
    const max = Math.max(0, ...history.days.map((day) => day[metric.id]));
    return { ...metric, max, days: max ? history.days.filter((day) => day[metric.id] === max) : [] };
  });
  const [selected, setSelected] = useState(() => Math.max(0, history.days.findIndex((day) => day.sales > 0)));
  const [preview, setPreview] = useState<number | null>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const focused = history.days[preview ?? selected];
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: history.days.length - 1 }[event.key];
    if (target == null) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(target, history.days.length - 1));
    setSelected(next);
    buttons.current.get(next)?.focus();
  };

  return <>
    <p className="renewal-history__window">
      {formatDay(history.start)} a {formatDay(history.end)} · Horário de Brasília
      {history.firstSale && <> · Primeiro pedido registrado em {formatDay(history.firstSale)}</>}
    </p>
    <ul className="renewal-history__peaks" aria-label="Picos diários">
      {peaks.map(({ id, label, max, days }) => <li key={id} data-metric={id}>
        <strong>{label}</strong><span>{max ? `Pico de ${integer.format(max)} em ${days.map((day) => formatDay(day.day, true)).join(', ')}` : 'Sem registros'}</span>
      </li>)}
    </ul>
    <div className="renewal-history__scroll">
      <div className="renewal-history__chart" role="group" aria-label="Série diária. Use as setas para mudar de dia."
        onPointerLeave={() => setPreview(null)}>
        {history.days.map((day, index) => (
          <button key={day.day} type="button" tabIndex={selected === index ? 0 : -1}
            ref={(node) => { if (node) buttons.current.set(index, node); else buttons.current.delete(index); }}
            aria-pressed={selected === index}
            aria-label={`${formatDay(day.day)}, ${METRICS.map(({ id, label }) => `${day[id]} ${label.toLowerCase()}`).join(', ')}`}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') setPreview(index); }}
            onFocus={() => setPreview(index)}
            onBlur={() => setPreview(null)}
            onClick={() => { setSelected(index); setPreview(null); }}
            onKeyDown={(event) => move(event, index)}>
            <span className="renewal-history__bars" aria-hidden="true">
              {peaks.map(({ id, max }) => <i key={id} data-metric={id} data-empty={day[id] === 0}
                style={{ '--bar-height': `${max ? day[id] / max * 100 : 0}%` } as CSSProperties} />)}
            </span>
            <span className="renewal-history__tick" aria-hidden="true">{(index === 0 || day.day.endsWith('-01')) && formatDay(day.day, true)}</span>
          </button>
        ))}
      </div>
    </div>
    {focused && <MovementDetails day={focused} />}
    <details className="renewal-history__disclosure">
      <summary><History aria-hidden="true" />Tabela diária<ChevronDown aria-hidden="true" /></summary>
      <div className="renewal-history__table">
        <table>
          <caption className="sr-only">Totais e detalhes por dia</caption>
          <thead><tr><th scope="col">Data</th>{METRICS.map(({ id, label }) => <th key={id} scope="col">{label}</th>)}</tr></thead>
          <tbody>{history.days.map((day, index) => <tr key={day.day}>
            <th scope="row"><button type="button" aria-pressed={selected === index} onClick={() => {
              setSelected(index); setPreview(null); buttons.current.get(index)?.focus();
            }}>{formatDay(day.day, true)}</button></th>
            {METRICS.map(({ id }) => <td key={id}>{integer.format(day[id])}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </details>
    {history.afterWindow.length > 0 && <details className="renewal-history__disclosure">
      <summary><History aria-hidden="true" />Assinaturas após a janela ({history.afterWindow.length})<ChevronDown aria-hidden="true" /></summary>
      <ul>{history.afterWindow.map((item) => <li key={item.order}>
        <time dateTime={item.day}>{formatDay(item.day)}</time> · {item.name ?? 'Empresa não identificada'}
        {item.refs.length > 0 && <div>{item.refs.map(lotReference).join(' / ')}</div>}
      </li>)}</ul>
    </details>}
    <p className="renewal-history__coverage">A série registra pedidos, lotes e conclusões de assinatura nas datas dos respectivos eventos. Estornos e cancelamentos aparecem no dia em que ocorreram. As assinaturas posteriores dos pedidos do recorte aparecem em separado.</p>
    {Object.values(history.coverage).some(Boolean) && <p className="renewal-history__coverage">
      Cobertura parcial · {history.coverage.unplacedLots} vínculos de lote sem data comprovada,
      {' '}{history.coverage.legacyWithoutConfirmation} vendas legadas sem confirmação comprovada e
      {' '}{history.coverage.salesWithoutStage} registros avulsos sem etapa vinculada.
    </p>}
  </>;
}

function RenewalHistoryBody({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ['commercial-renewal-history', projectId],
    queryFn: () => loadHistory(projectId),
    gcTime: 0,
    retry: false,
    meta: { persist: false },
  });
  if (query.isPending) return <p role="status">Carregando histórico…</p>;
  if (query.isError) return <p role="alert">Não foi possível consultar o histórico. <button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></p>;
  return <DailySeries history={query.data} />;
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
          <DialogTitle>Histórico da Renovação</DialogTitle>
          <DialogDescription>Movimento comercial diário da Fenasoja 2028</DialogDescription>
        </div>
        <RenewalHistoryBody projectId={projectId} />
      </DialogContent>
    </Dialog>
  );
}
