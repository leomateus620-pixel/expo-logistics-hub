import { ParkWeather } from '../../weather/ParkWeather';
import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { History, Flame, Footprints, List, Settings2, ShoppingCart, SlidersHorizontal } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import { useSalesStore } from '../../sales/useSalesSelection';
import { useVisitStore } from '../../visit/useVisitStore';
import { isCommercialMapCompactLayout } from '../../utils/compactLayout';
import { PublicMapLinksDialog } from '../../public/PublicMapLinksDialog';
import { CommercialMapHeaderHost } from './headerHost';
import './commercial-map-shell.css';

/** The workspace owns permissions/actions; the module shell owns their placement. */
export function CommercialMapHeaderTools({
  weatherOwner,
  onStartTimeline,
  managementActions,
  publicLinksAvailable = false,
  dashboardOpen = false,
  dashboardAvailable = false,
  onOpenDashboard,
  salesAvailable = false,
  visitAvailable = false,
  visitEntityId,
}: {
  weatherOwner?: string;
  onStartTimeline?: () => void;
  managementActions?: ReactNode;
  publicLinksAvailable?: boolean;
  dashboardOpen?: boolean;
  dashboardAvailable?: boolean;
  onOpenDashboard?: () => void;
  salesAvailable?: boolean;
  visitAvailable?: boolean;
  visitEntityId?: string;
}) {
  const host = useContext(CommercialMapHeaderHost);
  const [managementOpen, setManagementOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const mode = useCommercialMapStore((state) => state.workspaceMode);
  const panel = useCommercialMapStore((state) => state.activePanel);
  const setMode = useCommercialMapStore((state) => state.setWorkspaceMode);
  const setPanel = useCommercialMapStore((state) => state.setActivePanel);
  const insideInterior = useCommercialMapStore((state) => Boolean(state.interiorEntityId));
  const [compactSearchEntry, setSearchEntryVisible] = useState(false);
  // Compact layouts have no dock search; the results panel itself is exterior-only.
  const searchEntryVisible = compactSearchEntry && !insideInterior;
  const salesActive = useSalesStore((state) => state.salesModeActive);
  const toggleSalesMode = useSalesStore((state) => state.toggleSalesMode);
  const checkoutOpen = useSalesStore((state) => state.checkoutOpen);
  const visitEnabled = useVisitStore((state) => state.enabled);
  const startVisit = useVisitStore((state) => state.start);
  const [cartEntranceSequence, setCartEntranceSequence] = useState(0);
  const previousSalesActive = useRef(salesActive);
  const toolsUnavailable = dashboardOpen || visitEnabled;
  const toolsUnavailableRef = useRef(toolsUnavailable);
  toolsUnavailableRef.current = toolsUnavailable;
  const canStartVisit = !checkoutOpen && (mode === '3d' || mode === 'list');
  const managing = managementOpen || dashboardOpen || mode === 'edit' || mode === 'create'
    || mode === 'list' || panel === 'calibration';

  useEffect(() => {
    if (toolsUnavailable) setManagementOpen(false);
  }, [toolsUnavailable]);

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.inert = toolsUnavailable;
  }, [toolsUnavailable]);

  useLayoutEffect(() => {
    // The keyed, decorative icon restarts only on a genuine OFF -> ON change.
    // Unrelated store updates keep the same DOM and never schedule frame work.
    if (salesActive && !previousSalesActive.current) setCartEntranceSequence((sequence) => sequence + 1);
    previousSalesActive.current = salesActive;
  }, [salesActive]);

  const content = <TooltipProvider delayDuration={300}>
    <div
      ref={contentRef}
      className="commercial-map-header-tools"
      role="group"
      aria-label="Ferramentas do mapa"
      aria-hidden={dashboardOpen || undefined}
      hidden={visitEnabled}
      data-commercial-map-full-motion
      style={visitEnabled ? { display: 'none' } : dashboardOpen ? { pointerEvents: 'none' } : undefined}
    >
      {onStartTimeline && <Tooltip><TooltipTrigger asChild>
        <button type="button" onClick={onStartTimeline} data-timeline-start aria-label="Linha do tempo comercial"><History/></button>
      </TooltipTrigger><TooltipContent side="bottom">Linha do tempo comercial</TooltipContent></Tooltip>}
      {publicLinksAvailable && !toolsUnavailable && <PublicMapLinksDialog />}
      {visitAvailable && <Tooltip><TooltipTrigger asChild>
        <button type="button" className="commercial-map-header-visit" aria-label="Modo Visita" disabled={!canStartVisit}
          onClick={() => startVisit()} data-commercial-map-visit-start>
          <Footprints aria-hidden="true" />
        </button>
      </TooltipTrigger><TooltipContent side="bottom">Modo Visita</TooltipContent></Tooltip>}
      {visitAvailable && visitEntityId && <Tooltip><TooltipTrigger asChild>
        <button type="button" className="commercial-map-header-visit commercial-map-header-visit--lot" aria-label="Visitar este lote" disabled={!canStartVisit}
          onClick={() => startVisit({ entityId: visitEntityId })} data-commercial-map-visit-lot>
          <Footprints aria-hidden="true" />
        </button>
      </TooltipTrigger><TooltipContent side="bottom">Visitar este lote</TooltipContent></Tooltip>}
      {salesAvailable && <Tooltip><TooltipTrigger asChild>
        <button
          type="button"
          className={`commercial-map-header-sales ${salesActive ? 'is-active' : ''}`}
          aria-label="Vendas"
          aria-pressed={salesActive}
          onClick={() => { if (!salesActive && mode !== '3d') setMode('3d'); toggleSalesMode(); }}
        >
          <span key={cartEntranceSequence} className="commercial-map-header-sales__motion" data-commercial-map-cart-entrance={cartEntranceSequence} aria-hidden="true">
            <Flame className="commercial-map-header-sales__flame" />
            <ShoppingCart className="commercial-map-header-sales__cart" />
          </span>
          <span className="commercial-map-header-sales__label">Vendas</span>
        </button>
      </TooltipTrigger><TooltipContent side="bottom">{salesActive ? 'Sair do modo Vendas' : 'Abrir modo Vendas'}</TooltipContent></Tooltip>}
      {dashboardAvailable && onOpenDashboard && <Tooltip><TooltipTrigger asChild>
        <button
          type="button"
          className={`commercial-map-header-dashboard ${dashboardOpen ? 'is-active' : ''}`}
          aria-label="Dashboard Comercial"
          aria-pressed={dashboardOpen}
          aria-haspopup="dialog"
          aria-controls={dashboardOpen ? 'commercial-dashboard-overlay' : undefined}
          data-commercial-dashboard-trigger
          onClick={onOpenDashboard}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 20.5h18" />
            <path d="M4.5 11.2a7.5 7.5 0 0 1 10.8-6.7" opacity=".65" />
            <path d="m11 11 4-4 2 1.5 4-5" />
            <path d="M18 3.5h3v3" />
            <path fill="currentColor" stroke="none" d="M4.5 14H8v4.5H4.5zm5.8-1.9h3.5v6.4h-3.5zm5.8-1.9h3.5v8.3h-3.5z" />
          </svg>
          <span className="commercial-map-header-dashboard__label">Dashboard</span>
        </button>
      </TooltipTrigger><TooltipContent side="bottom">Dashboard Comercial</TooltipContent></Tooltip>}

      {weatherOwner && !toolsUnavailable && !checkoutOpen && <ParkWeather key={weatherOwner} owner={weatherOwner} />}
      <WorkersLauncherSlot surface="map" />

      <Popover open={managementOpen && !toolsUnavailable} onOpenChange={(open) => {
        if (toolsUnavailable) return;
        if (open) setSearchEntryVisible(isCommercialMapCompactLayout());
        setManagementOpen(open);
      }}>
        <Tooltip><TooltipTrigger asChild><PopoverTrigger asChild>
          <button type="button" className={`commercial-map-header-management-trigger ${managing ? 'is-active' : ''}`} aria-label="Gestão" aria-pressed={managing}>
            <Settings2 aria-hidden="true" />
          </button>
        </PopoverTrigger></TooltipTrigger><TooltipContent side="bottom">Gestão do mapa</TooltipContent></Tooltip>
        {!toolsUnavailable && <PopoverContent
          className="commercial-map-header-management"
          align="end"
          data-commercial-map-escape-priority="true"
          data-commercial-map-full-motion
          onCloseAutoFocus={(event) => { if (toolsUnavailableRef.current) event.preventDefault(); }}
        >
          <strong>Gestão do mapa</strong>
          {searchEntryVisible && <button
            type="button"
            className={`commercial-map-header-management__list commercial-map-header-management__search ${panel === 'results' ? 'is-active' : ''}`}
            aria-pressed={panel === 'results'}
            data-commercial-map-management-search
            onClick={() => {
              if (panel === 'results') {
                setPanel(null);
              } else {
                if (mode !== '3d') setMode('3d');
                setPanel('results');
              }
              setManagementOpen(false);
            }}
          >
            <SlidersHorizontal aria-hidden="true" />
            <span>
              <span>{panel === 'results' ? 'Fechar busca e seleção' : 'Busca e seleção'}</span>
              <small>Lotes, quadras, pavilhões e filtros</small>
            </span>
          </button>}
          <button
            type="button"
            className={`commercial-map-header-management__list ${mode === 'list' ? 'is-active' : ''}`}
            aria-label="Lista e tabela"
            aria-pressed={mode === 'list'}
            onClick={() => {
              setMode(mode === 'list' ? '3d' : 'list');
              setManagementOpen(false);
            }}
          >
            <List aria-hidden="true" /><span>{mode === 'list' ? 'Voltar ao mapa 3D' : 'Lista e tabela'}</span>
          </button>
          {managementActions && <div className="commercial-map-header-management__actions">{managementActions}</div>}
        </PopoverContent>}
      </Popover>
    </div>
  </TooltipProvider>;
  return host ? createPortal(content, host) : <div className="commercial-map-header-tools-fallback">{content}</div>;
}
