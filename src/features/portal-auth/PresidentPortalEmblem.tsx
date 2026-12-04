import { ChartNoAxesColumnIncreasing } from 'lucide-react';
import { GastroEmblem } from '@/features/gastronomia/GastroEmblem';
import type { CommissionModule } from '@/modules/commissions/commissionRegistry';
import '@/styles/presidency-entry.css';

export function PresidentPortalEmblem({ module, dashboard = false }: { module: CommissionModule; dashboard?: boolean }) {
  const Icon = module.icon;
  return <span className="president-portal-emblem" data-commission={module.slug} aria-hidden="true">
    {module.slug === 'gastronomia' ? <GastroEmblem /> : <Icon />}
    {dashboard && <ChartNoAxesColumnIncreasing className="president-portal-emblem__chart" />}
  </span>;
}
