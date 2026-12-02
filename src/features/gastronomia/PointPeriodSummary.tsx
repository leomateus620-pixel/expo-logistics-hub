import { Link } from 'react-router-dom';
import { ArrowUpRight, Clock3, FileSearch, ReceiptText } from 'lucide-react';
import type { CatalogPoint } from './catalog';
import { dateBR, inPeriod, money } from './finance';
import { gastroLink, periodLabel } from './period';
import type { useFinanceReport } from './useFinanceReport';

interface Props {
  point: CatalogPoint;
  query: ReturnType<typeof useFinanceReport>;
  params: URLSearchParams;
  returnTo: string;
}

export function PointPeriodSummary({ point, query, params, returnTo }: Props) {
  const report = query.data;
  const totals = report?.points.filter(p => p.lot_id === point.id) ?? [];
  const currentId = point.operator_id;
  function links(operatorId?: string) {
    const scope: Record<string, string> = { ponto: point.id };
    if (operatorId) scope.fornecedor = operatorId;
    const state = { gastroPointReturn: returnTo };
    return <nav className="gastro-point-links" aria-label="Consultar operação deste operador">
      <Link state={state} to={gastroLink('energia', params, scope)}>Energia <ArrowUpRight size={15} /></Link>
      <Link state={state} to={gastroLink('gastos-por-ponto', params, scope)}>Vales e acerto <ArrowUpRight size={15} /></Link>
    </nav>;
  }
  return <section className="gastro-point-period" aria-label="Apuração do ponto no período">
    <header><ReceiptText size={18} aria-hidden /><h4>Apuração do ponto</h4></header>
    {query.isError ? <p role="alert">Erro ao carregar a apuração. <button onClick={() => void query.refetch()}>Tentar novamente</button></p>
      : !report ? <p role="status">Consultando o período…</p>
      : <><p>{periodLabel(report.from, report.to)}</p>
        {!point.operator_id && <p className="gastro-point-state">Operador não configurado na data consultada.</p>}
        {currentId && !totals.some(p => p.operator_id === currentId) && <div className="gastro-operator"><strong>{point.operator_name}</strong>
          <p>Sem lançamentos no período.</p>{links(currentId)}</div>}
        {!totals.length && !point.operator_id && <><p>Sem lançamentos no período.</p>{links()}</>}
        {totals.map(total => {
          const entries = report.events.filter(e => !e.superseded && inPeriod(report, e) && e.lot_id === point.id && e.operator_id === total.operator_id);
          const hasReceipt = entries.some(e => e.kind === 'receipt');
          const approved = total.energy_ready || total.energy_partial;
          const waiting = total.pending_days.length > 0 || entries.some(e => e.energy?.verification === 'pending');
          return <div key={total.operator_id} className="gastro-operator">
            <strong>{total.operator_name}</strong>
            <p className="gastro-point-state"><Clock3 size={15} aria-hidden />
              {total.energy_partial ? 'Parcial' : total.energy_ready ? 'Energia apurada' : waiting ? 'Energia a conferir' : 'Sem apuração de energia'}
            </p>
            <dl><div><dt>Crédito dos vales</dt><dd>{hasReceipt ? money(total.credit) : 'Sem lançamento'}</dd></div>
              <div><dt>Energia deduzida</dt><dd>{approved ? money(total.charged) : 'A apurar'}</dd></div>
              <div><dt>Saldo apurado</dt><dd>{approved ? money(total.approved_balance) : 'A apurar'}</dd></div></dl>
            {total.pending_days.length > 0 && <p><FileSearch size={15} aria-hidden /> Conferir energia de {total.pending_days.map(dateBR).join(', ')}</p>}
            {links(total.operator_id)}
          </div>;
        })}</>}
  </section>;
}
