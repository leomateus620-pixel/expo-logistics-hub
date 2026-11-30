import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChartNoAxesCombined, Table2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CommissionMenuItem } from '@/modules/commissions/commissionRegistry';
import { chartValue, type ChartRow, type OperationChart } from './chartTypes';
import { gastroLink } from './period';

const palette = ['#103b67', '#d6a20a', '#08775f', '#5783a7', '#637b37'];
const short = (s: string) =>
  /^\d{2}\/\d{2}\/\d{4}$/.test(s) ? s.slice(0, 5) : s.length > 18 ? s.slice(0, 17) + '…' : s;
type PlotProps = { chart: OperationChart; domain: [number, number]; onOpen: (row: ChartRow) => void };
function ChartPlot({ chart, domain, onOpen }: PlotProps) {
  const shown = chart.kind === 'trend' ? chart.rows : chart.rows.slice(0, 6);
  const records = shown.map((r, index) => ({
    ...r,
    index,
    ...Object.fromEntries(r.values.map((v, i) => ['v' + i, v])),
  }));
  const showRecord = (item: { payload?: ChartRow }) => {
    if (item.payload) onOpen(item.payload);
  };
  const tip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: ChartRow }>;
  }) => {
    const row = payload?.[0]?.payload;
    return active && row ? (
      <div className="gastro-chart-tip">
        <strong>{row.label}</strong>
        {row.values.map((v, i) => (
          <span key={i}>
            {chart.series[i]} · {chartValue(v, chart.unit)}
          </span>
        ))}
      </div>
    ) : null;
  };
  if (!shown.length || !shown.some((r) => r.values.some((v) => v !== null)))
    return (
      <p className="gastro-chart-empty">
        <ChartNoAxesCombined aria-hidden size={22} />
        {shown.length ? 'Valores a conferir para esta seleção.' : chart.empty}
      </p>
    );
  if (chart.kind === 'donut' && shown.some((r) => Number(r.values[0]) > 0))
    return (
      <div className="gastro-distribution-chart">
        <ResponsiveContainer width="100%" height={150}>
          <PieChart>
            <Pie
              data={records}
              dataKey="v0"
              nameKey="label"
              innerRadius="60%"
              outerRadius="96%"
              paddingAngle={2}
              isAnimationActive={false}
              onClick={(_, i) => onOpen(shown[i])}
              cursor="pointer"
            >
              {records.map((r, i) => (
                <Cell key={r.id} fill={palette[i % palette.length]} />
              ))}
            </Pie>
            <Tooltip content={tip} />
          </PieChart>
        </ResponsiveContainer>
        <ul>
          {records.map((r, i) => (
            <li key={r.id}>
              <button onClick={() => onOpen(r)}>
                <i style={{ background: palette[i % palette.length] }} />
                {r.label}
                <strong>{chartValue(r.values[0], chart.unit)}</strong>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  const vertical = chart.kind === 'bars' || chart.kind === 'stacked';
  const tick = { fontSize: 11, fill: '#394e64' };
  const axisValue = (v: number) =>
    new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  const axes = (
    <>
      <CartesianGrid stroke="#d6e0e8" strokeDasharray="3 4" vertical={vertical} horizontal={!vertical} />
      <XAxis
        type={vertical ? 'number' : 'category'}
        dataKey={vertical ? undefined : 'label'}
        domain={vertical ? domain : undefined}
        tick={tick}
        axisLine={false}
        tickLine={false}
        tickFormatter={vertical ? axisValue : short}
        tickMargin={7}
        padding={vertical ? undefined : { left: 12, right: 12 }}
        minTickGap={16}
      />
      <YAxis
        type={vertical ? 'category' : 'number'}
        dataKey={vertical ? 'label' : undefined}
        domain={vertical ? undefined : domain}
        tick={tick}
        tickFormatter={vertical ? short : axisValue}
        width={vertical ? 96 : 42}
        tickLine={false}
        axisLine={false}
        interval={vertical ? 0 : 'preserveEnd'}
      />
      <Tooltip content={tip} cursor={{ fill: '#153a6120' }} />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height={vertical ? Math.max(170, 42 * shown.length + 45) : 186}>
      {chart.kind === 'trend' ? (
        <AreaChart
          data={records}
          margin={{ top: 12, bottom: 6, left: 0, right: 12 }}
          onClick={(s) => {
            const i = s?.activeTooltipIndex;
            if (i != null && shown[Number(i)]) onOpen(shown[Number(i)]);
          }}
        >
          {axes}
          {chart.series.map((name, i) => (
            <Area
              key={name}
              type="linear"
              dataKey={'v' + i}
              name={name}
              stroke={palette[i % palette.length]}
              fill={palette[i % palette.length]}
              fillOpacity={i === 0 ? 0.12 : 0.03}
              strokeWidth={2.4}
              strokeDasharray={i === 1 ? '5 4' : undefined}
              dot={{ r: 3.5 }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      ) : (
        <BarChart
          data={records}
          layout={vertical ? 'vertical' : 'horizontal'}
          barGap={3}
          barCategoryGap="23%"
          margin={{ top: 12, bottom: 4, left: 0, right: 12 }}
        >
          {axes}
          {domain[0] < 0 &&
            (vertical ? <ReferenceLine x={0} stroke="#102b49" /> : <ReferenceLine y={0} stroke="#102b49" />)}
          {chart.series.map((name, i) => (
            <Bar
              key={name}
              dataKey={'v' + i}
              name={name}
              fill={palette[i % palette.length]}
              maxBarSize={28}
              radius={2}
              cursor="pointer"
              stackId={chart.kind === 'stacked' ? 'volume' : undefined}
              onClick={showRecord}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

function scale(chart: OperationChart, other?: OperationChart): [number, number] {
  let low = 0,
    high = 0;
  for (const r of [...chart.rows, ...(other?.rows ?? [])]) {
    if (chart.kind === 'stacked')
      high = Math.max(
        high,
        r.values.reduce<number>((n, v) => n + Math.max(0, v ?? 0), 0),
      );
    for (const v of r.values)
      if (v !== null) {
        low = Math.min(low, v);
        high = Math.max(high, v);
      }
  }
  return [low, high || 1];
}
export function OperationChartCard({
  menu,
  chart,
  comparison,
  params,
  otherPeriod,
  periodLabel,
  comparisonLabel,
  positionOnly,
  setFilter,
}: {
  menu: CommissionMenuItem;
  chart: OperationChart;
  comparison?: OperationChart;
  params: URLSearchParams;
  otherPeriod?: URLSearchParams;
  periodLabel: string;
  comparisonLabel?: string;
  positionOnly?: boolean;
  setFilter: (key: string, value: string) => void;
}) {
  const [table, setTable] = useState(false);
  const navigate = useNavigate();
  const Icon = menu.icon;
  const renderPeriod = (model: OperationChart, p: URLSearchParams, label: string) => {
    const href = (r: ChartRow) => gastroLink(menu.path, p, r.params);
    return (
      <div className="gastro-chart-period" key={label}>
        {comparison && <h4>{label}</h4>}
        {table ? (
          <div className="gastro-chart-table">
            <table>
              <caption className="sr-only">
                {model.title} · {label}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Seleção</th>
                  {model.series.map((s) => (
                    <th key={s} scope="col">
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {model.rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <Link to={href(r)}>{r.label}</Link>
                    </th>
                    {r.values.map((v, i) => (
                      <td key={i}>{chartValue(v, model.unit)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!model.rows.length && <p>{model.empty}</p>}
          </div>
        ) : (
          <>
            <ChartPlot chart={model} domain={scale(chart, comparison)} onOpen={(r) => navigate(href(r))} />
            {model.kind !== 'donut' && model.rows.length > 0 && (
              <label className="gastro-chart-drill">
                <span>Consultar lançamentos</span>
                <select
                  value=""
                  onChange={(e) => {
                    const r = model.rows.find((r) => r.id === e.target.value);
                    if (r) navigate(href(r));
                  }}
                >
                  <option value="">
                    Selecionar {menu.path === 'consumo' ? 'comissão ou dia' : 'registro'}
                  </option>
                  {model.rows.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} ·{' '}
                      {r.values.map((v, i) => model.series[i] + ' ' + chartValue(v, model.unit)).join(' / ')}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
      </div>
    );
  };
  return (
    <article className="gastro-chart-card" aria-label={menu.label} data-chart-menu={menu.path}>
      <header>
        <span className="gastro-chart-icon">
          <Icon size={22} aria-hidden />
        </span>
        <div>
          <Link className="gastro-chart-menu" to={gastroLink(menu.path, params)}>
            {menu.label}
            <ArrowUpRight size={13} />
          </Link>
          <h2>{chart.title}</h2>
        </div>
        <button
          className="gastro-chart-toggle"
          onClick={() => setTable((v) => !v)}
          aria-pressed={table}
          aria-label={(table ? 'Ver gráfico de ' : 'Ver tabela de ') + menu.label}
        >
          {table ? <ChartNoAxesCombined size={17} /> : <Table2 size={17} />}
          <span>{table ? 'Gráfico' : 'Tabela'}</span>
        </button>
      </header>
      <p className="gastro-chart-description">{chart.description}</p>
      <div className="gastro-chart-filters">
        {chart.filters.map((f) => (
          <label key={f.key}>
            {f.label}
            <select aria-label={f.label} value={f.value} onChange={(e) => setFilter(f.key, e.target.value)}>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {chart.kind !== 'donut' && (
        <div className="gastro-chart-legend">
          {chart.series.map((s, i) => (
            <span key={s}>
              <i style={{ background: palette[i % palette.length] }} />
              {s}
            </span>
          ))}
        </div>
      )}
      {renderPeriod(chart, params, periodLabel)}
      {comparison && otherPeriod && comparisonLabel && renderPeriod(comparison, otherPeriod, comparisonLabel)}
      <footer>
        {!positionOnly && <span>{periodLabel} · </span>}
        {chart.source}
        {!table && chart.kind !== 'trend' && chart.rows.length > 6
          ? ' · Seis primeiros no gráfico, lista completa na tabela'
          : ''}
      </footer>
    </article>
  );
}
