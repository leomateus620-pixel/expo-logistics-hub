import { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import {
  catalogIndicators,
  catalogSections,
  fetchCatalog,
  filterCatalog,
  type CatalogSection,
} from './catalog';
import {
  financeIndicators,
  financeReport,
  financeSections,
  categories,
  filterFinance,
  type FinanceArea,
  type Category,
} from './finance';
import { beverageSections, filterBeverageRows, loadBeverageReport } from './beverage';
import { exportReport, type MenuProps, type ReportSection } from './shared';
import { comparisonPeriod } from './DashboardHeader';
import { dashboardModels } from './dashboardModels';
import { chartValue, type OperationChart } from './chartTypes';
import { displayDay, periodLabel } from './period';

const catalogMenus = ['fornecedores', 'locacoes', 'locais'];
const financeMenus = ['energia', 'gastos-por-ponto', 'consumo'];
export async function loadSections(props: MenuProps, menu: string, params: URLSearchParams) {
  const all = menu === 'dashboard';
  const [catalog, financial, beverage] = await Promise.all([
    all || catalogMenus.includes(menu) || (['energia', 'gastos-por-ponto'].includes(menu) && params.has('q'))
      ? fetchCatalog(props.projectId, props.day || props.to, props.from, props.to)
      : null,
    all || financeMenus.includes(menu) ? financeReport(props.projectId, props.from, props.to) : null,
    all || menu === 'distribuicao-bebidas' ? loadBeverageReport(props.projectId, props.from, props.to) : null,
  ]);
  const sections: ReportSection[] = [];
  const scope = all ? undefined : menu;
  if (catalog && (all || catalogMenus.includes(menu))) {
    const filtered = all ? catalog : filterCatalog(catalog, menu as CatalogSection, params);
    sections.push(
      {
        title: 'Posição dos cadastros e da carteira comercial',
        source: 'Catálogo comercial e vínculos operacionais, posição atual',
        columns: ['Indicador', 'Posição'],
        rows: catalogIndicators(filtered)
          .filter((i) => all || i.menu === menu)
          .map((i) => [i.label, i.value]),
      },
      ...catalogSections(filtered, scope),
    );
  }
  if (financial) {
    const cat = params.get('tipo') as Category | null;
    if (all)
      sections.push({
        title: 'Conciliação do período',
        source: 'Vales conferidos, devoluções e cobranças aprovadas',
        columns: ['Indicador', 'Apuração'],
        rows: financeIndicators(financial).map((i) => [i.label, i.value]),
      });
    sections.push(
      ...financeSections(
        all ? financial : filterFinance(financial, menu as FinanceArea, params, catalog?.points),
        scope,
        params.get('ponto') || undefined,
        params.get('fornecedor') || undefined,
        params.get('comissao') || undefined,
        cat && Object.prototype.hasOwnProperty.call(categories, cat) ? cat : undefined,
      ),
    );
  }
  if (beverage) sections.push(...beverageSections(filterBeverageRows(beverage, params)));
  if (all && catalog && financial && beverage) {
    const current = dashboardModels(params, catalog, financial, beverage);
    const compared = comparisonPeriod(params);
    const prior = compared
      ? await Promise.all([
          financeReport(props.projectId, compared.from, compared.to),
          loadBeverageReport(props.projectId, compared.from, compared.to),
        ])
      : null;
    const comparison = prior ? dashboardModels(params, undefined, ...prior) : {};
    const append = (model: OperationChart, period: string) => {
      const filters = model.filters.map(
        (f) => f.label + ' · ' + (f.options.find((o) => o.value === f.value)?.label || f.value),
      );
      sections.push({
        title: model.title + ' · ' + period,
        source: [model.source, ...filters].join(' / '),
        columns: ['Seleção', ...model.series],
        rows: model.rows.map((row) => [row.label, ...row.values.map((v) => chartValue(v, model.unit))]),
      });
    };
    for (const [key, model] of Object.entries(current)) {
      append(model, periodLabel(props.from, props.to));
      if (compared && comparison[key])
        append(comparison[key], 'Comparação ' + periodLabel(compared.from, compared.to));
    }
  }
  if (!all) {
    const id = (key: string) => params.get(key);
    const point = catalog?.points.find((p) => p.id === id('ponto'));
    const party = financial?.points.find((p) => p.operator_id === id('fornecedor'));
    const provider = catalog?.suppliers.find((s) => s.id === id('fornecedor'));
    const statuses: Record<string, string> = {
      AVAILABLE: 'Disponível',
      SOLD: 'Contratado',
      SALE_OPEN: 'Venda em aberto',
      BLOCKED: 'Bloqueado',
      UNAVAILABLE: 'Indisponível',
      vinculado: 'Vinculado a ponto',
      incompleto: 'Cadastro a completar',
      suprimento: 'Somente suprimento',
      contratado: 'Contratado',
      pendente: 'A conferir',
      pagar: 'Saldo a pagar',
      receber: 'Saldo a receber',
      medida: 'Com medição',
      recebimentos: 'Com recebimentos',
      utilizados: 'Com utilização',
      cobrada: 'Cobrança aprovada',
      RENOVACAO: 'Renovação',
      SEGUNDA_ETAPA: 'Segunda etapa',
      FIXO: 'Preço por ponto',
    };
    const activeFilters: [string, string, string | undefined][] = [
      ['q', 'Busca', undefined],
      ['situacao', 'Situação', statuses[id('situacao') || '']],
      ['etapa', 'Etapa', statuses[id('etapa') || '']],
      ['filtro', 'Situação', statuses[id('filtro') || '']],
      ['tipo', 'Tipo de vale', categories[id('tipo') as Category]],
      [
        'estrutura',
        'Estrutura',
        catalog?.points.find((p) => p.structure_id === id('estrutura'))?.structure_name,
      ],
      ['ponto', 'Ponto', point?.name || financial?.points.find((p) => p.lot_id === id('ponto'))?.point_name],
      ['fornecedor', 'Fornecedor', provider?.trade_name || provider?.name || party?.operator_name],
      ['comissao', 'Comissão', financial?.commissions.find((c) => c.id === id('comissao'))?.name],
      ['destino', 'Destino', beverage?.find((r) => r.destination_id === id('destino'))?.destination],
      ['bebida', 'Bebida', beverage?.find((r) => r.product_id === id('bebida'))?.product],
      ['diaBebida', 'Dia da distribuição', id('diaBebida') ? displayDay(id('diaBebida')!) : undefined],
    ];
    const rows = activeFilters
      .filter(([key]) => id(key))
      .map(([key, label, value]) => [label, value || id(key)!]);
    if (rows.length)
      sections.unshift({
        title: 'Seleção da emissão',
        source: 'Filtros ativos da consulta',
        columns: ['Filtro', 'Valor selecionado'],
        rows,
      });
  }
  return sections;
}
export function Reports({
  menu,
  title,
  params,
  ...props
}: MenuProps & { menu: string; title: string; params: URLSearchParams }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function issue(print: boolean) {
    if (busy) return;
    setBusy(true);
    setError('');
    // Resolve fresh scoped data for every issue, including after a role or account change.
    const viewer = print ? window.open('', '_blank') : null;
    if (viewer) viewer.opener = null;
    try {
      if (print && !viewer) throw new Error('Permita abrir a janela de impressão.');
      const sections = await loadSections(props, menu, params);
      const operator = user?.user_metadata?.full_name || user?.email || props.userId;
      await exportReport({
        title,
        operator,
        period: periodLabel(props.from, props.to),
        sections,
        print,
        viewer,
        projectId: props.projectId,
        userId: props.userId,
      });
    } catch (err) {
      viewer?.close();
      setError(err instanceof Error ? err.message : 'Erro ao emitir relatório.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="relatorios" aria-label="Relatórios" className="gastro-reports">
      <div>
        <h2>{menu === 'dashboard' ? 'Relatório gerencial' : 'Relatório do menu'}</h2>
        <p>
          {periodLabel(props.from, props.to)}
          {menu === 'dashboard' ? ' · Sete operações' : ''}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="gastro-button" onClick={() => issue(false)} disabled={busy}>
          <Download size={17} />
          Baixar PDF
        </button>
        <button className="gastro-button" onClick={() => issue(true)} disabled={busy}>
          <Printer size={17} />
          Imprimir
        </button>
      </div>
      {busy && <p role="status">Preparando relatório…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
