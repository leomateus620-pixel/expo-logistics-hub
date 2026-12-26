import { usePortalReady } from '@/features/fenasoja-ai/host';
import {Link, useSearchParams} from '@/lib/app-router';
import {
  Fragment,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Building2, ExternalLink, Globe2, LogOut, MapPinned, Pause, Play, X } from 'lucide-react';
import { MapPreferencesDialog } from '@/features/commercial-map/preferences/MapPreferencesDialog';
import CommissionCard from '@/components/commissions/CommissionCard';
import { FenasojaSoyField } from '@/components/brand/FenasojaSoyField';
import { FenasojaPortalHistory } from '@/components/portal/FenasojaPortalHistory';
import { readGallerySession } from '@/components/portal/history/galleryTimeline';
import { FenasojaPortalHero } from '@/components/portal/FenasojaPortalHero';
import { PortalPrimaryEntry } from '@/components/portal/PortalPrimaryEntry';
import type { PortalAccessPresentation } from '@/components/portal/portalTypes';
import { presidentPath, usePresidentScopes } from '@/features/commercial-map/presidency/access';
import { useAuth } from '@/hooks/useAuth';
import { useCapabilities } from '@/hooks/useCapabilities';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';
import { resolveModuleAccess } from '@/hooks/useModuleAccess';
import { useGastroContext } from '@/features/gastronomia/context';
import { useFinancialModuleAccess } from '@/hooks/useFinancialModuleAccess';
import { dismissAlvoradaIntro } from '@/features/alvorada/introSession';
import { readEcosystemLocation, writeEcosystemLocation, type EcosystemLocation } from '@/features/alvorada/ecosystemNavigation';
import {
  ECOSYSTEM_CLOSE_LABEL,
  ECOSYSTEM_DIALOG_LABEL,
  ECOSYSTEM_OPEN_LABEL,
  ECOSYSTEM_PREPARING_LABEL,
} from '@/features/alvorada/ecosystemLabels';
import {
  consumeFenasojaCountdownLaunch,
  findFenasojaCountdownReturnFocus,
} from '@/lib/fenasoja-countdown-navigation';
import {
  SELECTED_COMMISSION_STORAGE_KEY,
  type CommissionModule,
} from '@/modules/commissions/commissionRegistry';
import {
  agendaFenasojaDestination,
  agendaVenueDestination,
  canShowPublicMapShortcut,
  commercialMapDestination,
  financePortalModule,
  getCommissionDestination,
  getPortalCommissionGroups,
  portalPrimaryEntries,
  publicMapShortcut,
  type PortalDestination,
  type PortalEntryId,
} from '@/modules/portal/portalRegistry';
import { useCommissionPeople } from '@/hooks/useCommissionPeople';
import { useOrgCommissions } from '@/hooks/useOrgCommissions';
import { resolveCommissionRouteModule } from '@/modules/commissions/officialCommissionCatalog';
import { COMMISSION_MAP_PORTALS, getCommissionMapPortal } from '@/modules/commissions/commissionMapPortalRegistry';
import { AuthStatus } from '@/features/portal-auth/AuthStatus';
import { PresidentPortalEmblem } from '@/features/portal-auth/PresidentPortalEmblem';
import { PresidencyWelcome } from '@/features/portal-auth/PresidencyWelcome';
import { presidencyDestinations, type PresidencyDestination } from '@/features/portal-auth/presidency';
import { sessionIdentity } from '@/features/portal-auth/session';
import { useCommercialMapPrewarm } from '@/features/commercial-map/hooks/useCommercialMapPrewarm';
import type { OfficialUnitEntry } from '@/modules/commissions/officialCommissionCatalog';
import { ChevronDown } from 'lucide-react';
import '@/styles/commission-portal.css';
import '@/styles/portal-access-navigation.css';
import '@/styles/portal-commission-groups.css';

const loadEcosystemExperience = () => import('@/features/alvorada/FenasojaEcosystemExperience');
const FenasojaEcosystemExperience = lazy(loadEcosystemExperience);

function saveSelectedModule(slug: string) {
  try {
    localStorage.setItem(SELECTED_COMMISSION_STORAGE_KEY, slug);
  } catch {
    return;
  }
}

function loadingAccess(): PortalAccessPresentation {
  return {
    state: 'loading',
    label: 'Verificando perfil',
    detail: 'Aguarde enquanto confirmamos suas permissões.',
  };
}

function deniedAccess(detail: string): PortalAccessPresentation {
  return {
    state: 'denied',
    label: 'Sem permissão',
    detail,
  };
}

function allowedAccess(target: string): PortalAccessPresentation {
  return {
    state: 'allowed',
    label: 'Disponível para o seu perfil',
    target,
  };
}

export default function CommissionPortalPage() {
  const { user, session, signOut, loading: authLoading } = useAuth();
  const {
    capSet,
    hasCapability,
    hasFullAccess,
    isLoading: capabilitiesLoading, loadError: capabilitiesError, retry: retryCapabilities,
  } = useCapabilities();
  const { hasOrg, orgId, myRole, isLoading: orgLoading, verificationError: orgError, retryVerification } = useCurrentOrg();
  const financialAccess = useFinancialModuleAccess(orgId);
  const [expandedEntry, setExpandedEntry] = useState<PortalEntryId | null>(null);
  const gastronomyAccess = useGastroContext();
  const directory = useOrgCommissions();
  const president = usePresidentScopes();
  const presidentChecking = president.isPending;
  const presidentScopes = president.data ?? [];
  const dashboards: PresidencyDestination[] = presidentScopes.flatMap(scope => {
    const module = resolveCommissionRouteModule(scope.slug);
    if (!module) return [];
    const name = { gastronomia: 'Dashboard da Gastronomia', exporural: 'Dashboard da Exporural',
      'espaco-automovel': 'Dashboard do Espaço do Automóvel',
      'industria-comercio-servicos': 'Dashboard de Indústria, Comércio e Serviços' }[scope.slug];
    return [{ unitId: scope.commission_id, kind: 'dashboard', name, module, path: presidentPath(scope.slug, 'dashboard') }];
  });
  const [ecosystemParams, setEcosystemParams] = useSearchParams();
  const ecosystemLocation = readEcosystemLocation(ecosystemParams);
  const ecosystemOpen = ecosystemLocation !== null;
  const [historyReleased, setHistoryReleased] = useState(false);
  const [orbitReleased, setOrbitReleased] = useState(false);
  const releaseOrbit = useCallback(() => setOrbitReleased(true), []);
  const [historyUserPaused, setHistoryUserPaused] = useState(() => readGallerySession()?.userPaused ?? false);
  const [historyMotionAvailable, setHistoryMotionAvailable] = useState(false);
  const releaseHistory = useCallback(() => setHistoryReleased(true), []);
  const portalRef = useRef<HTMLDivElement>(null);
  const ecosystemLauncherRef = useRef<HTMLButtonElement>(null);
  const ecosystemSuspenseCloseRef = useRef<HTMLButtonElement>(null);
  const entryButtonRefs = useRef<Partial<Record<PortalEntryId, HTMLButtonElement | null>>>({});
  const pendingEntryPosition = useRef<{ entryId: PortalEntryId; top: number } | null>(null);
  const commissionGroups = useMemo(() => getPortalCommissionGroups(), []);
  const { byUnit, memberUnitSlugs, isLoading: directoryLoading } = useCommissionPeople();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const accessLoading = authLoading || capabilitiesLoading || orgLoading;
  const modulesLoading = hasOrg && (directoryLoading || financialAccess.isLoading || gastronomyAccess.isPending || presidentChecking);
  // The gallery and greeting wait for the full exit, including when skipped.
  usePortalReady(!accessLoading && !ecosystemOpen && (Boolean(orgError || capabilitiesError) || (historyReleased && !modulesLoading)));
  const moduleAccessContext = { capSet, hasFullAccess, myRole, memberUnitSlugs, financialAccess: financialAccess.canAccess };

  const fallbackPeople = (entry: OfficialUnitEntry) => {
    const role = entry.responsibleRole ?? 'Responsável';
    const names = entry.responsibles && entry.responsibles.length > 0
      ? entry.responsibles
      : [entry.responsible];
    const leads = names.map((name, index) => ({
      id: `${entry.id}-fallback-${index}`,
      name,
      role,
    }));
    return { responsible: leads[0], leads, members: [] };
  };

  const resolveCapabilityAccess = (destination: PortalDestination): PortalAccessPresentation => {
    if (authLoading) return loadingAccess();
    if (accessLoading) return loadingAccess();
    if (!hasOrg) return deniedAccess('Vínculo com a organização necessário.');
    if (hasCapability(destination.capability)) return allowedAccess(destination.route);
    return deniedAccess('Seu perfil ou organização não possui a permissão necessária para este destino.');
  };

  const resolveCommissionAccess = (module: CommissionModule): PortalAccessPresentation => {
    if (authLoading) return loadingAccess();
    if (accessLoading) return loadingAccess();
    if (!hasOrg) return deniedAccess('Vínculo com a organização necessário.');
    if (module.slug === 'gastronomia') {
      if (gastronomyAccess.isError && gastronomyAccess.data === undefined) return deniedAccess('Erro ao consultar o acesso à Gastronomia. Reabra o portal para consultar novamente.');
      if (gastronomyAccess.isPending) return loadingAccess();
      return gastronomyAccess.data ? allowedAccess(getCommissionDestination(module)) : deniedAccess('A Gastronomia está restrita à equipe autorizada desta edição.');
    }
    if (module.sensitive && financialAccess.isLoading) return loadingAccess();

    const { canAccess } = resolveModuleAccess(module, false, moduleAccessContext);
    const map = getCommissionMapPortal(module.slug);
    if (canAccess && map && hasCapability('map.view')) return allowedAccess(commercialMapDestination.route);
    if (canAccess && map && presidentScopes.some(scope => scope.slug === map.slug)) return allowedAccess(map.mapPath);
    if (canAccess && (!map || hasCapability(map.capability))) return allowedAccess(getCommissionDestination(module));

    return deniedAccess(
      module.sensitive
        ? 'Os dados financeiros permanecem protegidos para perfis expressamente autorizados.'
        : 'Esta frente está registrada, mas o seu perfil não possui acesso ao módulo.',
    );
  };

  const resolveAdminAccess = (): PortalAccessPresentation => {
    if (authLoading) return loadingAccess();
    if (accessLoading) return loadingAccess();
    if (!hasOrg) return deniedAccess('Vínculo com a organização necessário.');
    const { canAccess } = resolveModuleAccess(undefined, true, moduleAccessContext);
    return canAccess
      ? allowedAccess('/admin')
      : deniedAccess('Área administrativa disponível somente para perfis autorizados.');
  };

  const agendaFenasojaAccess = resolveCapabilityAccess(agendaFenasojaDestination);
  const agendaVenueAccess = resolveCapabilityAccess(agendaVenueDestination);
  const fullMapAccess = resolveCapabilityAccess(commercialMapDestination);
  const mapAccess = dashboards.length ? allowedAccess(commercialMapDestination.route) : fullMapAccess;
  const mapPrewarm = useCommercialMapPrewarm({ userId: user?.id, orgId,
    authorized: !accessLoading && !presidentChecking && president.isSuccess && !presidentScopes.length
      && Boolean(user && orgId && hasOrg) && fullMapAccess.state === 'allowed',
    paused: ecosystemOpen,
    // Use the static harvest hold for background work. Skip, fallback and
    // reduced motion can finish without ever mounting or releasing WebGL.
    deferIdle: !orbitReleased && !historyReleased,
  });
  const showPublicMapShortcut = !accessLoading && hasOrg && canShowPublicMapShortcut(capSet);
  const financeAccess = resolveCommissionAccess(financePortalModule);
  const adminAccess = resolveAdminAccess();
  const filteredGroups = commissionGroups.map((group) => ({
    ...group,
    items: group.items.filter(({ module }) => resolveCommissionAccess(module).state === 'allowed'),
  })).filter((group) => group.items.length);
  const shownModuleSlugs = new Set(filteredGroups.flatMap((group) => group.items.map(({ module }) => module.slug)));
  const sectorMaps = hasOrg && mapAccess.state !== 'allowed' ? COMMISSION_MAP_PORTALS.filter((portal) => {
    const module = resolveCommissionRouteModule(portal.slug);
    return !!module && !shownModuleSlugs.has(portal.slug) && hasCapability(portal.capability)
      && resolveModuleAccess(module, false, moduleAccessContext).canAccess;
  }) : [];
  const chairs = user && orgId ? presidencyDestinations(directory.units, user.id, myRole, (module) => {
    const access = resolveCommissionAccess(module);
    return access.state === 'allowed' ? access.target : undefined;
  }) : [];

  useEffect(() => {
    if (accessLoading) return;
    const launchContext = consumeFenasojaCountdownLaunch();
    if (!launchContext) return;

    let focusFrame = 0;
    const scrollFrame = window.requestAnimationFrame(() => {
      focusFrame = window.requestAnimationFrame(() => {
        window.scrollTo({
          left: launchContext.scrollX,
          top: launchContext.scrollY,
          behavior: 'auto',
        });
        findFenasojaCountdownReturnFocus(launchContext.focusId)?.focus({
          preventScroll: true,
        });
      });
    });

    return () => {
      window.cancelAnimationFrame(scrollFrame);
      if (focusFrame) window.cancelAnimationFrame(focusFrame);
    };
  }, [accessLoading]);

  useEffect(() => {
    if (!expandedEntry) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        entryButtonRefs.current[expandedEntry]?.focus();
        setExpandedEntry(null);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [expandedEntry]);

  useLayoutEffect(() => {
    const pending = pendingEntryPosition.current;
    pendingEntryPosition.current = null;
    if (!pending) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const stabilizationDuration = reducedMotion ? 0 : 280;
    const startedAt = performance.now();
    let animationFrame = 0;

    const stabilizeControl = (timestamp = startedAt) => {
      const control = entryButtonRefs.current[pending.entryId];
      if (!control) return;

      const offset = control.getBoundingClientRect().top - pending.top;
      if (Math.abs(offset) > 1) {
        window.scrollBy({ top: offset, left: 0, behavior: 'auto' });
      }

      if (timestamp - startedAt < stabilizationDuration) {
        animationFrame = window.requestAnimationFrame(stabilizeControl);
      }
    };

    stabilizeControl();
    return () => window.cancelAnimationFrame(animationFrame);
  }, [expandedEntry]);

  const toggleEntry = (entryId: PortalEntryId) => {
    const control = entryButtonRefs.current[entryId];
    if (control) {
      pendingEntryPosition.current = {
        entryId,
        top: control.getBoundingClientRect().top,
      };
    }
    setExpandedEntry((current) => (current === entryId ? null : entryId));
  };

  const preloadEcosystem = useCallback(() => {
    void loadEcosystemExperience();
  }, []);

  const openEcosystem = useCallback(() => {
    // The ecosystem takes priority over the embedded intro still playing in
    // the countdown card: the card reveals the countdown and stops rendering.
    dismissAlvoradaIntro();
    preloadEcosystem();
    setEcosystemParams(current => writeEcosystemLocation(current, { view: 'organization' }));
  }, [preloadEcosystem, setEcosystemParams]);

  const navigateEcosystem = useCallback((target: EcosystemLocation) => {
    setEcosystemParams(current => writeEcosystemLocation(current, target));
  }, [setEcosystemParams]);

  const closeEcosystem = useCallback(() => {
    setEcosystemParams(current => writeEcosystemLocation(current, null));
  }, [setEcosystemParams]);
  const closeEcosystemRef = useRef(closeEcosystem);
  closeEcosystemRef.current = closeEcosystem;

  useLayoutEffect(() => {
    if (!ecosystemOpen) return undefined;
    dismissAlvoradaIntro();

    const portal = portalRef.current;
    const ecosystemLauncher = ecosystemLauncherRef.current;
    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    const documentScrollbarGutter = document.documentElement.style.scrollbarGutter;
    const previousAriaHidden = portal?.getAttribute('aria-hidden');
    const hadInert = portal?.hasAttribute('inert') ?? false;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.scrollbarGutter = 'auto';
    portal?.setAttribute('aria-hidden', 'true');
    portal?.setAttribute('inert', '');

    const focusFrame = window.requestAnimationFrame(() => {
      ecosystemSuspenseCloseRef.current?.focus({ preventScroll: true });
    });

    const containSuspenseKeyboard = (event: KeyboardEvent) => {
      if (document.querySelector('.alvorada-overlay')) return;
      if (event.key === 'Tab') {
        event.preventDefault();
        ecosystemSuspenseCloseRef.current?.focus({ preventScroll: true });
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeEcosystemRef.current();
      }
    };

    window.addEventListener('keydown', containSuspenseKeyboard, true);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', containSuspenseKeyboard, true);
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
      document.documentElement.style.scrollbarGutter = documentScrollbarGutter;
      if (previousAriaHidden === null) portal?.removeAttribute('aria-hidden');
      else if (previousAriaHidden !== undefined) portal?.setAttribute('aria-hidden', previousAriaHidden);
      if (!hadInert) portal?.removeAttribute('inert');
      window.requestAnimationFrame(() => ecosystemLauncher?.focus({ preventScroll: true }));
    };
  }, [ecosystemOpen]);

  const getEntryAccess = (entryId: PortalEntryId): PortalAccessPresentation => {
    if (entryId === 'comissoes') {
      return {
        state: 'group',
        label: 'Grupo de comissões operacionais',
      };
    }
    if (entryId === 'agenda-fenasoja') return agendaFenasojaAccess;
    if (entryId === 'agenda-restaurante-arena') return agendaVenueAccess;
    if (entryId === 'administrador') return adminAccess;
    return entryId === 'mapa-comercial' ? mapAccess : financeAccess;
  };

  const getEntrySelection = (entryId: PortalEntryId) => {
    if (entryId === 'agenda-fenasoja') {
      return () => saveSelectedModule(agendaFenasojaDestination.storageSlug);
    }
    if (entryId === 'agenda-restaurante-arena') {
      return () => saveSelectedModule(agendaVenueDestination.storageSlug);
    }
    if (entryId === 'mapa-comercial') return () => {
      mapPrewarm.onNavigate(); saveSelectedModule(commercialMapDestination.storageSlug);
    };
    if (entryId === 'financeiro') return () => saveSelectedModule(financePortalModule.slug);
    if (entryId === 'administrador') return () => saveSelectedModule('admin');
    return undefined;
  };


  if (orgError || capabilitiesError) {
    return <main className="grid min-h-[100dvh] place-items-center bg-background p-6 text-center">
      <section role="alert" className="grid gap-4 rounded-2xl border bg-card p-6">
        <h1 className="text-xl font-semibold">Não foi possível verificar seus acessos</h1>
        <button type="button" className="min-h-11 rounded-lg border px-4 focus-visible:outline" onClick={() => {
          if (orgError) void retryVerification();
          if (capabilitiesError) retryCapabilities();
        }}>Tentar novamente</button>
        <button type="button" className="min-h-11 rounded-lg border px-4 focus-visible:outline" onClick={() => void signOut()}>Sair</button>
      </section>
    </main>;
  }
  if (accessLoading) return <AuthStatus scene="portal" settled message="Verificando seus acessos…" />;

  const visibleEntries = portalPrimaryEntries.filter((entry) => entry.id === 'comissoes'
    ? filteredGroups.length > 0 : getEntryAccess(entry.id).state === 'allowed');

  const mapIndex = visibleEntries.findIndex(entry => entry.id === 'mapa-comercial');
  return (
    <div ref={portalRef} className="fenasoja-portal">
      <FenasojaSoyField className="fenasoja-portal__atmosphere" />

      <main className="fenasoja-portal__shell">
        <header className="fenasoja-portal__header portal-reveal">
          <h1 className="sr-only">FENASOJA 2028</h1>
          <button
            ref={ecosystemLauncherRef}
            type="button"
            className="fenasoja-portal__alvorada-launcher"
            data-testid="portal-ecosystem-launcher"
            aria-label={ECOSYSTEM_OPEN_LABEL}
            aria-haspopup="dialog"
            aria-expanded={ecosystemOpen}
            onClick={openEcosystem}
            onFocus={preloadEcosystem}
            onPointerEnter={preloadEcosystem}
            onTouchStart={preloadEcosystem}
          >
            <FenasojaPortalHistory released={historyReleased} paused={ecosystemOpen}
              userPaused={historyUserPaused} onMotionAvailable={setHistoryMotionAvailable} />
          </button>
          <button type="button" className="fenasoja-portal__sign-out"
            aria-label="Sair da conta" title="Sair da conta" onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />
          </button>
          {historyMotionAvailable && <button type="button" className="fenasoja-portal__history-toggle"
            aria-label={historyUserPaused ? 'Retomar faixa histórica' : 'Pausar faixa histórica'}
            aria-pressed={historyUserPaused} onClick={() => setHistoryUserPaused((value) => !value)}>
            {historyUserPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>}
        </header>

        <FenasojaPortalHero onIntroReleased={releaseHistory} onOrbitReleased={releaseOrbit} introSuppressed={ecosystemOpen}
          canOpenCountdown={agendaFenasojaAccess.state === 'allowed'} />
        {!modulesLoading && !directory.error && !visibleEntries.length && !sectorMaps.length && !presidentScopes.length && !showPublicMapShortcut && <p className="rounded-lg bg-black/50 p-4 text-white">
          {hasOrg ? 'Sua conta ainda não tem módulos disponíveis neste portal.' : 'Nenhum acesso foi liberado para sua conta na organização.'}
        </p>}
        {sectorMaps.length > 0 && <nav className="mb-4 flex flex-wrap gap-2" aria-label="Mapas comerciais por setor">
          {!visibleEntries.some(entry => entry.id === 'mapa-comercial') && <MapPreferencesDialog />}
          {sectorMaps.map((portal) => <Link key={portal.id} to={portal.mapPath}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/30 bg-black/40 px-4 text-sm text-white focus-visible:outline focus-visible:outline-2">
            <MapPinned className="size-4" aria-hidden="true" /> Mapa · {portal.name}
          </Link>)}
        </nav>}
        {showPublicMapShortcut && <nav className="mb-4 flex flex-wrap gap-2" aria-label="Mapa público da Fenasoja">
          <a href={publicMapShortcut.url} target="_blank" rel="noopener noreferrer" data-testid="portal-public-map-shortcut"
            title={publicMapShortcut.description}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#F2C94C]/60 bg-black/40 px-4 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2">
            <Globe2 className="size-4 text-[#F2C94C]" aria-hidden="true" /> {publicMapShortcut.title}
            <ExternalLink className="size-3.5 opacity-70" aria-hidden="true" />
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </nav>}
        {modulesLoading && !visibleEntries.length && <p role="status" className="mb-4 rounded-lg bg-black/50 p-4 text-white">Carregando os módulos disponíveis…</p>}
        {hasOrg && (financialAccess.isError || gastronomyAccess.isError || president.isError || Boolean(directory.error)) && <p role="status" className="mb-4 rounded-lg bg-black/50 p-4 text-white">
          Não foi possível verificar todos os módulos.{' '}
          <button type="button" className="min-h-11 underline focus-visible:outline" onClick={() => {
            if (directory.error) void directory.refetch();
            if (president.isError) void president.refetch();
            if (financialAccess.isError) financialAccess.retry();
            if (gastronomyAccess.isError) void gastronomyAccess.refetch();
          }}>Tentar novamente</button>
        </p>}

        <nav className="fenasoja-portal__hub portal-reveal" data-has-presidency={dashboards.length > 0 || undefined} aria-label="Áreas do sistema Fenasoja 2028">
          {visibleEntries.map((entry, index) => <Fragment key={entry.id}>
            {entry.id === 'mapa-comercial' && dashboards.map((item, offset) => <PortalPrimaryEntry
              key={item.unitId} index={index + offset} entry={{ id: 'dashboard-presidencia', kind: 'direct', title: item.name,
                description: 'Disponibilidade, vendas em andamento e localização dos espaços.',
                commissionId: item.unitId, emblem: <PresidentPortalEmblem module={item.module} dashboard /> }}
              access={allowedAccess(item.path)} />)}
            <PortalPrimaryEntry
              key={entry.id}
              entry={entry}
              settings={entry.id === 'mapa-comercial' ? <MapPreferencesDialog /> : undefined}
              index={index + (index >= mapIndex ? dashboards.length : 0)}
              controlRef={entry.kind === 'expandable'
                ? (node) => {
                    entryButtonRefs.current[entry.id] = node;
                  }
                : undefined}
              expanded={expandedEntry === entry.id}
              access={getEntryAccess(entry.id)}
              onToggle={entry.kind === 'expandable' ? () => toggleEntry(entry.id) : undefined}
              onSelect={getEntrySelection(entry.id)}
              onIntent={entry.id === 'mapa-comercial' ? mapPrewarm.onIntent : undefined}
            >
              {entry.id === 'comissoes' && (
                <div className="portal-commissions-panel">
                  {filteredGroups.map((group) => {
                    const open = !collapsedGroups[group.type];
                    return (
                      <section
                        key={group.type}
                        className="portal-commission-group"
                        data-open={open}
                        aria-label={group.label}
                      >
                        <button
                          type="button"
                          className="portal-commission-group__header"
                          aria-expanded={open}
                          onClick={() => setCollapsedGroups((current) => ({
                            ...current,
                            [group.type]: open,
                          }))}
                        >
                          <Building2 className="size-4 shrink-0" aria-hidden="true" /><span className="portal-commission-group__title">{group.label}</span>
                          <span className="portal-commission-group__count">{group.items.length}</span>
                          <ChevronDown className="portal-commission-group__chevron" aria-hidden="true" />
                        </button>
                        {open && (
                          <div className="portal-commissions-grid" aria-label={`${group.label} disponíveis no portal`}>
                            {group.items.map(({ entry: unit, module }) => {
                              const people = byUnit.get(unit.id) ?? fallbackPeople(unit);
                              const card = (
                                <CommissionCard
                                  key={unit.id}
                                  module={module}
                                  access={resolveCommissionAccess(module)}
                                  onSelect={saveSelectedModule}
                                  responsible={people.responsible ?? fallbackPeople(unit).responsible}
                                  leads={people.leads}
                                  members={people.members}
                                />
                              );
                              if (mapAccess.state === 'allowed' || !getCommissionMapPortal(module.slug)) return card;
                              return <div key={unit.id} className="portal-sector-map-entry">
                                <MapPreferencesDialog />
                                {card}
                              </div>;
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </PortalPrimaryEntry>
          </Fragment>)}
        </nav>
      </main>

      {orgId && <PresidencyWelcome orgId={orgId} sessionId={sessionIdentity(session)}
        ready={historyReleased && !ecosystemOpen && !modulesLoading && !accessLoading && !directory.error}
        retryDashboard={president.isError ? () => void president.refetch() : undefined}
        destinations={[...chairs, ...dashboards]} returnFocus={ecosystemLauncherRef} />}

      {ecosystemOpen && (
        <Suspense
          fallback={createPortal((
            <section
              className="fenasoja-portal__alvorada-suspense"
              role="dialog"
              aria-modal="true"
              aria-label={ECOSYSTEM_DIALOG_LABEL}
            >
              <span aria-hidden="true" />
              <p>{ECOSYSTEM_PREPARING_LABEL}</p>
              <button
                ref={ecosystemSuspenseCloseRef}
                type="button"
                className="fenasoja-portal__alvorada-suspense-close"
                aria-label={ECOSYSTEM_CLOSE_LABEL}
                onClick={closeEcosystem}
              >
                <X aria-hidden="true" />
              </button>
            </section>
          ), document.body)}
        >
          <FenasojaEcosystemExperience onComplete={closeEcosystem} navigation={ecosystemLocation!} onNavigate={navigateEcosystem} />
        </Suspense>
      )}
    </div>
  );
}
