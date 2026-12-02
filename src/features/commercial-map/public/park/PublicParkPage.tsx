import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  CarFront,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Ban,
  Factory,
  LayoutList,
  ListFilter,
  Layers,
  Map as MapIcon,
  Minus,
  Sprout,
  Trees,
  Warehouse,
} from 'lucide-react';
import { probeCommercialMapWebGL2 } from '../../hooks/useWebGLAvailability';
import { getPublicArea } from '../publicAreaRegistry';
import { PUBLIC_PARK_PATH, PUBLIC_PARK_URL } from '../publicMapHost';
import { PUBLIC_MAP_REVISION_POLL_MS } from '../publicRevisionInterval';
import { PublicLotList } from '../PublicLotList';
import { PublicLotDetails } from '../PublicLotDetails';
import { getPublicSoldCompanies } from '../publicSoldCompanies';
import type { PublicLot } from '../publicMapTypes';
import {
  getDetail,
  getGeometry,
  getLots,
  getManifest,
  ParkUnavailable,
  scopeName,
  sectorNames,
  trackPark,
  type ParkLot,
  type ParkShape,
} from './parkData';
import type { PublicNavigation } from '../publicNavigation';
import brand from './fenasoja.webp';
import fairSymbol from '@/assets/brand/fenasoja-symbol-144.webp';
import '../public-map.css';
import './park.css';

const loadParkScene = () => import('./ParkScene');
const ParkScene = lazy(loadParkScene);
const EMPTY_LOTS: ParkLot[] = [];
const EMPTY_SHAPES: ParkShape[] = [];
const options = {
  retry: false,
  gcTime: 0,
  staleTime: Infinity,
  refetchOnWindowFocus: false,
  meta: { persist: false },
} as const;
const sectorIcons = {
  exporural: Sprout,
  'industria-comercio-servicos-externo': Factory,
  'espaco-automovel': CarFront,
};
const isPavilion = (slug: string | null) => getPublicArea(slug)?.kind === 'PAVILION';

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
function useParkLogo(encoded: string | undefined) {
  const [image, setImage] = useState<{ encoded: string; url: string }>();
  useEffect(() => {
    if (!encoded || encoded.length > 21_848) {
      setImage(undefined);
      return;
    }
    try {
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
      setImage({ encoded, url });
      return () => URL.revokeObjectURL(url);
    } catch {
      setImage(undefined);
    }
  }, [encoded]);
  return image && image.encoded === encoded ? image.url : undefined;
}

export default function PublicParkPage() {
  const location = useLocation(),
    navigate = useNavigate(),
    client = useQueryClient();
  const params = new URLSearchParams(location.search),
    requested = params.get('area');
  const area = requested === 'pavilhoes' || getPublicArea(requested) ? requested : null;
  const inside = isPavilion(area),
    view = inside ? area : null;
  const listRequested = params.get('vista') === 'lista';
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => {
    if (!listRequested && webgl === null) setWebgl(probeCommercialMapWebGL2());
  }, [listRequested, webgl]);
  const list = listRequested || webgl === false;
  const [selection, setSelection] = useState<{ id: string; scope: string } | null>(null);
  const [refit, setRefit] = useState(0);
  const [rendererFailed, setRendererFailed] = useState(false);
  const [openDirectory, setOpenDirectory] = useState<boolean | null>(null);
  const [menu, setMenu] = useState<'areas' | 'legend' | null>(null);
  const areasOpen = menu === 'areas';
  const legendButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const areasButton = useRef<HTMLButtonElement>(null);
  const exteriorCam = useRef<PublicNavigation | null>(null),
    interiorCam = useRef<PublicNavigation | null>(null);
  const origin = useRef<string | null>(null),
    focusOrigin = useRef(false);
  const originControl = useRef<'pin' | 'directory'>('pin');
  const returnScope = useRef<string | null>(null);
  const priorView = useRef(view);

  const manifest = useQuery({
    ...options,
    queryKey: ['park', 'manifest', view],
    queryFn: ({ signal }) => getManifest(view, signal),
    staleTime: 0,
    refetchInterval: PUBLIC_MAP_REVISION_POLL_MS,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });
  const approved = manifest.isError ? undefined : manifest.data;
  const scopes = approved?.scopes;
  const valid = Boolean(approved?.allowed && (!area || area === 'pavilhoes' || scopes?.includes(area)));
  const version = approved?.revision;
  const access = approved?.access;
  const inventory = useQuery<ParkLot[]>({
    ...options,
    queryKey: ['park', 'lots', view, access, version],
    enabled: valid,
    placeholderData: (previous, query) =>
      query?.queryKey[2] === view && query.queryKey[3] === access ? previous : undefined,
    queryFn: ({ signal }) => getLots(view, signal),
  });
  const mapAllowed = valid && !list && webgl === true;
  // Renderer code is static. Start it while the server validates publication,
  // independently of every inventory/geometry request. List-only and no-WebGL
  // visits never download the WebGL engine.
  useEffect(() => {
    if (webgl === true && !list) void loadParkScene().catch(() => undefined);
  }, [list, webgl]);
  const geometry = useQuery({
    ...options,
    queryKey: ['park', 'geometry', view, access, approved?.geometry, scopes?.join('/')],
    enabled: mapAllowed,
    queryFn: ({ signal }) => getGeometry(view, signal),
  });
  const roofCode = inside && geometry.data?.find((s) => s.roof === view)?.code;
  const plan = useQuery({
    ...options,
    queryKey: ['park', 'floor', view, roofCode],
    enabled: mapAllowed && Boolean(roofCode),
    queryFn: async () => {
      const { loadPavilionPlan } = await import('../../utils/loadPavilionPlan');
      await loadPavilionPlan(roofCode as string);
      return true;
    },
  });
  const lots = valid && !inventory.error ? (inventory.data ?? EMPTY_LOTS) : EMPTY_LOTS;
  const shapes = geometry.data;
  const grouped = useMemo(() => {
    const groups = new Map<string, ParkLot[]>();
    for (const lot of lots) {
      const group = groups.get(lot.scope) ?? [];
      group.push(lot);
      groups.set(lot.scope, group);
    }
    for (const rows of groups.values())
      rows.sort(
        (a, b) =>
          (a.block ?? '').localeCompare(b.block ?? '', 'pt-BR') ||
          (a.lotNumber ?? a.displayName).localeCompare(b.lotNumber ?? b.displayName, 'pt-BR', { numeric: true }),
      );
    return groups;
  }, [lots]);
  const companies = useMemo(
    () => new Map([...grouped].map(([slug, rows]) => [slug, getPublicSoldCompanies(rows)])),
    [grouped],
  );
  const selected = selection ? grouped.get(selection.scope)?.find((l) => l.id === selection.id) : undefined;
  const detail = useQuery({
    ...options,
    staleTime: 0,
    queryKey: ['park', 'detail', selected?.scope, selected?.id, version, access],
    enabled: !!selected && valid,
    queryFn: ({ signal }) => getDetail(selected!.scope, selected!.id, signal),
  });
  const sheet =
    !inventory.isPlaceholderData &&
    selected &&
    detail.data?.scope === selected.scope &&
    detail.data?.id === selected.id &&
    !detail.error
      ? detail.data
      : undefined;
  const logo = useParkLogo(sheet?.logoWebp);
  const lastFocused = useRef<HTMLElement | null>(null);
  const close = useCallback(() => setSelection(null), []);
  const dismiss = useCallback(() => {
    close();
    lastFocused.current?.focus({ preventScroll: true });
  }, [close]);
  const onSelect = useCallback(
    (lot: PublicLot, trigger?: HTMLButtonElement) => {
      const current = lots.find((l) => l.id === lot.id);
      if (!current) return;
      const active = document.activeElement;
      lastFocused.current = trigger ?? (active instanceof HTMLElement && active.closest('.park-scene')
        ? active : document.querySelector<HTMLElement>('.park-scene'));
      setSelection({ id: current.id, scope: current.scope });
      trackPark(current.scope, 'detail');
    },
    [lots],
  );
  const route = useCallback(
    (next: string | null, asList: boolean, replace = false, state: unknown = null) => {
      const search = new URLSearchParams();
      if (next) search.set('area', next);
      if (asList) search.set('vista', 'lista');
      void navigate({ pathname: PUBLIC_PARK_PATH, search: search.toString() }, { replace, state });
    },
    [navigate],
  );
  useEffect(() => {
    // Replace unknown or withdrawn slugs, selections, tokens and fragments in-place.
    const next = approved && !valid ? null : area;
    const safe = new URLSearchParams();
    if (next) safe.set('area', next);
    if (listRequested) safe.set('vista', 'lista');
    const expected = safe.toString() ? '?' + safe : '';
    if (location.search !== expected || location.hash) route(next, listRequested, true, location.state);
  }, [approved, valid, area, location.hash, location.search, location.state, listRequested, route]);
  useLayoutEffect(() => {
    close();
    setRendererFailed(false);
    setOpenDirectory(null);
    setMenu(null);
    if (priorView.current && !view) {
      origin.current = priorView.current;
      focusOrigin.current = true;
    }
    if (view !== priorView.current) interiorCam.current = null;
    priorView.current = view;
  }, [area, view, close]);
  useEffect(() => {
    if (selection && inventory.data && !selected) close();
  }, [selection, inventory.data, selected, close]);
  const denied =
    manifest.error instanceof ParkUnavailable ||
    inventory.error instanceof ParkUnavailable ||
    geometry.error instanceof ParkUnavailable ||
    detail.error instanceof ParkUnavailable;
  useEffect(() => {
    if (!denied && !manifest.isError) return;
    close();
    client.removeQueries({ predicate: (q) => q.queryKey[0] === 'park' && q.queryKey[1] !== 'manifest' });
    if (!manifest.isError) void client.invalidateQueries({ queryKey: ['park', 'manifest'] });
  }, [denied, manifest.isError, client, close]);
  useEffect(() => {
    document.title = 'Mapa Fenasoja · Parque Completo';
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', 'Consulte os setores e pavilhões publicados do Parque de Exposições da Fenasoja.');
    for (const key of ['og:title', 'twitter:title'])
      document
        .querySelector('meta[content][' + (key.startsWith('og') ? 'property' : 'name') + '="' + key + '"]')
        ?.setAttribute('content', document.title);
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = PUBLIC_PARK_URL;
    document.head.append(canonical);
    return () => canonical.remove();
  }, []);
  useEffect(() => {
    if (valid) trackPark(view, 'visit');
  }, [valid, view]);
  const listReady = list && valid && !!inventory.data;
  useEffect(() => {
    if (listReady) trackPark(view, 'list_ready');
  }, [listReady, view]);
  const ready = useCallback(() => {
    trackPark(view, 'map_ready');
  }, [view]);
  const failure = useCallback(() => setRendererFailed(true), []);
  const enter = (slug: string, control: 'pin' | 'directory' = 'pin') => {
    if (!scopes?.includes(slug)) return;
    setMenu(null);
    if (!inside) returnScope.current = area;
    originControl.current = control;
    origin.current = slug;
    focusOrigin.current = false;
    close();
    route(slug, listRequested, false, { parkReturn: returnScope.current });
  };
  const back = () => {
    const saved = location.state?.parkReturn ?? returnScope.current;
    const next = saved === 'pavilhoes' || (scopes?.includes(saved) && !isPavilion(saved)) ? saved : null;
    route(next, listRequested);
  };
  const shortcut = (scope: string | null) => {
    if (areasOpen) areasButton.current?.focus({ preventScroll: true });
    setMenu(null);
    close();
    exteriorCam.current = null;
    setRefit((f) => f + 1);
    setOpenDirectory(null);
    route(scope, listRequested);
  };
  const pavilions = (scopes ?? []).filter(isPavilion).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const directory = openDirectory ?? (area === 'pavilhoes' || (list && !area));
  const showDirectory = pavilions.length > 0 && directory;
  const retry = () => {
    setRendererFailed(false);
    void manifest.refetch();
    if (valid) {
      void inventory.refetch();
      if (mapAllowed) {
        void geometry.refetch();
        if (roofCode) void plan.refetch();
      }
    }
  };
  const issue = rendererFailed || (!list && (geometry.isError || plan.isError || (inside && !!shapes && !roofCode)));
  const fallback = (
    <div className="park-message" role="alert">
      <strong>Não foi possível abrir o mapa.</strong>
      <button onClick={() => route(area, true, false, location.state)}>Ver lista</button>
      <button onClick={retry}>Tentar novamente</button>
    </div>
  );
  const showMessage = manifest.isError || (valid && inventory.isError);
  const visibleGroups = inside || (area && area !== 'pavilhoes') ? [area!] : Object.keys(sectorNames);
  useLayoutEffect(() => {
    if (!focusOrigin.current || inside || !origin.current || !valid) return;
    if (!scopes?.includes(origin.current)) {
      header.current?.querySelector<HTMLButtonElement>('.park-nav button')?.focus({ preventScroll: true });
      focusOrigin.current = false;
      return;
    }
    if (!list && originControl.current !== 'directory') return;
    const target = document.querySelector<HTMLButtonElement>('[data-directory-entry="' + origin.current + '"]');
    if (target) {
      target.focus({ preventScroll: true });
      focusOrigin.current = false;
    } else setOpenDirectory(true);
  }, [list, inside, valid, showDirectory, scopes]);

  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) setMenu(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(null);
        (menu === 'areas' ? areasButton : legendButton).current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menu]);
  return (
    <main className="public-map-shell park-shell">
      <header ref={header} className="park-header">
        <div className="park-brand">
          <img src={brand} alt="Fenasoja" />
          <div>
            <span className="park-eyebrow">Mapa Fenasoja</span>
            <h1>Parque Completo</h1>
          </div>
        </div>
        <button
          type="button"
          className="park-area-toggle"
          ref={areasButton}
          aria-expanded={areasOpen}
          aria-controls="park-areas"
          onClick={() => setMenu(areasOpen ? null : 'areas')}
        >
          <Layers />
          Áreas{areasOpen ? <ChevronUp /> : <ChevronDown />}
        </button>
        <nav id="park-areas" className="park-nav" aria-label="Áreas do parque" data-open={areasOpen}>
          <button aria-pressed={!area} onClick={() => shortcut(null)}>
            <Trees />
            Parque inteiro
          </button>
          {Object.keys(sectorNames)
            .filter((slug) => scopes?.includes(slug))
            .map((slug) => {
              const Icon = sectorIcons[slug as keyof typeof sectorIcons];
              const label = scopeName(slug);
              return (
                <button key={slug} aria-pressed={slug === area} onClick={() => shortcut(slug)}>
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
        </nav>
        <div className="park-tools">
          <div className="park-switch" role="group" aria-label="Visualização">
            <button
              aria-label="Mapa"
              title="Mapa"
              aria-pressed={!list}
              disabled={webgl === false}
              onClick={() => route(area, false, false, location.state)}
            >
              <MapIcon />
              <span>Mapa</span>
            </button>
            <button
              aria-label="Lista"
              title="Lista"
              aria-pressed={list}
              onClick={() => route(area, true, false, location.state)}
            >
              <LayoutList aria-hidden="true" /><span>Lista</span>
            </button>
          </div>
          {pavilions.length > 0 && (
            <button className="park-directory-toggle" type="button" aria-expanded={showDirectory}
              aria-controls="park-pavilions" onClick={() => {
                setMenu(null);
                if (inside || (area && area !== 'pavilhoes') || (list && !area)) setOpenDirectory(!showDirectory);
                else shortcut(area === 'pavilhoes' ? null : 'pavilhoes');
              }}>
              <Warehouse aria-hidden="true" />Pavilhões{showDirectory ? <ChevronUp /> : <ChevronDown />}
            </button>
          )}
          <button className="park-legend-toggle" type="button" ref={legendButton} aria-controls="park-legend"
            aria-expanded={menu === 'legend'} onClick={() => setMenu(menu === 'legend' ? null : 'legend')}>
            <ListFilter aria-hidden="true" />Legenda{menu === 'legend' ? <ChevronUp /> : <ChevronDown />}
          </button>
        </div>
        <div id="park-legend" className="park-legend" role="group" aria-label="Disponibilidade" data-open={menu === 'legend'}>
          <span><Circle aria-hidden="true" />Disponível</span>
          <span><Check aria-hidden="true" />Vendido</span>
          <span className="park-legend-blocked"><Minus aria-hidden="true" />Bloqueado</span>
          <span className="park-legend-cession"><Ban aria-hidden="true" />Cedido a empresa ou instituição</span>
          <span><img src={fairSymbol} alt="" />Uso Fenasoja</span>
          {pavilions.length > 0 && <span><i className="park-legend-number" aria-hidden="true">{pavilions[0].split('-').at(-1)}</i>Pavilhões numerados</span>}
        </div>
      </header>
      <div className="park-body">
        {inventory.isPlaceholderData && (
          <p role="status" className="park-update">
            Atualizando a disponibilidade…
          </p>
        )}
        {area && (
          <div className="park-back">
            <button onClick={inside ? back : () => shortcut(null)}>
              <ArrowLeft />
              {inside ? 'Voltar ao parque' : 'Voltar à vista geral'}
            </button>
            {valid && <strong>{area === 'pavilhoes' ? 'Pavilhões' : scopeName(area)}</strong>}
          </div>
        )}
        {valid && showDirectory && (
          <nav id="park-pavilions" className="park-directory" aria-label="Pavilhões publicados">
            {pavilions.map((slug) => (
              <button
                key={slug}
                data-directory-entry={slug}
                aria-label={'Acessar ' + scopeName(slug)}
                onClick={() => enter(slug, 'directory')}
              >
                <Warehouse />
                {scopeName(slug)}
                <ArrowUpRight />
              </button>
            ))}
          </nav>
        )}
        {showMessage || denied ? (
          <div className="park-message" role="alert">
            <strong>{denied ? 'Publicação indisponível' : 'Não foi possível atualizar a consulta.'}</strong>
            <button onClick={retry}>Tentar novamente</button>
            {!list && <button onClick={() => route(area, true, false, location.state)}>Ver lista</button>}
          </div>
        ) : !valid ? (
          <p className="park-message" role="status">
            Consultando a publicação…
          </p>
        ) : list ? (
          <section className="park-lists" aria-label="Lista dos espaços">
            {webgl === false && <p>Consulta em lista disponível neste dispositivo.</p>}
            {!inventory.data && <p role="status">Carregando lotes…</p>}
            {area !== 'pavilhoes' &&
              visibleGroups
                .filter((slug) => grouped.has(slug))
                .map((slug) => (
                  <section key={slug} aria-label={scopeName(slug)}>
                    <h2>{scopeName(slug)}</h2>
                    <PublicLotList
                      lots={grouped.get(slug)!}
                      areaName={getPublicArea(slug)?.name}
                      selectedLotId={selected?.id ?? null}
                      pricingInSheet
                      onSelect={onSelect}
                      companiesByEntityId={isPavilion(slug) ? undefined : companies.get(slug)?.byEntityId}
                    />
                  </section>
                ))}
          </section>
        ) : issue ? (
          fallback
        ) : (
          <SceneBoundary key={view ?? 'park'} fallback={fallback}>
            <Suspense
              fallback={
                <p className="park-message" role="status">
                  Preparando o mapa…
                </p>
              }
            >
              {mapAllowed && inventory.data && (!inside || plan.data) && shapes?.length ? (
                <ParkScene
                  shapes={shapes ?? EMPTY_SHAPES}
                  lots={lots}
                  scope={area}
                  inside={inside}
                  selected={selected?.id ?? null}
                  camera={inside ? interiorCam : exteriorCam}
                  origin={origin.current}
                  focusOrigin={focusOrigin}
                  onEnter={enter}
                  onExplore={shortcut}
                  onSelect={onSelect}
                  onReady={ready}
                  onFailure={failure}
                  refit={refit}
                />
              ) : (
                <p className="park-message" role="status">
                  Preparando {inside ? 'a planta' : 'o parque'}…
                </p>
              )}
            </Suspense>
          </SceneBoundary>
        )}
        {selected &&
          !denied &&
          (sheet ? (
            <PublicLotDetails
              lot={sheet}
              areaName={getPublicArea(sheet.scope)?.name}
              onClose={dismiss}
              useCompanyIdentity={!inside}
              company={companies.get(sheet.scope)?.byEntityId.get(sheet.entityId)}
              companyLogoUrl={logo}
            />
          ) : (
            <div className="park-detail-status" role="status">
              {detail.isError ? 'Ficha temporariamente indisponível.' : 'Carregando ficha…'}
              {detail.isError && <button onClick={() => void detail.refetch()}>Tentar novamente</button>}
              <button onClick={dismiss}>Fechar</button>
            </div>
          ))}
      </div>
    </main>
  );
}
