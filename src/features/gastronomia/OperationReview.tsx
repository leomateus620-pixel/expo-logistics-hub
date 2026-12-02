import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ChevronDown, ClipboardList, ListChecks } from 'lucide-react';
import { dateBR, inPeriod, number, tariffAt, unknownQuantity, type FinanceReport } from './finance';
import { EnergyIcon, VoucherIcon } from './menuIcons';
import { gastroLink } from './period';
import type { useFinanceReport } from './useFinanceReport';

function reviewEntries(report: FinanceReport) {
  const entries = [];
  const active = report.events.filter(e => !e.superseded && inPeriod(report, e));
  for (const point of report.points) {
    const awaiting = point.pending_days.length;
    const pendingReading = active.some(e => e.lot_id === point.lot_id && e.operator_id === point.operator_id && e.energy?.verification === 'pending');
    if (!awaiting && !pendingReading) continue;
    entries.push({
      key: 'energy-' + point.lot_id + '-' + point.operator_id,
      label: awaiting ? 'Energia a conferir' : 'Leitura a conferir',
      detail: awaiting ? point.pending_days.map(dateBR).join(' · ') : 'Leitura registrada, aguardando conferência',
      point: point.point_name, operator: point.operator_name, Icon: EnergyIcon,
      menu: 'energia', filters: { ponto: point.lot_id, fornecedor: point.operator_id, filtro: 'pendente' },
    });
  }
  for (const receipt of active) {
    if (receipt.kind !== 'receipt' || !receipt.lot_id || !receipt.operator_id) continue;
    const count = receipt.items.reduce((sum, item) => sum + unknownQuantity(report, receipt, item), 0);
    if (count <= 0) continue;
    entries.push({
      key: receipt.id, label: 'Origem de vales a conciliar',
      detail: number(count) + (count === 1 ? ' vale' : ' vales') + ' · ' + dateBR(receipt.day),
      point: receipt.point_name, operator: receipt.operator_name, Icon: VoucherIcon,
      menu: 'gastos-por-ponto', filters: { ponto: receipt.lot_id, fornecedor: receipt.operator_id, filtro: 'recebimentos' },
    });
  }
  return entries;
}

export function OperationReview({ query, params }: { query: ReturnType<typeof useFinanceReport>; params: URLSearchParams }) {
  const report = query.data;
  const entries = useMemo(() => report ? reviewEntries(report) : [], [report]);
  const hasActivity = report?.events.some(e => !e.superseded && inPeriod(report, e) && e.kind !== 'tariff');
  function entry(row: (typeof entries)[number]) {
    const Icon = row.Icon;
    return <li key={row.key}><Link to={gastroLink(row.menu, params, row.filters)}>
      <Icon aria-hidden size={20} /><span><strong>{row.label}</strong>
        <span>{[row.point, row.operator].filter(Boolean).join(' · ')}</span><small>{row.detail}</small></span>
      <ArrowUpRight aria-hidden size={17} />
    </Link></li>;
  }
  return <section className="gastro-review" aria-labelledby="gastro-review-title">
    <header><ListChecks aria-hidden size={21} /><h2 id="gastro-review-title">Conferência do período</h2></header>
    {query.isError ? <p role="alert">Erro ao carregar a conferência. <button onClick={() => void query.refetch()}>Tentar novamente</button></p>
      : !report ? <p role="status">Consultando lançamentos…</p>
      : <>{entries.length ? <><ul>{entries.slice(0, 3).map(entry)}</ul>
        {entries.length > 3 && <details className="gastro-disclosure"><summary><ClipboardList size={17} />Ver mais pendências ({entries.length - 3})<ChevronDown size={16} /></summary>
          <ul>{entries.slice(3).map(entry)}</ul></details>}</>
        : <p className="gastro-review-state"><CheckCircle2 aria-hidden size={18} />
          {hasActivity ? 'Nenhuma pendência de energia ou de origem dos vales neste período.' : 'Sem lançamentos de vales ou energia no período.'}</p>}
        {!tariffAt(report, 'energia', report.to) && <p className="gastro-review-rate">Tarifa de energia não configurada para o período. <Link to={gastroLink('energia', params, { acao: 'tarifa' })}>Consultar tarifas</Link></p>}
      </>}
  </section>;
}
