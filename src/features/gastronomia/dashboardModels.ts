import type { GastroCatalog } from './catalog';
import type { FinanceReport } from './finance';
import type { BeverageRow } from './beverage';
import type { OperationChart } from './chartTypes';
import { catalogChart } from './dashboardCatalogCharts';
import { consumptionChart, energyChart, settlementChart, supplyChart } from './dashboardOperationalCharts';

export function dashboardModels(
  params: URLSearchParams,
  catalog?: GastroCatalog,
  finance?: FinanceReport,
  beverage?: BeverageRow[],
) {
  const models: Record<string, OperationChart> = {};
  if (catalog)
    for (const menu of ['fornecedores', 'locacoes', 'locais'] as const)
      models[menu] = catalogChart(menu, catalog, params);
  if (finance) {
    models.consumo = consumptionChart(finance, params);
    models.energia = energyChart(finance, params);
    models['gastos-por-ponto'] = settlementChart(finance, params);
  }
  if (beverage) models['distribuicao-bebidas'] = supplyChart(beverage, params);
  return models;
}
