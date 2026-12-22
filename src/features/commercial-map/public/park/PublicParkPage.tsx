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
import { useLocation, useNavigate } from '@/lib/app-router';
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
import { MAP_IDLE_MS, useMapDocument, useRetainedMap } from '../../hooks/useMapPresence';
import { probeCommercialMapWebGL2 } from '../../hooks/useWebGLAvailability';
import { getPublicArea } from '../publicAreaRegistry';
import { PUBLIC_PARK_PATH } from '../publicMapHost';
import { PUBLIC_MAP_REVISION_POLL_MS } from '../publicRevisionInterval';
import { PublicDirectoryLink } from '../PublicDirectoryLink';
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
  parkNumberOrder,
  scopeName,
  sectorNames,
  trackPark,
  type ParkLot,
  type ParkShape,
} from './parkData';
import { forgetNavigation, readPublicNavigation, savePublicNavigation, type PublicNavigation } from '../publicNavigation';
import brand from './fenasoja.webp';
import fairSymbol from '@/assets/brand/fenasoja-symbol-144.webp';
import '../public-map.css';
import './park.css';

const loadParkScene = () => import('./ParkScene');
const ParkScene = lazy(loadParkScene);
const EMPTY_LOTS: ParkLot[] = [];
// A router-generated entry id contains no URL or access credential.
const parkKey = (entry: string) => /^[a-zA-Z0-9_-]{1,64}$/.test(entry)
  ? 'public-map-navigation:v2:park-' + entry : null;

type ParkVisit = {
  scope: string | null;
  inside: boolean;
  shapes: ParkShape[];
  lots: ParkLot[];
  camera: { current: PublicNavigation | null };
  refit: number;
};
const options = {
  retry: false,
  gcTime: MAP_IDLE_MS,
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
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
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
  const page = useMapDocument();
  const retained = useRetainedMap(!list && webgl === true && page.visible);
  const current = useRef<ParkVisit | null>(null);
  const exterior = useRef<ParkVisit | null>(null);
  const historyViews = useRef(new Map<string, ParkVisit['camera']>());
  const entry = location.state?.__TSR_key ?? location.key;
  const restoreFrom = location.state?.parkOrigin;
  const copyFrom = location.state?.parkCopy;
  const listScroll = useRef(new Map<string, number>());
  const geometryVersions = useRef(new Map<string, string>());
  const camera = useMemo(() => {
    const views = historyViews.current;
    const saved = views.get(entry);
    if (saved) return saved;
    const source = copyFrom ?? (!inside ? restoreFrom : null);
    const key = parkKey(entry);
    const sourceKey = typeof source === 'string' ? parkKey(source) : null;
    const pose = (key && readPublicNavigation(key)) ?? views.get(source)?.current ?? (sourceKey && readPublicNavigation(sourceKey));
    return { current: pose ? structuredClone(pose) : null };
  }, [entry, inside, restoreFrom, copyFrom]);
  useLayoutEffect(() => {
    const views = historyViews.current;
    views.set(entry, camera);
    const save = () => {
      for (const [id, ref] of views) {
        const key = parkKey(id);
        if (key && ref.current) savePublicNavigation(key, ref.current);
      }
    };
    window.addEventListener('pagehide', save);
    if (views.size > 32) views.delete(views.keys().next().value!);
    return () => window.removeEventListener('pagehide', save);
  }, [camera, entry]);
  const origin = useRef<string | null>(null),
    focusOrigin = useRef(false);
  const originControl = useRef<'pin' | 'directory'>('pin');
  const returnScope = useRef<string | null>(null);
  const priorView = useRef(view);

  const manifest = useQuery({
    ...options,
    queryKey: ['park', 'manifest', view, list, page.generation],
    gcTime: 0,
    enabled: page.visible,
    queryFn: ({ signal }) => getManifest(view, signal),
    staleTime: 0,
    refetchInterval: PUBLIC_MAP_REVISION_POLL_MS,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });
  const approved = manifest.isError ? undefined : manifest.data;
  useLayoutEffect(() => {
    if (!view || !approved?.geometry) return;
    const previous = geometryVersions.current.get(view);
    if (previous && previous !== approved.geometry) {
      camera.current = null;
      setRefit(value => value + 1);
    }
    geometryVersions.current.set(view, approved.geometry);
  }, [approved?.geometry, camera, view]);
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
    queryKey: ['park', 'floor', view, roofCode, approved?.geometry],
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
          parkNumberOrder.compare(a.lotNumber ?? a.displayName, b.lotNumber ?? b.displayName),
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
    gcTime: 0,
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
    if (!denied && !manifest.isError && !(approved && !valid)) return;
    close();
    for (const id of historyViews.current.keys()) {
      const key = parkKey(id);
      if (key) forgetNavigation(key);
    }
    historyViews.current.clear();
    client.removeQueries({ predicate: (q) => q.queryKey[0] === 'park' && q.queryKey[1] !== 'manifest' });
    if (denied && !manifest.isError) void client.invalidateQueries({ queryKey: ['park', 'manifest'] });
  }, [approved, valid, denied, manifest.isError, client, close]);
  useEffect(() => {
    if (valid) trackPark(view, 'visit');
  }, [valid, view]);
  const listReady = list && valid && !!inventory.data;
  useLayoutEffect(() => {
    const container = document.querySelector('.park-lists');
    if (!listReady || !container) return;
    const scroll = listScroll.current;
    const id = area ?? '';
    container.scrollTop = scroll.get(id) ?? 0;
    return () => { scroll.set(id, container.scrollTop); };
  }, [area, listReady]);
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
    route(slug, listRequested, false, { parkReturn: inside ? location.state?.parkReturn : returnScope.current, parkOrigin: inside ? restoreFrom : copyFrom && list ? copyFrom : entry });
  };
  const back = () => {
    const saved = location.state?.parkReturn;
    const next = saved === 'pavilhoes' || (scopes?.includes(saved) && !isPavilion(saved)) ? saved : null;
    route(next, listRequested, false, { parkOrigin: restoreFrom });
  };
  const shortcut = (scope: string | null) => {
    if (areasOpen) areasButton.current?.focus({ preventScroll: true });
    setMenu(null);
    close();
    if (area === scope) camera.current = null;
    setRefit((f) => f + 1);
    setOpenDirectory(null);
    route(scope, listRequested);
  };
  const pavilions = useMemo(() => (scopes ?? []).filter(isPavilion).sort(parkNumberOrder.compare), [scopes]);
  const directory = openDirectory ?? (area === 'pavilhoes' || (list && !area));
  const showDirectory = pavilions.length > 0 && directory;
  const retry = () => {
    setRendererFailed(false);
    if (plan.isError) { void plan.refetch(); return; }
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
      <button onClick={() => route(area, true, false, { parkReturn: location.state?.parkReturn, parkOrigin: restoreFrom, parkCopy: entry })}>Ver lista</button>
      <button onClick={retry}>Tentar novamente</button>
    </div>
  );
  const showMessage = manifest.isError || (valid && inventory.isError);
  // Only the current query observer can publish a destination. While its
  // manifest/plan is pending keep the last committed scene inert and resident.
  const discard = denied || showMessage || !retained || (approved && !valid) || rendererFailed;
  const destination: ParkVisit | null = !discard && mapAllowed && inventory.data && shapes?.length
    && (!inside || plan.data) && !issue
    ? { shapes, lots, inside, scope: area, camera, refit } : null;
  const scene = discard ? null : destination ?? current.current;
  const base = discard ? null : scene?.inside ? exterior.current : scene;
  const active = !!destination && page.visible;
  const preparing = !active && page.visible && inside && !list && valid && !issue && scene && !scene.inside;
  useLayoutEffect(() => {
    current.current = scene;
    exterior.current = base;
  }, [scene, base]);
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
          <PublicDirectoryLink />
          <img src={brand} alt="FENASOJA" />
          <div>
            <span className="park-eyebrow">FENASOJA 2028</span>
            <h1>Parque FENASOJA em 3D</h1>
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
              onClick={() => route(area, false, false, { parkReturn: location.state?.parkReturn, parkOrigin: restoreFrom, parkCopy: copyFrom })}
            >
              <MapIcon />
              <span>Mapa</span>
            </button>
            <button
              aria-label="Lista"
              title="Lista"
              aria-pressed={list}
              onClick={() => route(area, true, false, { parkReturn: location.state?.parkReturn, parkOrigin: restoreFrom, parkCopy: entry })}
            >
              <LayoutList aria-hidden="true" /><span>Lista</span>
            </button>
          </div>
          {pavilions.length > 0 && (
            <button className="park-directory-toggle" type="button" aria-expanded={showDirectory}
              aria-controls="park-pavilions" onClick={() => {
                setMenu(null);
                setOpenDirectory(!showDirectory);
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
          <span><img src={fairSymbol} alt="" />Uso FENASOJA</span>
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
        {scene && (
          <SceneBoundary fallback={fallback}>
            <Suspense fallback={<p className="park-message" role="status">Preparando o mapa…</p>}>
              <ParkScene
                {...scene}
                exterior={base}
                active={active}
                preparing={Boolean(preparing)}
                selected={active ? selected?.id ?? null : null}
                origin={origin.current}
                focusOrigin={focusOrigin}
                onEnter={enter}
                onExplore={shortcut}
                onSelect={onSelect}
                onReady={ready}
                onFailure={failure}
              />
            </Suspense>
          </SceneBoundary>
        )}
        {showMessage || denied ? (
          <div className="park-message" role="alert">
            <strong>{denied ? 'Publicação indisponível' : 'Não foi possível atualizar a consulta.'}</strong>
            <button onClick={retry}>Tentar novamente</button>
            {!list && <button onClick={() => route(area, true, false, { parkReturn: location.state?.parkReturn, parkOrigin: restoreFrom, parkCopy: entry })}>Ver lista</button>}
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
        ) : !scene || !active ? (
          <p className="park-message" role="status">
            Preparando {inside ? 'a planta' : 'o parque'}…
          </p>
        ) : null}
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
