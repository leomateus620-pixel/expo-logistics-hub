import {
  categories,
  categoryKeys,
  commissionBalance,
  inPeriod,
  type Category,
  type FinanceReport,
} from './finance';
import { beverageRanking, type BeverageRow } from './beverage';
import { displayDay } from './period';
import type { ChartFilter, ChartRow, OperationChart } from './chartTypes';

const option = (value: string, label: string) => ({ value, label });
const categoryOptions = [option('', 'Todos os vales'), ...categoryKeys.map((k) => option(k, categories[k]))];
const dayScope = (day: string) => ({ periodo: 'dia', dia: day });
const pointScope = (id: string, operator: string) => ({ ponto: id, fornecedor: operator });
const orderByFirst = (a: ChartRow, b: ChartRow) =>
  (b.values[0] ?? 0) - (a.values[0] ?? 0) || a.label.localeCompare(b.label, 'pt-BR');

export function consumptionChart(report: FinanceReport, params: URLSearchParams): OperationChart {
  const group = params.get('valeEixo') === 'dia' ? 'dia' : 'comissao';
  const category = categoryKeys.find((k) => k === params.get('valeTipo'));
  const filters: ChartFilter[] = [
    {
      label: 'Agrupar',
      key: 'valeEixo',
      value: group,
      options: [option('comissao', 'Por comissão'), option('dia', 'Por dia')],
    },
    { label: 'Vale', key: 'valeTipo', value: category || '', options: categoryOptions },
  ];
  const scope = (c?: Category): Record<string, string> => (c ? { tipo: c } : {});
  const events = report.events.filter(
    (e) =>
      !e.superseded &&
      inPeriod(report, e) &&
      ['forecast', 'issue', 'return'].includes(e.kind) &&
      (!category || e.items.some((i) => i.category === category)),
  );
  const days = [...new Set(events.map((e) => e.day))].sort();
  const rows: ChartRow[] =
    group === 'comissao'
      ? report.commissions
          .map((c) => {
            const b = commissionBalance(report, c.id, category);
            return {
              id: c.id,
              label: c.name,
              values: [b.used, b.forecast, b.returned],
              params: { comissao: c.id, ...scope(category) },
            };
          })
          .filter((r) => r.values.some((n) => n > 0))
          .sort(orderByFirst)
      : days.map((day) => {
          const balances = report.commissions.map((c) => commissionBalance(report, c.id, category, day));
          return {
            id: day,
            label: displayDay(day),
            values: ['used', 'forecast', 'returned'].map((key) =>
              balances.reduce((s, b) => s + b[key as 'used' | 'forecast' | 'returned'], 0),
            ),
            params: { ...dayScope(day), ...scope(category) },
          };
        });
  return {
    title: 'Utilização de vales',
    description:
      group === 'dia'
        ? 'Evolução diária da utilização e da previsão'
        : 'Ranking por vales entregues menos devolvidos',
    kind: group === 'dia' ? 'trend' : 'bars',
    unit: 'vales',
    series: ['Utilizados', 'Previstos', 'Devolvidos'],
    rows,
    filters,
    source: 'Entregas, devoluções e previsões da comissão',
    empty: 'Sem movimento de vales neste período.',
  };
}

export function energyChart(report: FinanceReport, params: URLSearchParams): OperationChart {
  const view = params.get('energiaVista') === 'valor' ? 'valor' : 'consumo';
  const state = params.get('energiaEstado') || '';
  const rows = new Map<string, ChartRow>();
  for (const e of report.events) {
    const k = e.energy;
    if (
      !k ||
      e.superseded ||
      !inPeriod(report, e) ||
      !e.lot_id ||
      !e.operator_id ||
      (state && k.verification !== state)
    )
      continue;
    const id = e.lot_id + '/' + e.operator_id;
    const row = rows.get(id) ?? {
      id,
      label: [e.structure_name, e.point_name].filter(Boolean).join(' · '),
      values: [null, null],
      params: pointScope(e.lot_id, e.operator_id),
    };
    const next =
      view === 'valor'
        ? [
            k.calculated_cents === null ? null : k.calculated_cents / 100,
            k.charged_cents === null ? null : k.charged_cents / 100,
          ]
        : [
            k.mode === 'measured' || k.mode === 'exchange' ? k.kwh : null,
            k.mode === 'informed' ? k.kwh : null,
          ];
    const scale = view === 'valor' ? 100 : 10_000;
    next.forEach((n, i) => {
      if (n !== null) {
        const sum = Math.round((row.values[i] ?? 0) * scale) + Math.round(n * scale);
        row.values[i] = sum / scale;
      }
    });
    rows.set(id, row);
  }
  return {
    title: 'Medição de energia',
    description:
      view === 'valor' ? 'Cálculo e cobrança por ponto' : 'Consumo discriminado pela origem da medição',
    kind: 'columns',
    unit: view === 'valor' ? 'BRL' : 'kWh',
    series: view === 'valor' ? ['Calculada', 'Cobrada'] : ['Medido', 'Informado'],
    rows: [...rows.values()].sort(orderByFirst),
    filters: [
      {
        key: 'energiaVista',
        label: 'Medida',
        value: view,
        options: [option('consumo', 'Consumo em kWh'), option('valor', 'Cobrança em reais')],
      },
      {
        key: 'energiaEstado',
        label: 'Verificação',
        value: state,
        options: [option('', 'Todas'), option('approved', 'Aprovada'), option('pending', 'A conferir')],
      },
    ],
    source: 'Medições pela data da contabilização',
    empty: 'Nenhuma leitura para esta seleção.',
  };
}

export function settlementChart(report: FinanceReport, params: URLSearchParams): OperationChart {
  const direction = params.get('saldoSituacao') || '';
  const supplier = params.get('saldoFornecedor') || '';
  const suppliers = new Map(report.points.map((p) => [p.operator_id, p.operator_name]));
  const rows: ChartRow[] = report.points
    .filter(
      (p) =>
        (!supplier || p.operator_id === supplier) &&
        (!direction ||
          (direction === 'pendente'
            ? !p.energy_ready
            : (p.energy_ready || p.energy_partial) &&
              (direction === 'pagar' ? p.approved_balance > 0 : p.approved_balance < 0))),
    )
    .map((p) => ({
      id: p.lot_id + '/' + p.operator_id,
      label: p.structure_name + ' · ' + p.point_name,
      params: pointScope(p.lot_id, p.operator_id),
      values: [
        p.credit / 100,
        p.energy_ready || p.charged > 0 ? p.charged / 100 : null,
        p.energy_ready || p.energy_partial ? p.approved_balance / 100 : null,
      ],
    }))
    .sort(orderByFirst);
  return {
    title: 'Acerto dos pontos',
    description: 'Crédito, energia e saldo apurado por operador',
    kind: 'bars',
    unit: 'BRL',
    series: ['Crédito bruto', 'Energia deduzida', 'Saldo apurado'],
    rows,
    filters: [
      {
        key: 'saldoSituacao',
        label: 'Situação',
        value: direction,
        options: [
          option('', 'Todos os saldos'),
          option('pagar', 'A pagar'),
          option('receber', 'A receber'),
          option('pendente', 'Energia a conferir'),
        ],
      },
      {
        key: 'saldoFornecedor',
        label: 'Fornecedor',
        value: supplier,
        options: [option('', 'Todos'), ...[...suppliers].map(([id, name]) => option(id, name))],
      },
    ],
    source: 'Vales conferidos e energia aprovada. Saldo negativo representa valor a receber.',
    empty: 'Sem prestações ou cobranças para esta seleção.',
  };
}

export function supplyChart(data: BeverageRow[], params: URLSearchParams): OperationChart {
  const unit = params.get('suprimentoUnidade') === 'L' ? 'L' : 'un';
  const product = params.get('suprimentoBebida') || '';
  const group = params.get('suprimentoEixo') === 'dia' ? 'day' : 'destination';
  const filtered = data.filter((r) => !product || r.product_id === product);
  const products = new Map(data.map((r) => [r.product_id, r.product]));
  const rows: ChartRow[] = beverageRanking(filtered, group, unit).map((r) => {
    const selector: Record<string, string> = group === 'day' ? { ...dayScope(r.id) } : { destino: r.id };
    if (product) selector.bebida = product;
    const items = filtered.filter(
      (v) => v.unit === unit && (group === 'day' ? v.day : v.destination_id) === r.id,
    );
    return {
      id: r.id,
      label: group === 'day' ? displayDay(r.id) : r.name,
      values: [r.value, items.reduce((s, i) => s + Math.round(i.returned_content * 1000), 0) / 1000],
      params: selector,
    };
  });
  if (group === 'day') rows.sort((a, b) => a.id.localeCompare(b.id));
  return {
    title: 'Distribuição física',
    description:
      group === 'day'
        ? 'Distribuição líquida e retornos ao longo do período'
        : 'Destinos por quantidade líquida recebida',
    kind: group === 'day' ? 'trend' : 'bars',
    unit,
    series: ['Líquido', 'Retorno'],
    rows,
    filters: [
      {
        key: 'suprimentoEixo',
        label: 'Agrupar',
        value: group === 'day' ? 'dia' : 'destino',
        options: [option('destino', 'Por destino'), option('dia', 'Por dia')],
      },
      {
        key: 'suprimentoUnidade',
        label: 'Unidade',
        value: unit,
        options: [option('un', 'Unidades'), option('L', 'Litros')],
      },
      {
        key: 'suprimentoBebida',
        label: 'Bebida',
        value: product,
        options: [option('', 'Todas'), ...[...products].map(([id, name]) => option(id, name))],
      },
    ],
    source: 'Saídas físicas menos retornos documentados',
    empty: 'Sem entregas desta unidade e bebida no período.',
  };
}
