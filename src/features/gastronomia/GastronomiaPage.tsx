import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { useEffect, useRef } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronRight, Search } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { getCommissionModule } from '@/modules/commissions/commissionRegistry';
import { useGastroContext } from './context';
import { GastroEmblem } from './GastroEmblem';
import { DashboardHeader } from './DashboardHeader';
import { Dashboard } from './Dashboard';
import CatalogMenu from './catalogMenu';
import { FinanceMenu } from './financeMenu';
import { BeveragePage } from './beveragePage';
import { Reports } from './Reports';
import { gastroLink, readPeriod } from './period';
import './gastronomia.css';

const links: Record<string, { menu: string; extra?: Record<string, string>; hash?: string }> = {
  fichas: { menu: 'consumo', extra: { acao: 'entregar' } },
  refeicoes: { menu: 'consumo', extra: { tipo: 'refeicao' } },
  estoque: { menu: 'distribuicao-bebidas' },
  devolucoes: { menu: 'consumo', extra: { acao: 'devolver' } },
  relatorios: { menu: 'dashboard', hash: '#relatorios' },
};
const catalogMenus = ['fornecedores', 'locacoes', 'locais'] as const;
export default function GastronomiaPage() {
  const ctx = useGastroContext();
  const { user } = useAuth();
  const loc = useLocation();
  const [params, setParams] = useSearchParams();
  const dateRef = useRef<HTMLInputElement>(null);
  const module = getCommissionModule('gastronomia')!;
  const slug = loc.pathname.slice(module.basePath.length).split('/').filter(Boolean).join('/');
  const menu = module.menus.find((m) => m.path === slug);
  useEffect(() => {
    if (loc.hash === '#relatorios') document.getElementById('relatorios')?.scrollIntoView();
  }, [loc.hash, menu?.path, ctx.data]);
  if (!ctx.data || !user) return null;
  if (!slug) return <Navigate replace to={gastroLink('dashboard', params)} />;
  if (links[slug]) {
    const alias = links[slug];
    return <Navigate replace to={gastroLink(alias.menu, params, alias.extra) + (alias.hash || '')} />;
  }
  if (!menu)
    return (
      <main>
        <h1>Menu não encontrado</h1>
        <Link to={gastroLink('dashboard', params)}>Abrir Painel da Gastronomia</Link>
      </main>
    );
  const context = ctx.data;
  const period = readPeriod(params, context);
  const props = {
    projectId: context.project_id,
    userId: user.id,
    day: period.day,
    from: period.from,
    to: period.to,
  };
  const catalog = catalogMenus.find((k) => k === slug);
  const dashboard = slug === 'dashboard';
  const title = dashboard ? 'Painel da Gastronomia' : menu.label;
  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'dia' && !params.has('periodo')) next.set('periodo', 'dia');
    if (key === 'periodo' && value === 'dia' && !period.day)
      requestAnimationFrame(() => dateRef.current?.focus());
    setParams(next, { replace: true, preventScrollReset: true });
  }
  const showDay = period.mode === 'dia' || !dashboard;
  return (
    <div className="gastro-workspace">
      {dashboard ? (
        <DashboardHeader
          context={context}
          period={period}
          params={params}
          apply={(p) => setParams(p, { replace: true, preventScrollReset: true })}
        />
      ) : (
        <header className="gastro-header">
          <div className="gastro-heading-lockup">
            <GastroEmblem />
            <div><p className="gastro-kicker">Gastronomia · Fenasoja {context.edition}</p>
              <h1>{title}</h1></div>
            <WorkersLauncherSlot />
          </div>
          <div className="gastro-period">
            <label>
              <span>
                <CalendarDays size={15} />
                Período
              </span>
              <select value={period.mode} onChange={(e) => setParam('periodo', e.target.value)}>
                <option value="dia">Um dia</option>
                <option value="intervalo">Intervalo</option>
                <option value="edicao">Edição inteira</option>
              </select>
            </label>
            {period.mode === 'intervalo' && (
              <>
                <label>
                  De
                  <input
                    type="date"
                    value={period.from}
                    min="2028-01-01"
                    max="2028-12-31"
                    onChange={(e) => setParam('de', e.target.value)}
                  />
                </label>
                <label>
                  Até
                  <input
                    type="date"
                    value={period.to}
                    min={period.from}
                    max="2028-12-31"
                    onChange={(e) => setParam('ate', e.target.value)}
                  />
                </label>
              </>
            )}
            {showDay && (
              <label>
                {period.mode === 'dia' ? 'Dia da feira' : 'Dia de lançamento'}
                <input
                  ref={dateRef}
                  type="date"
                  min="2028-01-01"
                  max="2028-12-31"
                  value={period.day}
                  onChange={(e) => setParam('dia', e.target.value)}
                />
              </label>
            )}
            {catalog && (
              <label className="gastro-search">
                <span>
                  <Search size={15} />
                  Buscar
                </span>
                <input
                  type="search"
                  value={params.get('q') || ''}
                  onChange={(e) => setParam('q', e.target.value)}
                  placeholder={
                    catalog === 'fornecedores' ? 'Nome, CNPJ ou ponto' : 'Ponto, estrutura ou fornecedor'
                  }
                />
              </label>
            )}
          </div>
        </header>
      )}
      {!period.valid ? (
        <p className="gastro-notice" role="status">
          Selecione um dia ou intervalo válido para consultar.
        </p>
      ) : (
        <>
          {dashboard ? (
            <Dashboard {...props} context={context} params={params} />
          ) : catalog ? (
            <CatalogMenu {...props} menu={catalog} />
          ) : slug === 'distribuicao-bebidas' ? (
            <BeveragePage {...props} />
          ) : (
            <FinanceMenu {...props} menu={slug as 'consumo' | 'energia' | 'gastos-por-ponto'} />
          )}
          {params.get('tipo') === 'refeicao' && slug === 'consumo' && (
            <Link className="gastro-button" to={gastroLink('gastos-por-ponto', params, { acao: 'receber' })}>
              Receber prestação de um ponto
              <ChevronRight size={16} />
            </Link>
          )}
          <Reports {...props} menu={slug} title={dashboard ? 'Relatório gerencial' : title} params={params} />
        </>
      )}
    </div>
  );
}
