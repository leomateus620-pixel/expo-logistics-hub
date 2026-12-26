import { roadPreparation } from "@/features/commercial-map/utils/territoryRoadPreparation";
import { preloadCommercialMapCanvas } from "@/features/commercial-map/utils/preloadCanvas";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  Camera,
  Droplets,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  DoorOpen,
  HardHat,
  Layers3,
  MapPin,
  Images,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Link, useLocation } from "@/lib/app-router";
import { useSheetBase } from "../network/networkSheetQuery";
import {
  UltraSession,
  createUltraSession,
} from "@/features/commercial-map/state/parkSession";
import {
  ParkStoreContext,
  createParkStore,
} from "@/features/commercial-map/state/useCommercialMapStore";
import { commercialPavilionSupportsInterior } from "@/features/commercial-map/utils/commercialPavilions";
import { resolveStrategicLandmarkKind } from "@/features/commercial-map/utils/landmarks";
import type { MapEntity } from "@/features/commercial-map/types";
import { read } from "../api";
import { useScope, useRead, identity, volatile } from "../scope";
import {
  number,
  period,
  type Filters,
  type Place,
  type Scope,
} from "../domain";
import {
  Action,
  Modal,
  Empty,
  Failure,
  Field,
  Loading,
  Pager,
  Resource,
} from "../ui";
import { NewWork } from "../works/Editor";
import { EvidenceList } from "../Gallery";
import { OpenRequest } from "../TicketParts";
import {
  physicalPresentation,
  anchor,
  frame,
  isTarget,
  inView,
  entryLayers,
  networkState,
  withNetwork,
  type NetworkHighlight,
  stage,
  type Stage,
  layers,
  match,
  objects,
  optionsFrom,
  pathPlacement,
  profiles,
  type Layer,
  type Located,
  type Draft,
  type ParkData,
  type Layers,
  type XZ,
} from "./model";
import { Drawing, ObjectInfo, SceneSettings } from "./Tools";
import { LayerChoice, Legend, NetworkSwitches, WorkList } from "./Controls";
import Scene from "./Scene";
import { parkReturn } from "./return";
import {
  emptyParkGrid,
  linkElectricalGrid,
  prepareElectricalGrid,
} from "./grid";
import { utilities } from "./utilities";
import type { Atlas, Linkage } from "./atlas";
import "./map.css";
type PanelName =
  | "works"
  | "layers"
  | "search"
  | "site"
  | "settings"
  | "entity"
  | "mark"
  | "group";
const none: Located[] = [];
const noLinks: Linkage[] = [];
const canEnter = (e: MapEntity) =>
  commercialPavilionSupportsInterior(e) ||
  ["fenasoja-headquarters", "livestock-pavilion", "mirante-pavilion"].includes(
    resolveStrategicLandmarkKind(e) ?? "",
  );
function EditionCompare({ select }: { select: (scope?: Scope) => void }) {
  const s = useScope();
  return (
    <Field
      name="edition"
      label="Comparar intervenções"
      optional
      options={s.choices
        .filter((x) => x.project_id === s.project_id && x.id !== s.id)
        .map((x) => ({ id: x.id, label: "Edição " + x.edition }))}
      placeholder="Só esta edição"
      onChange={(id) => select(s.choices.find((x) => x.id === id))}
    />
  );
}
interface Presence {
  active: boolean;
  warmWhenHidden: boolean;
}
function Viewer({
  base,
  reload,
  active,
  warmWhenHidden,
}: Presence & { base: ParkData; reload: () => void }) {
  const data = useMemo(() => physicalPresentation(base), [base]);
  const s = useScope(),
    memo = s.park;
  // Hidden routes have their own filters and targets. Keep the last map
  // selection without treating an unrelated menu URL as a map command.
  const previousFilters = useRef<Filters>({});
  const filters = active ? s.filters : previousFilters.current;
  useLayoutEffect(() => {
    if (active) previousFilters.current = filters;
  }, [active, filters]);
  const key = identity(s).join(":");
  const [store] = useState(() => {
    if (memo.revision !== data.revision) {
      memo.store = undefined;
      memo.pose = undefined;
    }
    memo.revision = data.revision;
    const store = memo.store ?? createParkStore(key);
    if (!memo.store) store.getState().activateScope(key, null);
    memo.store = store;
    return store;
  });
  const [ultra] = useState(createUltraSession);
  const useStore = store;
  const inside = useStore((x) => x.interiorEntityId);
  const [pose, setPose] = useState(memo.pose);
  const [limited, setLimited] = useState(false),
    [draft, setDraft] = useState<Draft>();
  const targetProfile =
    filters.tipo === "obra"
      ? "Obras"
      : filters.origem === "energia"
        ? "Elétrica"
        : filters.origem === "hidraulica"
          ? "Hidráulica"
          : undefined;
  const [profile, setProfile] = useState(
    targetProfile ?? memo.profile ?? "Montagem",
  );
  const [status, filter] = useState<Stage>();
  const [enabled, setEnabled] = useState<Layer[]>(() =>
    entryLayers(optionsFrom(key, profile), filters),
  );
  const neutralBase = profile === "Somente base" && !enabled.length;
  const activeProfile =
    profile === "Somente base" && !neutralBase ? undefined : profile;
  const [archive, showArchive] = useState(false);
  const [panel, setPanel] = useState<PanelName>();
  const [entityId, setEntity] = useState<string>();
  const [parent, setParent] = useState<
    "works" | "search" | "site" | "group" | "entity"
  >();
  const selectedRow = useRef<string | undefined>(undefined);
  const restore = useRef(false);
  const [workPage, setWorkPage] = useState(0);
  const [selected, select] = useState<Located>();
  const [group, setGroup] = useState<Located[]>([]);
  const [compare, setCompare] = useState<Scope>();
  const [search, setSearch] = useState(memo.query ?? ""),
    [page, go] = useState(0);
  const [notice, message] = useState("");
  const [large, grow] = useState(false);
  const panelRef = useRef<HTMLElement>(null),
    returnFocus = useRef<HTMLElement | null>(null);
  const [bounds, setBounds] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = canvas.current;
    if (!box) return;
    let scheduled = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(scheduled);
      scheduled = requestAnimationFrame(() => {
        const w = box.clientWidth,
          h = box.clientHeight;
        if (w && h)
          setBounds((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      });
    });
    observer.observe(box);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(scheduled);
    };
  }, []);
  const entities = useMemo(
    () => new Map(data.entities.map((e) => [e.id, e])),
    [data.entities],
  );
  const lots = useMemo(
    () => new Map(data.lots.map((l) => [l.entityId, l])),
    [data.lots],
  );
  const current = entityId ? entities.get(entityId) : undefined;
  const lot = current && lots.get(current.id);
  const existing = useRead<Place[]>(
    "locations",
    {},
    active &&
      panel === "entity" &&
      !!lot &&
      s.can("central", "technical", "coord"),
  );
  const registered = existing.value?.find((p) => p.lot_id === lot?.id);
  const inspectedWork =
    panel === "mark" && !selected?.fromEdition ? selected?.work_id : undefined;
  const workContext = filters.tipo === "obra";
  const q = useRead<Layers>("layers", {
    ...period(filters),
    focus_id: filters.id,
    mode: filters.modo,
    selected_work:
      filters.setor ||
      filters.modo ||
      filters.disciplina ||
      filters.de ||
      filters.ate ||
      filters.estado
        ? inspectedWork
        : undefined,
    discipline_id: filters.disciplina,
    ...(workContext
      ? { work_state: filters.estado }
      : { state: filters.tipo === "demanda" ? filters.estado : undefined }),
  });
  const revision = useSheetBase(s, false);
  const outdated = revision.data && revision.data.data !== data.revision;
  const otherRevision = useQuery({
    ...volatile,
    enabled: active && !!compare,
    queryKey: [...identity(s), "comparison", compare?.id],
    queryFn: ({ signal }) =>
      read<string>(compare!.id, "base_revision", {}, signal),
  });
  const comparable = !!compare && otherRevision.data?.data === data.revision;
  const other = useQuery({
    ...volatile,
    enabled: active && comparable,
    queryKey: [
      ...identity(s),
      "comparison-layers",
      compare?.id,
      period(filters),
    ],
    queryFn: ({ signal }) =>
      read<Layers>(compare!.id, "layers", period(filters), signal),
  });
  const primary = useRead<Atlas>("atlas", {
    drawing: "A0",
    base: data.revision,
  });
  const secondary = useRead<Atlas>("atlas", {
    drawing: "A2",
    base: data.revision,
  });
  const activeSheet =
    primary.value?.reference && primary.value.reference === data.reference
      ? primary.value
      : undefined;
  const technicalVisible =
    networkState(enabled, "electric") !== false ||
    networkState(enabled, "hydraulic") !== false ||
    enabled.includes("secondary");
  const links = q.value?.links ?? noLinks;
  const layout = useMemo(
    () =>
      activeSheet
        ? prepareElectricalGrid(activeSheet, data.entities)
        : undefined,
    [activeSheet, data.entities],
  );
  const grid = useMemo(
    () => (layout ? linkElectricalGrid(layout, links) : undefined),
    [layout, links],
  );
  const technical = useMemo(
    () => [
      ...(activeSheet ? utilities(activeSheet, grid, links, data.lots) : []),
      ...(secondary.value?.reference === data.reference
        ? utilities(secondary.value, undefined, links, data.lots)
        : []),
    ],
    [grid, activeSheet, secondary.value, data.lots, data.reference, links],
  );
  const located = useMemo(() => {
    const previous = comparable
      ? other.data
        ? objects(other.data.data)
            .filter((x) => !x.outdated && x.version && !x.request_id)
            .map((x) => ({ ...x, fromEdition: compare?.edition }))
        : []
      : [];
    const operational = q.value ? objects(q.value) : none;
    return [
      ...[...operational, ...previous].map((x) => anchor(x, entities)),
      ...technical,
    ];
  }, [q.value, entities, other.data, comparable, compare, technical]);
  const works = useMemo(() => {
    const groups = new Map<string, Located[]>();
    for (const m of located)
      if (m.work_id && !m.fromEdition)
        groups.set(m.work_id, [...(groups.get(m.work_id) ?? []), m]);
    return groups;
  }, [located]);
  const visible = useMemo(
    () =>
      located.flatMap((x) => {
        if (
          (outdated && x.technical) ||
          x.outdated ||
          !x.anchor ||
          (inside ? x.interior_id !== inside : !!x.interior_id) ||
          (x.layer === "works" &&
            status &&
            stage(x) !== status &&
            !(inspectedWork && x.work_id === inspectedWork && !x.fromEdition))
        )
          return [];
        const found = inView(x, enabled);
        return found ? [found] : [];
      }),
    [located, inside, enabled, status, outdated, inspectedWork],
  );
  const kind = filters.tipo,
    id = kind === "planta" ? filters.fonte : filters.id;
  const targetKey = useRef<string | undefined>(undefined);
  const { key: entry } = useLocation();
  const previousEntry = useRef<string | undefined>(undefined);
  const origin = filters.origem;
  const layer = filters.camada;
  useLayoutEffect(() => {
    if (!active || entry === previousEntry.current) return;
    previousEntry.current = entry;
    targetKey.current = undefined;
    if (!targetProfile && !layer) return;
    const name = targetProfile ?? memo.profile ?? "Montagem";
    setProfile(name);
    setEnabled(
      entryLayers(optionsFrom(key, name), {
        origem: origin,
        tipo: kind,
        camada: layer,
      }),
    );
    filter(undefined);
    if (!id) {
      setPanel(undefined);
      select(undefined);
      setGroup([]);
      setEntity(undefined);
    }
  }, [active, entry, targetProfile, origin, kind, layer, key, id, memo]);
  const show = (p: PanelName) => {
    if (!panel)
      returnFocus.current = document.activeElement as HTMLElement | null;
    setParent(undefined);
    setPanel(p);
    grow(false);
    go(0);
    setWorkPage(0);
  };
  const close = useCallback(() => {
    setPanel(undefined);
    setParent(undefined);
    select(undefined);
    setGroup([]);
    setEntity(undefined);
    setSearch("");
    memo.query = "";
    store.getState().clearLotInspection();
    returnFocus.current?.focus({ preventScroll: true });
  }, [store, memo]);
  function remember(list: NonNullable<typeof parent>, id: string) {
    selectedRow.current = id;
    setParent(list);
  }
  function returnToList() {
    if (!parent) return;
    restore.current = true;
    setPanel(parent);
    setParent(undefined);
    select(undefined);
    grow(false);
  }
  const locate = useCallback(
    (marks: Located[]) => {
      const positions = marks.flatMap((m) =>
        m.outdated ? [] : (m.path ?? (m.anchor ? [m.anchor] : [])),
      );
      if (!positions.length) {
        message("Localização a conferir. A ficha está disponível.");
        return;
      }
      message("");
      const interior = marks[0]?.interior_id;
      const scene = store.getState();
      if (interior && interior !== scene.interiorEntityId)
        scene.enterInterior(interior);
      if (!interior && scene.interiorEntityId) scene.exitInterior();
      const viewport = canvas.current;
      const w = viewport?.clientWidth || bounds.w,
        h = viewport?.clientHeight || bounds.h;
      const height =
        marks.length === 1 && marks[0].technical
          ? marks[0].altitude
          : undefined;
      setPose(
        frame(
          positions,
          { w, h, bottom: window.matchMedia("(max-width:767px)").matches },
          height,
        ),
      );
    },
    [store, bounds],
  );
  const pick = useCallback((marks: Located[]) => {
    if (!marks.length) return;
    if (marks.length > 1) {
      setParent(undefined);
      setGroup(marks);
    }
    select(marks[0]);
    setPanel(marks.length > 1 ? "group" : "mark");
    grow(false);
  }, []);
  const place = useCallback(
    (p: XZ) =>
      setDraft(
        (d) =>
          d && {
            ...d,
            path:
              d.shape === "point"
                ? pathPlacement([], p)
                : pathPlacement(d.path, p, d.edit),
            edit: undefined,
          },
      ),
    [],
  );
  const adjust = useCallback(
    (i: number) => setDraft((d) => d && { ...d, edit: i }),
    [],
  );
  const focusEntity = useCallback(
    (entity: MapEntity, move = true) => {
      const scene = store.getState();
      const parent = entity.parentEntityId
        ? entities.get(entity.parentEntityId)
        : null;
      if (
        move &&
        parent &&
        commercialPavilionSupportsInterior(parent) &&
        entity.metadata.pavilionModuleKey
      ) {
        if (scene.interiorEntityId !== parent.id)
          scene.enterInterior(parent.id);
        scene.setSelectedModuleId(String(entity.metadata.pavilionModuleKey));
      } else if (move) {
        if (scene.interiorEntityId && entity.id !== scene.interiorEntityId)
          scene.exitInterior();
        if (entity.geometry.coordinates.length)
          scene.setSelectedEntityId(entity.id);
        else if (parent) scene.setSelectedEntityId(parent.id);
      }
      setEntity(entity.id);
      setPanel("entity");
      grow(false);
    },
    [store, entities],
  );
  useEffect(() => {
    if (!active || !q.value || !id || targetKey.current === kind + String(id))
      return;
    if (
      (kind === "rede" || kind === "planta") &&
      (primary.isPending || secondary.isPending)
    )
      return;
    targetKey.current = kind + String(id);
    const targets = located.filter(
      (x) =>
        (kind === "planta"
          ? x.technical?.code === id
          : isTarget(x, { id, tipo: kind })) && !x.fromEdition,
    );
    if (targets.length) {
      setEnabled((previous) =>
        Array.from(new Set([...previous, ...targets.map((x) => x.layer)])),
      );
      locate(targets);
      pick([targets[0]]);
    } else if (entities.has(id)) focusEntity(entities.get(id)!);
    else {
      message(
        "Localização a conferir. Procure o objeto na busca ou revise os filtros.",
      );
      setPanel("search");
    }
  }, [
    active,
    entry,
    id,
    kind,
    located,
    q.value,
    entities,
    pick,
    locate,
    focusEntity,
    primary.isPending,
    secondary.isPending,
  ]);
  useEffect(
    () =>
      store.subscribe((next, prev) => {
        if (draft) return;
        if (
          next.selectedModuleId &&
          next.selectedModuleId !== prev.selectedModuleId
        ) {
          const e = data.entities.find(
            (x) =>
              x.metadata.pavilionModuleKey === next.selectedModuleId ||
              x.id === next.selectedModuleId,
          );
          if (e) focusEntity(e, false);
        } else if (
          next.selectedEntityId &&
          next.selectedEntityId !== prev.selectedEntityId &&
          !next.interiorEntityId
        ) {
          const e = entities.get(next.selectedEntityId);
          if (e) focusEntity(e, false);
        }
      }),
    [store, data, entities, draft, focusEntity],
  );
  useEffect(() => {
    if (!active || !panel) return;
    const el = panelRef.current;
    el?.scrollTo(0, 0);
    const item =
      restore.current &&
      Array.from(
        el?.querySelectorAll<HTMLElement>("[data-park-row]") ?? [],
      ).find((x) => x.dataset.parkRow === selectedRow.current);
    restore.current = false;
    if (item) {
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "nearest" });
    } else if (panel === "search" || panel === "site")
      el?.querySelector("input")?.focus({ preventScroll: true });
    else el?.focus({ preventScroll: true });
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[role=dialog]"))
        close();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [active, panel, close]);
  const lookup = useMemo(() => {
    if (panel !== "search" && panel !== "site") return [];
    const needle = match(search.trim());
    const list = [
      ...(panel === "site" ? none : located)
        .filter((m) => m.layer !== "legacy" || enabled.includes("legacy"))
        .map((m) => ({
          label: m.label,
          code: [
            m.sector,
            m.technical?.code,
            m.technical?.support,
            m.work_title,
            m.team,
          ]
            .filter(Boolean)
            .join(" · "),
          mark: m,
          entity: undefined,
        })),
      ...data.entities.map((e) => {
        const l = lots.get(e.id);
        return {
          label: e.name,
          code: [
            e.publicIdentifier,
            l?.displayName,
            l?.block ? "Quadra " + l.block : "",
            l?.lotNumber ? "Lote " + l.lotNumber : "",
          ]
            .filter(Boolean)
            .join(" · "),
          entity: e,
          mark: undefined,
        };
      }),
    ];
    const ranked = (x: (typeof list)[number]) => {
      const key = match(
        x.entity?.publicIdentifier ?? x.mark?.technical?.code ?? "",
      );
      if (key === needle) return 4;
      if (match(x.label) === needle) return 3;
      if (match(x.label).startsWith(needle)) return 2;
      return x.mark?.technical?.kind === "wire" ? 0 : 1;
    };
    return list
      .filter((x) => !needle || match(x.label + " " + x.code).includes(needle))
      .sort((a, b) => ranked(b) - ranked(a));
  }, [search, located, data, lots, panel, enabled]);
  const chosen =
    selected &&
    (located.find(
      (x) => x.id === selected.id && x.fromEdition === selected.fromEdition,
    ) ??
      (selected.work_id && !selected.fromEdition ? selected : undefined));
  const addToWork = (m: Located, section?: string) => {
    const name = m.work_title ?? m.label;
    setPanel(undefined);
    setDraft({
      shape: section ? "line" : "point",
      path: [],
      link: {
        id: m.work_id!,
        work_id: m.work_id,
        label: name,
        sector: m.sector,
        section_id: section,
        layer: "works",
      },
    });
  };
  function openWork(m: Located) {
    remember("works", m.id);
    const paths = works.get(m.work_id!) ?? [m];
    if (!enabled.includes("works")) saveEnabled([...enabled, "works"]);
    if (paths.some((t) => t.anchor)) locate(paths);
    pick([m]);
  }
  const editable =
    s.can("coord", "technical", "central") && !limited && !outdated;
  function edit(m?: Located) {
    setPanel(undefined);
    setDraft({
      path: m?.path ?? [],
      shape: m?.shape ?? "point",
      initial: m?.version ? m : undefined,
      link: m?.version ? undefined : m,
      entity: m ? undefined : current,
      lot: m ? undefined : lot,
    });
  }
  function saveEnabled(next: Layer[], name = profile) {
    if (name === "Somente base" && next.length) {
      name = "Montagem";
      setProfile(name);
    }
    setEnabled(next);
    try {
      localStorage.setItem(key + ":" + name, JSON.stringify(next));
    } catch {
      /* local preferences are optional */
    }
  }
  function toggleNetwork(network: NetworkHighlight) {
    const on = networkState(enabled, network) !== true;
    // Shortcuts temporarily highlight the selected networks. Personal layer
    // presets are only overwritten from the layer editor itself.
    setEnabled(withNetwork(enabled, network, on));
  }
  function changeProfile(name: string) {
    memo.profile = name;
    setProfile(name);
    setEnabled(optionsFrom(key, name));
    filter(undefined);
    if (name === "Somente base") {
      close();
    }
  }
  return (
    <UltraSession.Provider value={ultra}>
      <ParkStoreContext.Provider value={store}>
        <div
          ref={canvas}
          className={active ? "if-park" : "if-park-paused"}
          data-profile={activeProfile}
        >
          <Scene
            active={active}
            warmWhenHidden={warmWhenHidden}
            {...{
              data,
              grid: outdated ? emptyParkGrid : (grid ?? emptyParkGrid),
              selected: chosen?.id,
              memory: memo,
              store,
              pose,
              markers: visible,
              draft,
              pick,
              place,
              adjust,
              limited,
              onLimited: setLimited,
            }}
          />
          {active && (
            <>
              <div className="if-park-actions">
                <Link
                  className="if-btn if-icon"
                  data-origin={filters.origem}
                  title={
                    filters.origem ? "Voltar à origem" : "Voltar ao painel"
                  }
                  aria-label={
                    filters.origem ? "Voltar à origem" : "Voltar ao painel"
                  }
                  to={parkReturn(
                    { ...filters, edicao: String(s.edition) },
                    memo.origin,
                  )}
                >
                  <ArrowLeft size={20} />
                </Link>
                <button
                  className="if-find"
                  aria-label="Buscar no parque"
                  onClick={() => show("search")}
                >
                  <Search size={19} />
                  <span>Buscar no parque</span>
                </button>
                <NetworkSwitches enabled={enabled} toggle={toggleNetwork} />
                <button
                  className="if-layers-btn"
                  aria-label="Camadas"
                  title="Camadas"
                  aria-expanded={panel === "layers"}
                  onClick={() =>
                    panel === "layers" ? close() : show("layers")
                  }
                >
                  <Layers3 size={19} />
                  <span>Camadas</span>
                </button>
                <button
                  className="if-icon"
                  aria-label="Câmera e luz"
                  title="Câmera e luz"
                  onClick={() => show("settings")}
                >
                  <Camera size={20} />
                </button>
                {!draft && (
                  <button
                    className="if-map-works"
                    aria-expanded={panel === "works"}
                    onClick={() =>
                      panel === "works" ? close() : show("works")
                    }
                    aria-label="Obras no parque"
                  >
                    <HardHat size={19} />
                    <span>Obras</span>
                    {q.value && <b>{works.size}</b>}
                  </button>
                )}
                {!draft && (
                  <Modal
                    title="Anexos e evidências"
                    wide
                    open={archive}
                    onOpenChange={showArchive}
                    trigger={
                      <button
                        type="button"
                        className="if-map-archive"
                        aria-label="Anexos e evidências"
                        title="Anexos e evidências"
                        aria-expanded={archive}
                      >
                        <Images size={19} />
                        <span>Anexos</span>
                      </button>
                    }
                  >
                    <div className="if-stack if-map-archive-body">
                      <EvidenceList
                        onWork={(workId) => {
                          showArchive(false);
                          filter(undefined);
                          openWork(
                            works.get(workId)?.[0] ?? {
                              id: workId,
                              work_id: workId,
                              layer: "works",
                              sector: "",
                              label: "Obra",
                            },
                          );
                        }}
                        embedded
                        allow={s.can("central", "technical", "coord")}
                      />
                    </div>
                  </Modal>
                )}
                {editable && !draft && (
                  <button
                    className="if-primary if-pin"
                    aria-label="Marcar no mapa"
                    onClick={() => edit()}
                  >
                    <MapPin size={19} />
                    <span>Marcar no mapa</span>
                  </button>
                )}
              </div>
              {!draft && (
                <Legend
                  enabled={enabled}
                  items={visible}
                  open={() => show("layers")}
                />
              )}
              {inside && (
                <div className="if-interior" data-origin={filters.origem}>
                  <button
                    onClick={() => {
                      store.getState().exitInterior();
                      setPanel(undefined);
                    }}
                  >
                    <DoorOpen size={18} />
                    Sair do interior
                  </button>
                </div>
              )}
              {q.isPending && (
                <div className="if-map-alert">
                  <Loading>Consultando as camadas…</Loading>
                </div>
              )}
              {q.error && (
                <div className="if-map-alert">
                  <Failure error={q.error} retry={q.refetch} />
                </div>
              )}
              {!neutralBase &&
                (primary.error ||
                  (enabled.includes("secondary") && secondary.error)) && (
                  <div className="if-map-alert">
                    <Failure
                      error={primary.error || secondary.error}
                      retry={() => {
                        void primary.refetch();
                        if (enabled.includes("secondary"))
                          void secondary.refetch();
                      }}
                    />
                  </div>
                )}
              {technicalVisible &&
                !primary.error &&
                !activeSheet &&
                primary.value && (
                  <div className="if-map-alert" role="status">
                    <p>
                      {primary.value.reference
                        ? `Planta das redes na referência ${primary.value.reference}. O parque está na referência ${data.reference}.`
                        : `A planta das redes ainda não foi carregada para a referência ${data.reference}.`}
                    </p>
                    <button onClick={() => void primary.refetch()}>
                      <RefreshCw size={16} /> Consultar novamente
                    </button>
                  </div>
                )}
              {(notice || outdated || revision.error || s.stale) && (
                <div className="if-map-alert if-alert" role="status">
                  {outdated
                    ? "A base mudou. Revise os vínculos antes de sobrepor."
                    : revision.error || s.stale
                      ? "Sem sincronização. Confira a conexão."
                      : notice}
                  {outdated ? (
                    <button onClick={reload}>
                      <RefreshCw size={16} />
                      Atualizar base
                    </button>
                  ) : (
                    notice && (
                      <button
                        aria-label="Dispensar aviso"
                        onClick={() => message("")}
                      >
                        <X size={16} />
                      </button>
                    )
                  )}
                </div>
              )}
              {draft && (
                <Drawing
                  draft={draft}
                  setDraft={setDraft}
                  data={data}
                  interior={inside}
                  done={async (fid, layer) => {
                    setDraft(undefined);
                    saveEnabled(Array.from(new Set([...enabled, layer])));
                    const updated = await q.refetch(),
                      m = updated.data?.data.features.find((x) => x.id === fid);
                    if (m) pick([anchor(m, entities)]);
                  }}
                />
              )}
              {panel && !draft && (
                <aside
                  className="if-park-sheet"
                  data-large={large}
                  tabIndex={-1}
                  ref={panelRef}
                  aria-label="Ficha no mapa"
                >
                  <header className="if-section">
                    <div className="if-park-sheet-title">
                      {parent && (
                        <button
                          className="if-icon"
                          onClick={returnToList}
                          aria-label={
                            {
                              works: "Voltar às obras",
                              search: "Voltar à busca",
                              site: "Voltar aos locais",
                              group: "Voltar ao grupo",
                              entity: "Voltar ao local",
                            }[parent]
                          }
                        >
                          <ArrowLeft size={18} />
                        </button>
                      )}
                      <h2>
                        {
                          {
                            works: "Obras no parque",
                            layers: "Camadas",
                            settings: "Câmera e luz",
                            search: "Busca no parque",
                            site: "Local da obra",
                            mark: chosen?.work_id
                              ? "Obra no parque"
                              : "Ficha da operação",
                            entity: "Local no parque",
                            group: group.length + " pontos próximos",
                          }[panel]
                        }
                      </h2>
                    </div>
                    <div className="if-inline">
                      <button
                        className="if-enlarge"
                        aria-expanded={large}
                        onClick={() => grow(!large)}
                      >
                        {large ? (
                          <ChevronDown size={17} />
                        ) : (
                          <ChevronUp size={17} />
                        )}
                        {large ? "Recolher" : "Expandir"}
                      </button>
                      <button
                        className="if-icon"
                        aria-label="Fechar ficha"
                        onClick={close}
                      >
                        <X size={18} />
                      </button>
                    </div>
                  </header>
                  <div className="if-stack">
                    {panel === "works" && (
                      <WorkList
                        offset={workPage}
                        set={setWorkPage}
                        items={Array.from(works.values(), (g) => g[0])}
                        filter={status}
                        apply={(k) => {
                          filter(k);
                          if (!enabled.includes("works"))
                            saveEnabled([...enabled, "works"]);
                        }}
                        select={openWork}
                        create={
                          s.can("coord") && !outdated
                            ? () => {
                                setSearch("");
                                go(0);
                                setParent("works");
                                setPanel("site");
                              }
                            : undefined
                        }
                      />
                    )}
                    {panel === "settings" && <SceneSettings store={store} />}
                    {panel === "layers" && (
                      <>
                        <LayerChoice
                          profile={activeProfile}
                          enabled={enabled}
                          items={located}
                          change={changeProfile}
                          save={saveEnabled}
                        />
                        <EditionCompare select={setCompare} />
                        {otherRevision.error || other.error ? (
                          <Failure error={otherRevision.error ?? other.error} />
                        ) : compare && otherRevision.data && !comparable ? (
                          <p className="if-alert">
                            Plantas incompatíveis. Confira as revisões antes de
                            comparar.
                          </p>
                        ) : (
                          comparable && (
                            <p>
                              Traçados anteriores em violeta. Intervenções sem
                              vínculo atual ficam fora da sobreposição.
                            </p>
                          )
                        )}
                        <small>
                          Base {data.reference} · revisão {data.version} ·{" "}
                          {data.entities.length} entidades
                        </small>
                      </>
                    )}
                    {(panel === "search" || panel === "site") && (
                      <>
                        <input
                          aria-label={
                            panel === "site"
                              ? "Buscar local da execução"
                              : "Buscar por local, serviço ou patrimônio"
                          }
                          type="search"
                          value={search}
                          placeholder={
                            panel === "site"
                              ? "Estrutura, pavilhão, quadra ou lote…"
                              : "Protocolo, setor, pavilhão, lote…"
                          }
                          onChange={(e) => {
                            go(0);
                            memo.query = e.target.value;
                            setSearch(e.target.value);
                          }}
                        />
                        <p>{lookup.length} resultados</p>
                        {lookup.slice(page, page + 20).map((x) => (
                          <button
                            className="if-row"
                            key={
                              x.entity?.id ??
                              x.mark?.id + "-" + x.mark?.fromEdition
                            }
                            data-park-row={x.entity?.id ?? x.mark?.id}
                            onClick={() => {
                              remember(panel, x.entity?.id ?? x.mark!.id);
                              if (x.entity) focusEntity(x.entity);
                              if (x.mark) {
                                if (!enabled.includes(x.mark.layer))
                                  saveEnabled([...enabled, x.mark.layer]);
                                locate([x.mark]);
                                pick([x.mark]);
                              }
                            }}
                          >
                            <div>
                              <strong>{x.label}</strong>
                              <small>
                                {x.code}
                                {x.mark && !x.mark.anchor
                                  ? " · Localização a conferir"
                                  : ""}
                              </small>
                            </div>
                            <ChevronRight size={17} />
                          </button>
                        ))}
                        {!lookup.length && (
                          <button
                            onClick={() => {
                              setSearch("");
                              go(0);
                              memo.query = "";
                            }}
                          >
                            Limpar filtros
                          </button>
                        )}
                        <Pager
                          set={go}
                          offset={page}
                          limit={20}
                          total={lookup.length}
                        />
                      </>
                    )}
                    {panel === "group" &&
                      group.map((m) => (
                        <button
                          className="if-row"
                          key={m.id + "-" + m.fromEdition}
                          data-park-row={m.id}
                          onClick={() => {
                            remember("group", m.id);
                            pick([m]);
                          }}
                        >
                          <div>
                            <strong>{m.label}</strong>
                            <small>
                              {layers[m.layer][0]} · {m.sector}
                            </small>
                          </div>
                          <ChevronRight size={17} />
                        </button>
                      ))}
                    {panel === "mark" && chosen && (
                      <>
                        {chosen.work_id &&
                          (works.get(chosen.work_id)?.length ?? 0) > 1 && (
                            <div className="if-inline">
                              {works.get(chosen.work_id)?.map((m, i) => (
                                <button
                                  key={m.id}
                                  aria-pressed={m.id === chosen.id}
                                  onClick={() => {
                                    pick([m]);
                                    locate([m]);
                                  }}
                                >
                                  Trecho {i + 1}
                                </button>
                              ))}
                            </div>
                          )}
                        <ObjectInfo
                          mark={chosen}
                          edit={() => edit(chosen)}
                          limited={limited || !!outdated}
                          close={close}
                          locate={() =>
                            locate(
                              chosen.work_id
                                ? (works.get(chosen.work_id) ?? [chosen])
                                : [chosen],
                            )
                          }
                          add={(section) => addToWork(chosen, section)}
                        />
                      </>
                    )}
                    {panel === "mark" && !chosen && (
                      <p role="status">
                        Este item saiu da consulta. Refaça a busca para conferir
                        a posição.
                      </p>
                    )}
                    {panel === "entity" && current && (
                      <>
                        {lot ? (
                          <div className="if-parcel">
                            <div>
                              <MapPin size={18} />
                              <strong>
                                {lot.block
                                  ? "Quadra " + lot.block
                                  : current.name}
                              </strong>
                            </div>
                            <h2>
                              {lot.lotNumber != null
                                ? "Lote " + lot.lotNumber
                                : lot.displayName || current.name}
                            </h2>
                            <small>{current.publicIdentifier}</small>
                            {(lot.officialAreaSqm != null ||
                              lot.frontageMeters != null ||
                              lot.depthMeters != null) && (
                              <dl>
                                {lot.officialAreaSqm != null && (
                                  <div>
                                    <dt>Área oficial</dt>
                                    <dd>{number(lot.officialAreaSqm)} m²</dd>
                                  </div>
                                )}
                                {lot.frontageMeters != null && (
                                  <div>
                                    <dt>Frente</dt>
                                    <dd>{number(lot.frontageMeters)} m</dd>
                                  </div>
                                )}
                                {lot.depthMeters != null && (
                                  <div>
                                    <dt>Profundidade</dt>
                                    <dd>{number(lot.depthMeters)} m</dd>
                                  </div>
                                )}
                              </dl>
                            )}
                          </div>
                        ) : (
                          <div>
                            <small>{current.publicIdentifier}</small>
                            <h2>{current.name}</h2>
                          </div>
                        )}
                        <div className="if-inline">
                          {canEnter(current) &&
                            inside !== current.id &&
                            !limited && (
                              <button
                                className="if-primary"
                                onClick={() => {
                                  store.getState().enterInterior(current.id);
                                  setPanel(undefined);
                                }}
                              >
                                <DoorOpen size={17} />
                                Entrar na estrutura
                              </button>
                            )}
                          {editable && (
                            <button onClick={() => edit()}>
                              <MapPin size={17} />
                              Marcar aqui
                            </button>
                          )}
                          {s.can("technical") && lot && (
                            <Link
                              className="if-btn"
                              to={s.href("hidraulica", {
                                estado: "notices",
                                tipo: "lote",
                                id: lot.id,
                                origem: "mapa",
                              })}
                            >
                              <Droplets size={18} />
                              Ver interferências
                            </Link>
                          )}
                          {s.can("central") && lot && !registered && (
                            <Action
                              title="Registrar local"
                              action="location"
                              params={{ lot_id: lot.id }}
                              review="Conferi a identificação vigente deste local."
                            >
                              <Field
                                name="sector"
                                label="Setor"
                                value={filters.setor ?? lot.block}
                                wide
                              />
                            </Action>
                          )}
                          {registered && (
                            <>
                              <OpenRequest place={registered} />
                              <Link
                                className="if-btn"
                                to={s.href("energia", {
                                  tipo: "local",
                                  id: registered.id,
                                })}
                              >
                                Entradas e medidores
                              </Link>
                            </>
                          )}
                          {s.can("coord") && !outdated && (
                            <NewWork
                              key={current.id}
                              mapEntity={current.id}
                              openInitially={parent === "site"}
                              title="Criar obra aqui"
                              onCreated={(id) => {
                                if (!enabled.includes("works"))
                                  setEnabled([...enabled, "works"]);
                                filter(undefined);
                                remember("entity", id);
                                // Show the real receipt immediately. The overlay refresh and
                                // work query share this identity without moving the camera.
                                pick([
                                  anchor(
                                    {
                                      id,
                                      work_id: id,
                                      entity_id: current.id,
                                      label: current.name,
                                      sector: "",
                                      layer: "works",
                                    },
                                    entities,
                                  ),
                                ]);
                              }}
                            />
                          )}
                        </div>
                        {located
                          .filter(
                            (x) =>
                              x.layer !== "legacy" ||
                              enabled.includes("legacy"),
                          )
                          .filter(
                            (x) =>
                              x.entity_id === current.id ||
                              (lot && x.lot_id === lot.id) ||
                              (x.entity_id &&
                                entities.get(x.entity_id)?.parentEntityId ===
                                  current.id),
                          )
                          .map((x) => (
                            <button
                              key={x.id + "-" + x.fromEdition}
                              data-park-row={x.id}
                              className="if-row"
                              onClick={() => {
                                remember("entity", x.id);
                                pick([x]);
                              }}
                            >
                              {x.label}
                              <ArrowUpRight size={17} />
                            </button>
                          ))}
                      </>
                    )}
                  </div>
                </aside>
              )}
            </>
          )}
        </div>
      </ParkStoreContext.Provider>
    </UltraSession.Provider>
  );
}
export default function Park(presence: Presence) {
  const data = useRead<ParkData>("park");
  useEffect(() => {
    // Fetch the renderer alongside the authorized park, once per session.
    if (typeof WebGL2RenderingContext !== "undefined") {
      const release = roadPreparation.retain();
      void preloadCommercialMapCanvas({ recordStage: () => undefined }).catch(
        () => undefined,
      );
      return release;
    }
  }, []);
  return (
    <Resource query={data}>
      {(v) =>
        v.entities.length ? (
          <Viewer
            {...presence}
            key={v.revision}
            base={v}
            reload={data.refetch}
          />
        ) : (
          <Empty
            title="Planta indisponível"
            action={
              <button onClick={() => data.refetch()}>Tentar novamente</button>
            }
          />
        )
      }
    </Resource>
  );
}
