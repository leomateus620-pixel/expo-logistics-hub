import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CircleAlert } from 'lucide-react';
import { getCommissionModule } from '@/modules/commissions/commissionRegistry';
import { useGastroCatalog } from './catalog';
import { financeReport } from './finance';
import { loadBeverageReport, useBeverageReport } from './beverage';
import { useFinanceReport } from './useFinanceReport';
import { OperationReview } from './OperationReview';
import { CalendarForm } from './CalendarForm';
import { BeverageIcon, EnergyIcon, SettlementIcon, VoucherIcon } from './menuIcons';
import type { MenuProps } from './shared';
import { gastroLink, localDay, periodLabel } from './period';
import type { GastroContext } from './context';
import { OperationChartCard } from './OperationChartCard';
import { comparisonPeriod } from './DashboardHeader';
import { DashboardMapSlot } from './MapPreviewScope';
import DashboardAgenda from './DashboardAgenda';
import { dashboardModels } from './dashboardModels';

const actions = [
  { menu: 'consumo', action: 'entregar', label: 'Entregar vales', Icon: VoucherIcon },
  { menu: 'gastos-por-ponto', action: 'receber', label: 'Receber vales', Icon: SettlementIcon },
  { menu: 'energia', action: 'energia', label: 'Registrar energia', Icon: EnergyIcon },
  { menu: 'distribuicao-bebidas', action: 'distribuir', label: 'Distribuir bebidas', Icon: BeverageIcon },
];
const workOrder = [
  'consumo',
  'gastos-por-ponto',
  'energia',
  'distribuicao-bebidas',
  'fornecedores',
  'locacoes',
  'locais',
];
const prepOrder = [
  'locacoes',
  'locais',
  'fornecedores',
  'consumo',
  'gastos-por-ponto',
  'energia',
  'distribuicao-bebidas',
];
export function Dashboard({
  context,
  params,
  ...props
}: MenuProps & { context: GastroContext; params: URLSearchParams }) {
  const [, setParams] = useSearchParams();
  const catalog = useGastroCatalog(props.projectId, props.day || props.to, props.from, props.to);
  const finance = useFinanceReport(props);
  const beverages = useBeverageReport(props.projectId, props.from, props.to, props.userId);
  const compare = comparisonPeriod(params);
  const comparison = useQuery({
    queryKey: ['gastronomia', props.userId, props.projectId, 'comparison', compare?.from, compare?.to],
    enabled: !!compare,
    queryFn: () =>
      Promise.all([
        financeReport(props.projectId, compare!.from, compare!.to),
        loadBeverageReport(props.projectId, compare!.from, compare!.to),
      ]),
    retry: 1,
  });
  const models = dashboardModels(params, catalog.data, finance.data, beverages.data);
  const prior = compare && comparison.data ? dashboardModels(params, undefined, ...comparison.data) : {};
  const otherPeriod = compare
    ? new URLSearchParams({ periodo: 'intervalo', dia: compare.from, de: compare.from, ate: compare.to })
    : undefined;
  const entries = getCommissionModule('gastronomia')!.menus;
  const chosenDay = params.get('dia') || params.get('de') || localDay();
  const planning = !context.starts_on || chosenDay < context.starts_on;
  const order = planning ? prepOrder : workOrder;
  function setFilter(key: string, value: string) {
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }
  function renderChart(key: string) {
    const menu = entries.find((m) => m.path === key)!;
    const positions = ['fornecedores', 'locacoes', 'locais'].includes(key);
    const query = positions ? catalog : key === 'distribuicao-bebidas' ? beverages : finance;
    if (query.isError)
      return (
        <section className="gastro-chart-card p-4" key={key} role="alert">
          <CircleAlert size={18} />
          <h2>{menu.label}</h2>Erro ao consultar.{' '}
          <button className="underline" onClick={() => query.refetch()}>
            Tentar novamente
          </button>
        </section>
      );
    if (!models[key])
      return (
        <section className="gastro-chart-card p-4" role="status" key={key}>
          <h2>{menu.label}</h2>Carregando…
        </section>
      );
    return (
      <OperationChartCard
        key={key}
        menu={menu}
        chart={models[key]}
        comparison={prior[key]}
        params={params}
        otherPeriod={otherPeriod}
        positionOnly={positions}
        periodLabel={periodLabel(props.from, props.to)}
        comparisonLabel={compare ? periodLabel(compare.from, compare.to) : undefined}
        setFilter={setFilter}
      />
    );
  }
  return (
    <>
      <nav className="gastro-quick" aria-label="Lançamentos da feira">
        {actions.map(({ menu, action, label, Icon }) => (
          <Link key={menu} to={gastroLink(menu, params, { acao: action })}>
            <Icon size={18} />
            <span>{label}</span>
            <ArrowUpRight size={14} />
          </Link>
        ))}
      </nav>
      <OperationReview query={finance} params={params} />
      {planning && !context.starts_on && <CalendarForm context={context} />}
      {compare && (comparison.isPending || comparison.isError) && (
        <div role="status">
          {comparison.isPending ? (
            'Consultando o período de comparação…'
          ) : (
            <button onClick={() => comparison.refetch()}>
              Erro ao consultar a comparação. Tentar novamente
            </button>
          )}
        </div>
      )}
      <section className="gastro-operation-group" aria-label="Operação do período">
        <h2>Operação do período</h2>
        <div className="gastro-chart-grid">{order.filter(key => !['locacoes', 'locais', 'fornecedores'].includes(key)).map(renderChart)}</div>
      </section>
      <section className="gastro-operation-group" aria-label="Cadastros da feira">
        <h2>Cadastros da feira</h2>
        <div className="gastro-chart-grid">{order.filter(key => ['locacoes', 'locais', 'fornecedores'].includes(key)).map(renderChart)}</div>
      </section>
      <div className="gastro-live-context">
        <DashboardMapSlot />
        <DashboardAgenda {...props} orgId={context.org_id} edition={context.edition} />
      </div>
      {!!context.starts_on && <CalendarForm context={context} />}
    </>
  );
}
