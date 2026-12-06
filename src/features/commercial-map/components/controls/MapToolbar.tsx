import { useMapFeatures } from '../../preferences/mapPreferences';
import {
  Box,
  Building2,
  CarFront,
  Layers3,
  List,
  Map,
  Maximize2,
  MoreHorizontal,
  ParkingCircle,
  Search,
  ScanSearch,
  SquareStack,
  Sunrise,
  Trees,
  Warehouse,
  X,
} from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useEffect, useRef, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CAMERA_PRESETS } from '../../constants';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import type { CameraPreset, MapPermissions } from '../../types';
import type { CommercialMapAreaScope } from '../../utils/areaScope';
import { canUseTechnicalValidationOverlay } from '../../utils/technicalValidation';
import { COMMERCIAL_MAP_COMPACT_QUERY } from '../../utils/compactLayout';
import { CommercialMapControlRail } from './CommercialMapControlRail';
import { SoyHarvestButton } from '../../harvest/SoyHarvestButton';
import {
  FenasojaFoldedMapIcon,
  FenasojaHydrologyIcon,
  FenasojaLayeredViewIcon,
  FenasojaMoonIcon,
  FenasojaRainIcon,
} from './FenasojaMapIcons';

const presetIcons: Record<CameraPreset, ComponentType<SVGProps<SVGSVGElement>>> = {
  overview: FenasojaFoldedMapIcon,
  top: FenasojaLayeredViewIcon,
  isometric: Box,
  commercial: Building2,
  pavilions: Warehouse,
  parking: ParkingCircle,
  gates: CarFront,
  exporural: FenasojaFoldedMapIcon,
  'quadra-r': SquareStack,
  'quadra-s': SquareStack,
  semear: Map,
};

export function MapToolbar({
  permissions,
  hasSelection,
  areaScope,
  isCommissionScope = false,
  showDesktopControls = false,
  soyHarvestAvailable = false,
}: {
  permissions: MapPermissions;
  hasSelection: boolean;
  areaScope: CommercialMapAreaScope;
  isCommissionScope?: boolean;
  /** Desktop search and camera rail now live in the left dock. */
  showDesktopControls?: boolean;
  soyHarvestAvailable?: boolean;
}) {
  const [isCompactSearchOpen, setIsCompactSearchOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const compactSearchInputRef = useRef<HTMLInputElement>(null);
  const compactSearchTriggerRef = useRef<HTMLButtonElement>(null);
  const search = useCommercialMapStore((state) => state.search);
  const setSearch = useCommercialMapStore((state) => state.setSearch);
  const layersOpen = useCommercialMapStore((state) => state.activePanel === 'layers' || state.activePanel === 'details-layers');
  const setActivePanel = useCommercialMapStore((state) => state.setActivePanel);
  const workspaceMode = useCommercialMapStore((state) => state.workspaceMode);
  const setWorkspaceMode = useCommercialMapStore((state) => state.setWorkspaceMode);
  const requestCameraPreset = useCommercialMapStore((state) => state.requestCameraPreset);
  const cameraPreset = useCommercialMapStore((state) => state.cameraPreset);
  const focusSelection = useCommercialMapStore((state) => state.focusSelection);
  const treesVisible = useCommercialMapStore((state) => state.treesVisible);
  const setTreesVisible = useCommercialMapStore((state) => state.setTreesVisible);
  const hydrologicalModeActive = useCommercialMapStore((state) => state.hydrologicalModeActive);
  const extras = useMapFeatures();
  const toggleHydrologicalMode = useCommercialMapStore((state) => state.toggleHydrologicalMode);
  const sunrisePhase = useCommercialMapStore((state) => state.sunrisePhase);
  const requestSunrise = useCommercialMapStore((state) => state.requestSunrise);
  const nightModeActive = useCommercialMapStore((state) => state.nightModeActive);
  const toggleNightMode = useCommercialMapStore((state) => state.toggleNightMode);
  const rainModeActive = useCommercialMapStore((state) => state.rainModeActive);
  const toggleRainMode = useCommercialMapStore((state) => state.toggleRainMode);
  const technicalValidationVisible = useCommercialMapStore((state) => state.technicalValidationVisible);
  const setTechnicalValidationVisible = useCommercialMapStore((state) => state.setTechnicalValidationVisible);
  const canUseTechnicalValidation = canUseTechnicalValidationOverlay(areaScope, permissions);
  const nightControlLabel = nightModeActive ? 'Sair do Modo Noturno' : 'Ativar Modo Noturno';
  const presets: CameraPreset[] = areaScope === 'exporural'
    ? ['exporural', 'top', 'isometric', 'quadra-r', 'quadra-s', 'semear']
    : ['overview', 'top', 'isometric'];
  const mobileResetPreset: CameraPreset = areaScope === 'exporural' ? 'exporural' : 'overview';
  const mobileSecondaryPresets = presets.filter((preset) => preset !== mobileResetPreset);
  const sunriseControlLabel = sunrisePhase === 'running'
    ? 'Reiniciar Amanhecer'
    : sunrisePhase === 'complete'
      ? 'Rever Amanhecer'
      : 'Amanhecer';

  useEffect(() => {
    if (!isCompactSearchOpen) return undefined;
    const frame = window.requestAnimationFrame(() => compactSearchInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [isCompactSearchOpen]);

  useEffect(() => {
    const compactViewport = window.matchMedia(COMMERCIAL_MAP_COMPACT_QUERY);
    const syncSearchMode = () => {
      if (!compactViewport.matches) setIsCompactSearchOpen(false);
    };
    compactViewport.addEventListener('change', syncSearchMode);
    return () => compactViewport.removeEventListener('change', syncSearchMode);
  }, []);

  const closeCompactSearch = (clear = false) => {
    if (clear) setSearch('');
    setIsCompactSearchOpen(false);
    window.requestAnimationFrame(() => compactSearchTriggerRef.current?.focus());
  };

  return (
    <>
      {showDesktopControls && <div className="commercial-map-search">
        <Search className="h-4 w-4" aria-hidden="true" />
        <Input
          data-commercial-map-search
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && search) {
              event.preventDefault();
              event.stopPropagation();
              setSearch('');
            } else if (event.key === 'Enter') {
              setActivePanel('results');
            }
          }}
          placeholder={areaScope === 'exporural' ? 'Lote, quadra, rua ou estrutura Exporural' : 'ID, nome, quadra, lote, rua ou empresa'}
          aria-label={areaScope === 'exporural' ? 'Buscar somente na Exporural' : 'Buscar no mapa comercial'}
          aria-keyshortcuts="Control+K Meta+K"
          autoComplete="off"
        />
        {search && <button type="button" className="commercial-map-search-clear" onClick={() => setSearch('')} aria-label="Limpar busca"><X /></button>}
        <kbd aria-hidden="true">Ctrl K</kbd>
      </div>}

      {showDesktopControls && <div className="commercial-map-toolbar commercial-map-toolbar--desktop" aria-label="Controles do mapa">
        {soyHarvestAvailable && <SoyHarvestButton />}
        {presets.map((preset) => {
          const Icon = presetIcons[preset];
          return (
            <Tooltip key={preset}>
              <TooltipTrigger asChild>
                <button type="button" onClick={() => requestCameraPreset(preset)} aria-label={CAMERA_PRESETS[preset].label}>
                  <Icon className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>{CAMERA_PRESETS[preset].label}</TooltipContent>
            </Tooltip>
          );
        })}
        <span className="commercial-map-toolbar-separator" />
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" onClick={focusSelection} disabled={!hasSelection} aria-label="Centralizar seleção">
              <Maximize2 className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Centralizar seleção</TooltipContent>
        </Tooltip>
        {extras.hydrology_enabled && <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={`commercial-map-hydrological-toggle ${hydrologicalModeActive ? 'is-active' : ''}`}
              onClick={toggleHydrologicalMode}
              aria-label={hydrologicalModeActive ? 'Sair do modo Rede Hidrológica' : 'Ativar modo Rede Hidrológica'}
              aria-pressed={hydrologicalModeActive}
            >
              <FenasojaHydrologyIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {hydrologicalModeActive ? 'Sair da Rede Hidrológica' : 'Visualizar Rede Hidrológica'}
          </TooltipContent>
        </Tooltip>}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={sunrisePhase === 'running' ? 'is-active' : ''}
              onClick={requestSunrise}
              aria-label={sunriseControlLabel}
              aria-pressed={sunrisePhase === 'running'}
            >
              <Sunrise className="h-4 w-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Amanhecer</TooltipContent>
        </Tooltip>
        {extras.night_enabled && <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={`commercial-map-night-toggle ${nightModeActive ? 'is-active' : ''}`}
              onClick={toggleNightMode}
              aria-label={nightControlLabel}
              aria-pressed={nightModeActive}
            >
              <FenasojaMoonIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent>{nightModeActive ? 'Sair do Modo Noturno' : 'Modo Noturno'}</TooltipContent>
        </Tooltip>}
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className={layersOpen ? 'is-active' : ''} onClick={() => setActivePanel(layersOpen ? null : 'layers')} aria-label="Camadas do mapa">
              <Layers3 className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Camadas</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={treesVisible ? 'is-active' : ''}
              onClick={() => setTreesVisible(!treesVisible)}
              aria-label={treesVisible ? 'Ocultar árvores e rede elétrica' : 'Exibir árvores e rede elétrica'}
              aria-pressed={treesVisible}
            >
              <Trees className="h-4 w-4" aria-hidden="true" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {treesVisible ? 'Ocultar árvores e rede elétrica' : 'Exibir árvores e rede elétrica'}
          </TooltipContent>
        </Tooltip>
        {canUseTechnicalValidation && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className={technicalValidationVisible ? 'is-active' : ''}
                onClick={() => setTechnicalValidationVisible(!technicalValidationVisible)}
                aria-label="Validação técnica da Exporural"
                aria-pressed={technicalValidationVisible}
              >
                <ScanSearch className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {technicalValidationVisible ? 'Ocultar validação técnica' : 'Validar geometrias da Exporural'}
            </TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className={workspaceMode === 'list' ? 'is-active' : ''} onClick={() => setWorkspaceMode(workspaceMode === 'list' ? '3d' : 'list')} aria-label="Lista acessível de entidades">
              <List className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Lista e tabela</TooltipContent>
        </Tooltip>
      </div>}

      <CommercialMapControlRail
        className="commercial-map-toolbar-mobile"
        label="Controles principais do mapa"
        nightModeActive={nightModeActive}
      >
        {soyHarvestAvailable && <SoyHarvestButton />}
        <button
          type="button"
          className={cameraPreset === mobileResetPreset ? 'is-active' : ''}
          onClick={() => requestCameraPreset(mobileResetPreset)}
          aria-label={CAMERA_PRESETS[mobileResetPreset].label}
          aria-pressed={cameraPreset === mobileResetPreset}
          data-commercial-map-control={mobileResetPreset}
        >
          <FenasojaFoldedMapIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`commercial-map-toolbar-top-view ${cameraPreset === 'top' ? 'is-active' : ''}`}
          onClick={() => requestCameraPreset('top')}
          aria-label={CAMERA_PRESETS.top.label}
          aria-pressed={cameraPreset === 'top'}
          data-commercial-map-control="top"
        >
          <FenasojaLayeredViewIcon aria-hidden="true" />
        </button>
        {extras.hydrology_enabled && <button
          type="button"
          className={`commercial-map-hydrological-toggle ${hydrologicalModeActive ? 'is-active' : ''}`}
          onClick={toggleHydrologicalMode}
          aria-label={hydrologicalModeActive ? 'Sair do modo Rede Hidrológica' : 'Ativar modo Rede Hidrológica'}
          aria-pressed={hydrologicalModeActive}
          data-commercial-map-control="hydrological-network"
        >
          <FenasojaHydrologyIcon aria-hidden="true" />
        </button>}
        {extras.night_enabled && <button
          type="button"
          className={`commercial-map-night-toggle ${nightModeActive ? 'is-active' : ''}`}
          onClick={toggleNightMode}
          aria-label={nightControlLabel}
          aria-pressed={nightModeActive}
          data-commercial-map-control="night-mode"
        >
          <FenasojaMoonIcon aria-hidden="true" />
        </button>}
        {extras.rain_enabled && <button
          type="button"
          className={rainModeActive ? 'is-active' : ''}
          onClick={toggleRainMode}
          aria-label={rainModeActive ? 'Desativar chuva' : 'Ativar chuva'}
          aria-pressed={rainModeActive}
          data-commercial-map-control="rain-mode"
        >
          <FenasojaRainIcon aria-hidden="true" />
        </button>}
        <button
          type="button"
          className="commercial-map-toolbar-focus-selection"
          onClick={focusSelection}
          disabled={!hasSelection}
          aria-label="Centralizar seleção"
          data-commercial-map-control="focus"
        >
          <Maximize2 aria-hidden="true" />
        </button>
        <DropdownMenu open={isMoreMenuOpen} onOpenChange={setIsMoreMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Mais controles do mapa"
              aria-haspopup="menu"
              data-commercial-map-control="more"
              onPointerDown={(event) => {
                // Radix opens on pointerdown. Defer this trigger to a clean click
                // so native touch scrolling can start here without mounting a menu.
                // Radix's Enter/Space/ArrowDown keyboard behavior stays intact.
                if (event.button === 0 && !event.ctrlKey) event.preventDefault();
              }}
              onClick={(event) => {
                if (event.button === 0 && !event.ctrlKey) setIsMoreMenuOpen((open) => !open);
              }}
            >
              <MoreHorizontal aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            sideOffset={8}
            className="commercial-map-toolbar-menu commercial-map-glass"
            data-glass-theme={nightModeActive ? 'night' : 'day'}
            data-commercial-map-full-motion="true"
          >
            {mobileSecondaryPresets.map((preset) => {
              const Icon = presetIcons[preset];
              return (
                <DropdownMenuItem
                  className={preset === 'top' ? 'commercial-map-toolbar-menu-top' : undefined}
                  key={`mobile:${preset}`}
                  data-active={cameraPreset === preset}
                  data-commercial-map-control={preset}
                  onSelect={() => requestCameraPreset(preset)}
                >
                  <Icon aria-hidden="true" />
                  <span>{CAMERA_PRESETS[preset].label}</span>
                  {cameraPreset === preset && <i aria-hidden="true" />}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem data-active={sunrisePhase === 'running'} data-commercial-map-control="sunrise" onSelect={requestSunrise}>
              <Sunrise aria-hidden="true" />
              <span>{sunriseControlLabel}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="commercial-map-toolbar-menu-focus-selection"
              disabled={!hasSelection}
              data-commercial-map-control="focus"
              onSelect={focusSelection}
            >
              <Maximize2 aria-hidden="true" />
              <span>Centralizar seleção</span>
            </DropdownMenuItem>
            <DropdownMenuItem data-active={layersOpen} data-commercial-map-control="layers" onSelect={() => setActivePanel(layersOpen ? null : 'layers')}>
              <Layers3 aria-hidden="true" />
              <span>{layersOpen ? 'Fechar camadas' : 'Camadas do mapa'}</span>
            </DropdownMenuItem>
            {canUseTechnicalValidation && (
              <DropdownMenuItem data-active={technicalValidationVisible} data-commercial-map-control="validation" onSelect={() => setTechnicalValidationVisible(!technicalValidationVisible)}>
                <ScanSearch aria-hidden="true" />
                <span>{technicalValidationVisible ? 'Ocultar validação' : 'Validação técnica'}</span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem data-active={workspaceMode === 'list'} data-commercial-map-control="list" onSelect={() => setWorkspaceMode(workspaceMode === 'list' ? '3d' : 'list')}>
              <List aria-hidden="true" />
              <span>{workspaceMode === 'list' ? 'Voltar ao mapa 3D' : 'Lista acessível'}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CommercialMapControlRail>

      {isCommissionScope && (
        <>
          {!isCompactSearchOpen && (
            <button
              ref={compactSearchTriggerRef}
              type="button"
              className={`commercial-map-commission-search-trigger ${search ? 'has-query' : ''}`}
              onClick={() => setIsCompactSearchOpen(true)}
              aria-label={search ? 'Abrir busca do segmento, filtro ativo' : 'Buscar neste segmento comercial'}
              aria-expanded={isCompactSearchOpen}
              aria-controls="commercial-map-commission-search"
              data-commercial-map-commission-search-trigger
            >
              <Search aria-hidden="true" />
            </button>
          )}
          {isCompactSearchOpen && (
            <form
              id="commercial-map-commission-search"
              className="commercial-map-commission-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                setActivePanel('results');
                closeCompactSearch(false);
              }}
            >
              <Search aria-hidden="true" />
              <input
                ref={compactSearchInputRef}
                data-commercial-map-search
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') return;
                  event.preventDefault();
                  event.stopPropagation();
                  closeCompactSearch(true);
                }}
                placeholder={areaScope === 'exporural' ? 'Lote, quadra, rua ou estrutura Exporural' : 'ID, nome, quadra, lote, rua ou empresa'}
                aria-label={areaScope === 'exporural' ? 'Buscar somente na Exporural' : 'Buscar neste segmento comercial'}
                autoComplete="off"
              />
              <button type="button" onClick={() => closeCompactSearch(true)} aria-label="Fechar e limpar busca">
                <X aria-hidden="true" />
              </button>
            </form>
          )}
        </>
      )}
    </>
  );
}
