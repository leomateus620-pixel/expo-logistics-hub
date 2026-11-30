export type ChartKind = 'bars' | 'columns' | 'trend' | 'donut' | 'stacked';
export type ChartUnit = 'un' | 'L' | 'kWh' | 'BRL' | 'vales' | 'pontos' | 'fornecedores' | 'destinos';
export type ChartOption = { value: string; label: string };
export interface ChartFilter {
  label: string;
  key: string;
  options: ChartOption[];
  value: string;
}
export interface ChartRow {
  id: string;
  label: string;
  values: (number | null)[];
  params: Record<string, string>;
}
export interface OperationChart {
  title: string;
  description: string;
  kind: ChartKind;
  unit: ChartUnit;
  series: string[];
  rows: ChartRow[];
  filters: ChartFilter[];
  source: string;
  empty: string;
}
const singular: Partial<Record<ChartUnit, string>> = {
  pontos: 'ponto',
  fornecedores: 'fornecedor',
  vales: 'vale',
  destinos: 'destino',
};
export const chartValue = (value: number | null, unit: ChartUnit) =>
  value === null
    ? 'A conferir'
    : unit === 'BRL'
      ? value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
      : value.toLocaleString('pt-BR', { maximumFractionDigits: unit === 'kWh' ? 4 : 3 }) +
        ' ' +
        (Math.abs(value) === 1 ? (singular[unit] ?? unit) : unit);
