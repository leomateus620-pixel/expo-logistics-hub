import { PersonalAgendaTools } from '@/components/commissions/PersonalAgendaTools';
import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { lazy, Suspense, useEffect, useRef } from "react";
import { useIsMobile } from '@/hooks/use-mobile';
import { resolveOfficialUnit } from '@/modules/commissions/officialCommissionCatalog';
import { Link, NavLink, useLocation } from '@/lib/app-router';
import { CalendarDays, ChevronLeft, FileBarChart2, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import {
  getModuleRoute,
  statusLabels,
  type CommissionMenuItem,
  type CommissionModule,
} from '@/modules/commissions/commissionRegistry';
import { FenasojaBrand } from '@/components/brand/FenasojaBrand';
import { FinancialEditionSwitch } from '@/features/financial-management/operational/FinancialEditionSwitch';
import { useFinancialEditionSelection } from '@/features/financial-management/operational/useFinancialEditionSelection';

const InfrastructureEditionPicker = lazy(
  () => import("@/features/infraestrutura/EditionPicker"),
);
const gastroMenuGroups = [
  { label: 'Operação do dia', paths: ['consumo', 'distribuicao-bebidas', 'energia'] },
  { label: 'Cadastros', paths: ['locais', 'locacoes', 'fornecedores'] },
  { label: 'Acompanhamento', paths: ['gastos-por-ponto', 'relatorios'] },
];
const groupedGastroPaths = new Set(gastroMenuGroups.flatMap(group => group.paths));

interface CommissionSidebarProps {
  module: CommissionModule;
  /** Optional items replacing `module.menus` (e.g. workspace sections). */
  menuItems?: CommissionMenuItem[];
  mobileOpen: boolean;
  onMobileOpen: () => void;
  onMobileClose: () => void;
}

export default function CommissionSidebar({ module, menuItems, mobileOpen, onMobileOpen, onMobileClose }: CommissionSidebarProps) {
  const { signOut } = useAuth();
  const location = useLocation();
  const isMobile = useIsMobile();
  const isFinancial = module.slug === 'financeiro-gerencial';
  const { edition, changeEdition } = useFinancialEditionSelection({ canonicalize: false, enabled: isFinancial });
  const ModuleIcon = module.icon;
  const baseItems = menuItems ?? module.menus;
  const sourceItems = resolveOfficialUnit(module.slug) && !baseItems.some(item => item.path === 'agenda')
    ? [...baseItems, { label: 'Agenda institucional', path: 'agenda', description: 'Agenda da unidade e da Fenasoja.', icon: CalendarDays }] : baseItems;
  const items = isFinancial && edition === '2028'
    ? sourceItems.filter((item) => item.path !== 'receitas-confirmadas' && item.path !== 'despesas-realizadas').map((item) => (
      item.path === 'receitas-projetadas' ? { ...item, label: 'Receitas' }
        : item.path === 'despesas-previstas' ? { ...item, label: 'Despesas' } : item
    ))
    : sourceItems;
  const isRevenueView = location.pathname === getModuleRoute(module, 'receitas-projetadas')
    || location.pathname === getModuleRoute(module, 'receitas-confirmadas');
  const isExpenseView = location.pathname === getModuleRoute(module, 'despesas-previstas')
    || location.pathname === getModuleRoute(module, 'despesas-realizadas');
  const infrastructure = module.slug === "infraestrutura";
  const operational =
    infrastructure &&
    baseItems.some(
      (item) => item.group && location.pathname.split("/")[3] === item.path,
    );
  const desktopItems = useRef<HTMLElement>(null);
  const drawerItems = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!infrastructure || (isMobile && !mobileOpen)) return;
    // Scroll the navigation viewport only. scrollIntoView can also move the
    // workspace or displace focus in an open drawer.
    const nav = (isMobile ? drawerItems : desktopItems).current;
    if (!nav) return;
    const keepInView = () => {
      const item = nav?.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!item) return;
      const area = nav.getBoundingClientRect();
      const link = item.getBoundingClientRect();
      if (link.top < area.top + 10) nav.scrollTop += link.top - area.top - 12;
      else if (link.bottom > area.bottom - 10)
        nav.scrollTop += link.bottom - area.bottom + 20;
    };
    const frame = requestAnimationFrame(keepInView);
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(keepInView);
    observer?.observe(nav);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [location.pathname, isMobile, mobileOpen, infrastructure]);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const desktopViewport = window.matchMedia('(min-width: 768px)');
    const closeAtDesktop = (event: MediaQueryListEvent | MediaQueryList) => {
      if (event.matches) onMobileClose();
    };
    desktopViewport.addEventListener?.('change', closeAtDesktop);
    closeAtDesktop(desktopViewport);
    return () => desktopViewport.removeEventListener?.('change', closeAtDesktop);
  }, [onMobileClose]);

  useEffect(() => {
    if (!mobileOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const restoreFocusButton = openButtonRef.current;
    document.body.style.overflow = 'hidden';
    const frame = window.requestAnimationFrame(() => {
      mobileDrawerRef.current
        ?.querySelector<HTMLButtonElement>('[data-commission-menu-close]')
        ?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        (infrastructure &&
          document.querySelector('.personal-agenda__panel[data-state="open"]'))
      )
        return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onMobileClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        mobileDrawerRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusButton?.focus({ preventScroll: true });
    };
  }, [mobileOpen, onMobileClose, infrastructure]);

  function renderItem(item: CommissionMenuItem) {
    const Icon = item.icon;
    let target = item.path.startsWith('/') ? item.path : getModuleRoute(module, item.path);
    if (module.slug === "infraestrutura" && item.group) {
      const current = new URLSearchParams(location.search);
      const shared = new URLSearchParams();
      for (const key of ["edicao", "setor", "de", "ate"]) {
        const value = current.get(key);
        if (value) shared.set(key, value);
      }
      if (shared.size) target += "?" + shared.toString();
    }
    if (module.slug === 'gastronomia' && !['mapa-comercial','equipe','agenda'].includes(item.path)) {
      const current = new URLSearchParams(location.search);
      const period = new URLSearchParams();
      for (const key of ['dia','de','ate','periodo']) {
        const value = current.get(key);
        if (value) period.set(key,value);
      }
      if (period.size) target += '?' + period.toString();
    }
    if (isFinancial) {
      if (edition === '2028' && ((item.path === 'receitas-projetadas' && isRevenueView)
        || (item.path === 'despesas-previstas' && isExpenseView))) {
        // A entrada anterior continua a representar o contexto que o usuário abriu.
        target = location.pathname;
      }
      const [pathname, search = ''] = target.split('?');
      const params = new URLSearchParams(search);
      params.set('edicao', edition);
      target = `${pathname}?${params.toString()}`;
    }
    return (
      <NavLink
        key={item.path}
        to={target}
        onClick={onMobileClose}
        className={({ isActive }) =>
          cn(
            'group flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold transition-colors duration-150 focus-ring',
            isActive
              ? 'bg-sidebar-accent text-sidebar-accent-foreground'
              : 'text-sidebar-foreground/70 hover:bg-white/[0.07] hover:text-sidebar-foreground'
          )
        }
      >
        <Icon className="h-4 w-4 shrink-0 group-aria-[current=page]:text-gold" aria-hidden="true" />
        <span className="truncate">{item.label}</span>
      </NavLink>
    );
  }

  const nav = (mobile: boolean) => (
    <aside
      className="commission-sidebar flex h-full w-[288px] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
      data-commission={module.slug}
    >
      <div className="flex min-h-[76px] items-center gap-3 border-b border-sidebar-border p-4">
        <FenasojaBrand compact markOnly tone="dark" markSrc={module.slug === 'gastronomia' ? '/alvorada/fenasoja-symbol-official.png' : undefined} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sidebar-foreground/50">
            {resolveOfficialUnit(module.slug)?.entry.type === 'assessoria' ? 'Assessoria' : 'Comissão'}
          </p>
          <h2 className="truncate text-base font-bold text-sidebar-foreground">{module.shortName}</h2>
        </div>
        <button
          type="button"
          onClick={onMobileClose}
          data-commission-menu-close
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2 text-sidebar-foreground/70 transition-colors hover:bg-white/10 md:hidden"
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {module.slug !== "infraestrutura" && (
        <div className="border-b border-sidebar-border p-4">
          {isFinancial ? (
            <div className="financial-sidebar-edition">
              <p className="financial-sidebar-edition__label">
                Edição financeira
              </p>
              <FinancialEditionSwitch
                value={edition}
                onChange={changeEdition}
              />
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-lg bg-sidebar-accent p-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gold text-gold-foreground">
                <ModuleIcon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sidebar-foreground">
                  {module.name}
                </p>
                <p className="text-xs text-sidebar-foreground/50">
                  {statusLabels[module.status]}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {operational && isMobile === mobile && (
        <div className="if-edition-slot mx-3 mt-3 min-h-11">
          <Suspense fallback={null}>
            <InfrastructureEditionPicker close={onMobileClose} />
          </Suspense>
        </div>
      )}
      <nav
        ref={mobile ? drawerItems : desktopItems}
        className="premium-sidebar-scrollbar flex-1 space-y-1 overflow-y-auto px-3 py-4"
        aria-label={`Menu ${module.name}`}
      >
        {isMobile === mobile && <PersonalAgendaTools />}
        {module.slug === "infraestrutura" ? (
          Array.from(
            new Set(items.map((item) => item.group ?? "Institucional")),
          ).map((group) => (
            <div role="group" aria-label={group} key={group}>
              <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/75">
                {group}
              </p>
              {items
                .filter((item) => (item.group ?? "Institucional") === group)
                .map(renderItem)}
            </div>
          ))
        ) : module.slug === "gastronomia" ? (
          <>
            {items.filter((item) => item.path === "dashboard").map(renderItem)}
            {gastroMenuGroups.map((group) => {
              const children = group.paths.flatMap((path) => {
                const item = items.find((candidate) => candidate.path === path);
                if (item) return [item];
                if (
                  path === "relatorios" &&
                  items.some((candidate) => candidate.path === "dashboard")
                ) {
                  return [
                    {
                      path,
                      label: "Relatórios",
                      description: "Relatório gerencial do período.",
                      icon: FileBarChart2,
                    },
                  ];
                }
                return [];
              });
              return (
                children.length > 0 && (
                  <div role="group" aria-label={group.label} key={group.label}>
                    <p className="gastro-nav-heading">{group.label}</p>
                    {children.map(renderItem)}
                  </div>
                )
              );
            })}
            {items
              .filter(
                (item) =>
                  item.path !== "dashboard" &&
                  !groupedGastroPaths.has(item.path),
              )
              .map(renderItem)}
          </>
        ) : (
          items.map(renderItem)
        )}
      </nav>

      <div className="space-y-2 border-t border-sidebar-border p-4">
        <Link
          to="/portal" aria-label="Voltar ao portal de comissões"
          onClick={onMobileClose}
          className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/60 transition-colors hover:bg-white/[0.06] hover:text-sidebar-foreground focus-ring"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Portal de Comissões
        </Link>
        <button
          type="button"
          onClick={() => {
            onMobileClose();
            signOut();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-sidebar-foreground/45 transition-colors hover:bg-red-500/10 hover:text-red-300 focus-ring"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sair
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {isFinancial && (
        <header className="financial-mobile-header md:hidden">
          <span>Financeiro</span>
          <span className="financial-mobile-header__edition">{edition}<small>{edition === '2026' ? 'Histórico' : 'Operacional'}</small></span>
          {isMobile && <WorkersLauncherSlot surface="mobile" />}
        </header>
      )}
      <button
        ref={openButtonRef}
        type="button"
        onClick={onMobileOpen}
        data-commission-menu-open
        className="fixed left-3 top-3 z-30 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-card p-2.5 text-foreground shadow-[var(--shadow-xs)] focus-ring md:hidden"
        aria-label="Abrir menu"
        aria-expanded={mobileOpen}
        aria-controls="commission-mobile-navigation"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className="fixed inset-y-0 left-0 z-40 hidden md:block">{nav(false)}</div>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[oklch(var(--overlay)/0.70)] md:hidden"
          onMouseDown={onMobileClose}
          aria-hidden="true"
        />
      )}
      {mobileOpen && (
        <div
          ref={mobileDrawerRef}
          id="commission-mobile-navigation"
          role="dialog"
          aria-modal="true"
          aria-label={`Navegação da comissão ${module.name}`}
          className="fixed inset-y-0 left-0 z-50 md:hidden"
        >
          {nav(true)}
        </div>
      )}
    </>
  );
}
