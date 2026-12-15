import { getCommissionModule } from '@/modules/commissions/commissionRegistry';
import { useModuleAccess } from '@/hooks/useModuleAccess';
import { PersonalAgendaTools } from '@/components/commissions/PersonalAgendaTools';
import { NavLink as RouterNavLink } from '@/lib/app-router';
import {
  LayoutDashboard, Car, Zap, MapPin, CalendarDays, CheckSquare, Users, Hotel, Bike,
  PanelLeftClose, PanelLeftOpen, LogOut, Settings, ClipboardList, X, Gauge, FileText, Receipt, ShieldCheck, CalendarCheck2,
} from 'lucide-react';
import { useFenasojaEvents } from '@/hooks/useFenasojaEvents';
import { FenasojaBrand } from '@/components/brand/FenasojaBrand';
import { useAuth } from '@/hooks/useAuth';
import { useTransports } from '@/hooks/useTransports';
import { useEvents } from '@/hooks/useEvents';
import { useTasks } from '@/hooks/useTasks';
import { useOrgMembers } from '@/hooks/useOrgMembers';
import { useCapabilities } from '@/hooks/useCapabilities';
import { cn } from '@/lib/utils';
import { isToday, parseISO } from 'date-fns';
import { useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useLogisticsCycle } from '@/contexts/LogisticsCycleProvider';

/* ── Menu groups with required capability ── */
const institutional = [
  { to: '/comissoes/logistica/agenda', icon: CalendarDays, label: 'Agenda institucional', cap: 'logistica_access' },
  { to: '/comissoes/logistica-hotelaria-e-turismo/equipe', icon: Users, label: 'Equipe de voluntários', cap: 'logistica_access' },
];

const operacao = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', cap: 'full_access' },
  { to: '/transports', icon: MapPin, label: 'Transportes', cap: 'full_access' },
  { to: '/expenses', icon: Receipt, label: 'Despesas', cap: 'full_access' },
  { to: '/agenda', icon: CalendarDays, label: 'Agenda', cap: 'full_access' },
  { to: '/fenasoja-events', icon: CalendarCheck2, label: 'Eventos Fenasoja', cap: 'full_access' },
  { to: '/ver-escala', icon: ClipboardList, label: 'Escala', cap: 'full_access' },
  { to: '/checklist', icon: CheckSquare, label: 'Checklist', cap: 'full_access' },
  { to: '/km-emissoes', icon: Gauge, label: 'KM & Emissões', cap: 'full_access' },
  { to: '/mobility-auth', icon: ShieldCheck, label: 'Mobilidade', cap: 'mobility_access' },
];

const recursos = [
  { to: '/vehicles', icon: Car, label: 'Veículos Botolli', cap: 'full_access' },
  { to: '/electric-carts', icon: Zap, label: 'Carrinhos Elétricos', cap: 'full_access' },
  { to: '/scooters', icon: Bike, label: 'Patinetes', cap: 'full_access' },
  { to: '/guests', icon: Hotel, label: 'Hóspedes', cap: 'full_access' },
  { to: '/team', icon: Users, label: 'Equipe', cap: 'full_access' },
];

const sistema = [
  { to: '/equipe-ia', icon: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...props} src="/alvorada/fenasoja-symbol-official.png" alt="" width={20} height={20} />, label: 'Equipe IA', cap: 'full_access' },
  { to: '/settings', icon: Settings, label: 'Configurações', cap: 'full_access' },
  { to: '/system-report', icon: FileText, label: 'Relatório do Sistema', cap: 'full_access' },
];

const allGroups = [
  { title: 'Comissão', links: institutional },
  { title: 'Operação', links: operacao },
  { title: 'Recursos', links: recursos },
  { title: 'Sistema', links: sistema },
];

type StatusRecord = { status?: string | null };
type DateRecord = { inicio_em?: string | null };

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  isMobile: boolean;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

/* ── Badge pill component ── */
function SidebarBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-md bg-action px-1 text-[10px] font-black leading-none text-action-foreground shadow-[0_5px_12px_-7px_oklch(var(--action)/0.8),inset_0_1px_0_rgb(255_255_255/0.34)]">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function Sidebar({ collapsed, onToggle, isMobile, mobileOpen, onMobileClose }: SidebarProps) {
  const { signOut } = useAuth();
  const { canAccess: canOpenLogistics } = useModuleAccess(getCommissionModule('logistica'));
  const { hasFullAccess, capSet, isLoading: capsLoading } = useCapabilities();
  const { transports } = useTransports();
  const { events } = useEvents();
  const { events: fenasojaEvents } = useFenasojaEvents();
  const { tasks } = useTasks();
  const { members } = useOrgMembers();
  const { cycleYear } = useLogisticsCycle();

  // Filter groups based on capabilities. Use primitive deps so memo is stable.
  const groups = useMemo(() => {
    if (capsLoading) return [];
    return allGroups
      .map(group => ({
        ...group,
        links: group.links.filter(link => link.cap === 'logistica_access'
          ? canOpenLogistics
          : hasFullAccess || capSet.has(link.cap)),
      }))
      .filter(group => group.links.length > 0);
  }, [hasFullAccess, capSet, capsLoading, canOpenLogistics]);

  const badges = useMemo(() => {
    const activeTransports = (transports as StatusRecord[]).filter((t) => t.status === 'em_andamento').length;
    const todayEvents = (events as DateRecord[]).filter((e) => {
      try { return typeof e.inicio_em === 'string' && isToday(parseISO(e.inicio_em)); } catch { return false; }
    }).length;
    const todayFenasoja = (fenasojaEvents as DateRecord[]).filter((e) => {
      try { return typeof e.inicio_em === 'string' && isToday(parseISO(e.inicio_em)); } catch { return false; }
    }).length;
    const pendingTasks = (tasks as StatusRecord[]).filter((t) => t.status === 'pendente').length;
    const availableMembers = (members as StatusRecord[]).filter((m) => m.status === 'disponivel').length;

    return new Map<string, number>([
      ['/transports', activeTransports],
      ['/agenda', todayEvents],
      ['/fenasoja-events', todayFenasoja],
      ['/checklist', pendingTasks],
      ['/team', availableMembers],
    ]);
  }, [transports, events, fenasojaEvents, tasks, members]);

  const contextLine = useMemo(() => {
    const parts: string[] = [];
    const at = badges.get('/transports') || 0;
    const ev = badges.get('/agenda') || 0;
    const tk = badges.get('/checklist') || 0;
    if (at > 0) parts.push(`${at} ativo${at > 1 ? 's' : ''}`);
    if (ev > 0) parts.push(`${ev} evento${ev > 1 ? 's' : ''}`);
    if (tk > 0) parts.push(`${tk} tarefa${tk > 1 ? 's' : ''}`);
    return parts.length > 0 ? parts.join(' · ') : null;
  }, [badges]);

  const sidebarBg = 'oklch(var(--sidebar-background))';

  /* ── Shared nav renderer ── */
  const renderNav = (mobile: boolean) => (
    <nav className="flex-1 px-2 pt-1 overflow-y-auto" role="navigation" aria-label="Menu principal">
      <PersonalAgendaTools collapsed={collapsed} />
      {capsLoading && (
        <div className="space-y-2 p-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full bg-white/5" />
          ))}
        </div>
      )}
      {!capsLoading && groups.map((group) => (
        <div key={group.title} className="mt-3 first:mt-0">
          {!collapsed && (
            <p
              className="select-none px-3 pb-1.5 pt-4 text-[10px] font-bold uppercase tracking-[0.18em]"
              style={{ color: 'oklch(var(--sidebar-foreground) / 0.55)' }}
            >
              {group.title}
            </p>
          )}
          {collapsed && <div className="pt-2" />}
          <div className="space-y-0.5">
            {group.links.map(({ to, icon: Icon, label }) => (
              <RouterNavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={mobile ? onMobileClose : undefined}
                title={collapsed ? label : undefined}
                aria-label={collapsed ? label : undefined}
                className={({ isActive }) =>
                  cn(
                    'sidebar-nav-item premium-nav-link relative flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200 focus-ring',
                    collapsed ? 'justify-center px-2' : 'px-3',
                    mobile ? 'gap-3.5 py-3' : 'py-2.5',
                    isActive ? 'sidebar-nav-item--active font-semibold' : 'sidebar-nav-item--idle'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn('shrink-0', mobile ? 'w-5 h-5' : 'w-4 h-4')}
                      style={{ color: isActive ? 'oklch(var(--brand-gold-400))' : 'inherit' }}
                      aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{label}</span>}
                    {!collapsed && <SidebarBadge count={badges.get(to) || 0} />}
                    {isActive && <span className="sr-only">(página atual)</span>}
                  </>
                )}
              </RouterNavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  /* ── Header renderer ── */
  const renderHeader = (mobile: boolean) => (
    <div className={cn('flex min-h-[64px] items-center border-b border-sidebar-border p-3', collapsed ? 'flex-col gap-2' : 'gap-3')}>
      <FenasojaBrand compact markOnly={collapsed} subtitle={collapsed ? 'Logística' : `Logística · ${cycleYear}`} tone="dark" className={cn('min-w-0', !collapsed && 'flex-1')} />
      {!collapsed && contextLine && <span className="sr-only">{contextLine}</span>}
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={onToggle}
          aria-label={collapsed ? 'Expandir menu' : 'Retrair menu'}
          className="sidebar-icon-btn rounded-lg p-2 transition-colors duration-150 focus-ring"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        {mobile && (
          <button
            onClick={onMobileClose}
            aria-label="Fechar menu"
            className="sidebar-icon-btn rounded-lg p-2 transition-colors duration-150 focus-ring"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  /* ── Footer renderer ── */
  const renderFooter = (mobile: boolean) => (
    <div className="mx-2 border-t border-sidebar-border p-3">
      <button
        onClick={() => { if (mobile) onMobileClose(); signOut(); }}
        aria-label="Sair da conta"
        className={cn(
          'sidebar-signout flex w-full items-center gap-3 rounded-lg text-sm font-medium transition-colors duration-150 focus-ring',
          collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
        )}
      >
        <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
        {!collapsed && <span>Sair</span>}
      </button>
    </div>
  );

  // ── Mobile sidebar ──
  if (isMobile) {
    return (
      <>
        {mobileOpen && (
          <div
            className="fixed inset-0 z-40 bg-[oklch(var(--overlay)/0.66)] backdrop-blur-sm transition-opacity"
            onClick={onMobileClose}
          />
        )}
        <aside
          className={cn(
            'premium-app-sidebar fixed left-0 top-0 bottom-0 z-50 flex flex-col',
            'border-r border-sidebar-border',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
            collapsed ? 'w-[72px]' : 'w-[288px]'
          )}
          style={{
            background: sidebarBg,
            transition: 'transform var(--motion-slow) var(--ease-spring)',
          }}
        >
          {renderHeader(true)}
          {renderNav(true)}
          {renderFooter(true)}
        </aside>
      </>
    );
  }

  // ── Desktop sidebar ──
  const width = collapsed ? 72 : 272;

  return (
    <aside
      className="premium-app-sidebar premium-structural-motion fixed bottom-0 left-0 top-0 z-50 flex flex-col overflow-hidden border-r border-sidebar-border transition-[width] duration-300"
      style={{ width, background: sidebarBg }}
    >
      {renderHeader(false)}
      {renderNav(false)}
      {renderFooter(false)}
    </aside>
  );
}
