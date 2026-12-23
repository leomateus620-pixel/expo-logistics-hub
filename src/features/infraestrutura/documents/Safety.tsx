import {
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Files,
  ShieldCheck,
  X,
} from "lucide-react";
import { Finder } from "../Finder";
import { Link } from "@/lib/app-router";
import { dateKey } from "../domain";
import { type Session, useRead, useScope } from "../scope";
import { PageHeader, Empty, Pager, Resource } from "../ui";
import Providers from "./Providers";
import { Matrix } from "./Matrix";
import { Inspections } from "./Inspections";
import { ProviderFront, FrontOption } from "./Requirements";
import { Templates } from "./Templates";
import {
  frontKey,
  scopeStatuses,
  type SafetyPage,
  type Pair,
} from "./safetyModel";
import "./safety.css";

const tabs = [
  { id: "fronts", label: "Frentes", icon: ShieldCheck },
  { id: "providers", label: "Prestadores", icon: Building2 },
  { id: "matrix", label: "Matrizes", icon: Files },
  { id: "inspections", label: "Inspeções", icon: ClipboardCheck },
] as const;
type Mode = (typeof tabs)[number]["id"];
const limit = 12;

// A one-use return point per live user, edition and set of rights. No files,
// opinions or inspection data are placed in the URL or browser storage.
type ReturnPoint = {
  filters: string;
  state: string;
  mode: Mode;
  q: string;
  date: string;
  selected: string;
  focused: boolean;
  offset: number;
  inspection?: string;
};
const returnPoints = new WeakMap<Session["park"], ReturnPoint>();

function moveFocus(
  e: KeyboardEvent<HTMLDivElement>,
  axis: "vertical" | "horizontal",
) {
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
  );
  const i = items.findIndex((x) => x === e.target);
  if (i < 0) return;
  const forward = axis === "vertical" ? "ArrowDown" : "ArrowRight";
  const back = axis === "vertical" ? "ArrowUp" : "ArrowLeft";
  const next =
    e.key === forward
      ? (i + 1) % items.length
      : e.key === back
        ? (i + items.length - 1) % items.length
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? items.length - 1
            : null;
  if (next === null) return;
  e.preventDefault();
  items[next].focus();
  if (axis === "horizontal" || !matchMedia("(max-width: 1150px)").matches)
    items[next].click();
}

function Fronts({
  page,
  selected,
  choose,
  focused,
  expand,
  offset,
  move,
  filtered,
  clear,
  onMatrix,
  onLeave,
}: {
  onLeave: (key: string) => void;
  page: SafetyPage;
  selected: string;
  choose: (id: string) => void;
  focused: boolean;
  expand: (v: boolean) => void;
  offset: number;
  move: (offset: number) => void;
  filtered: boolean;
  clear: () => void;
  onMatrix: (p: Pair) => void;
}) {
  const s = useScope();
  const detailId = useId();
  const list = useRef<HTMLDivElement>(null);
  // Keep the same company on screen when a review changes the server sort order.
  const [initial] = useState(() =>
    page.rows[0] ? frontKey(page.rows[0]) : "",
  );
  const selectedPair =
    page.rows.find((x) => frontKey(x) === (selected || initial)) ??
    page.rows[0];
  function focusDetail(value: boolean) {
    expand(value);
    requestAnimationFrame(() => {
      const target = value
        ? document.getElementById(detailId)
        : list.current?.querySelector<HTMLElement>("[aria-pressed=true]");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: value ? "start" : "nearest" });
    });
  }
  if (!selectedPair)
    return (
      <div className="if-safe-empty">
        {filtered || offset ? (
          <Empty
            title="Nenhum resultado neste filtro"
            action={
              <button type="button" onClick={clear}>
                Limpar filtros
              </button>
            }
          />
        ) : (
          <Empty
            title="Sem frentes cadastradas"
            action={
              <Link className="if-btn" to={s.href("obras")}>
                Ver obras
                <ChevronRight size={16} />
              </Link>
            }
          >
            As obras da edição aparecem aqui com seus prestadores.
          </Empty>
        )}
      </div>
    );
  return (
    <div
      className="if-safe-board"
      data-focused={focused}
      onKeyDown={(e) => {
        if (
          focused &&
          e.key === "Escape" &&
          e.currentTarget.contains(e.target as Node) &&
          !e.defaultPrevented
        )
          focusDetail(false);
      }}
    >
      <section className="if-safe-index">
        <header className="if-section">
          <h2>
            Empresas e frentes <span aria-live="polite">{page.total}</span>
          </h2>
          {filtered && (
            <button type="button" className="if-link" onClick={clear}>
              <X size={16} />
              Limpar filtros
            </button>
          )}
        </header>
        <div
          ref={list}
          className="if-safe-list"
          role="group"
          aria-label="Escolher frente"
          onKeyDown={(e) => moveFocus(e, "vertical")}
        >
          {page.rows.map((p) => (
            <FrontOption
              key={frontKey(p)}
              pair={p}
              active={p === selectedPair}
              detailId={detailId}
              onSelect={() => {
                choose(frontKey(p));
                if (matchMedia("(max-width: 1150px)").matches)
                  focusDetail(true);
              }}
            />
          ))}
        </div>
        <Pager offset={offset} limit={limit} total={page.total} set={move} />
      </section>
      <ProviderFront
        key={frontKey(selectedPair)}
        pair={selectedPair}
        date={page.date}
        reviewers={page.reviewers}
        id={detailId}
        focused={focused}
        onFocus={focusDetail}
        onMatrix={() => onMatrix(selectedPair)}
        onLeave={() => onLeave(frontKey(selectedPair))}
      />
    </div>
  );
}

function SafetyDesk() {
  const s = useScope(),
    f = s.filters;
  const filters = [f.setor, f.de, f.ate].join("/");
  const [saved] = useState(() => {
    const point = returnPoints.get(s.park);
    return point?.filters === filters &&
      !f.tipo &&
      !f.disciplina &&
      (!f.estado || f.estado === point.state)
      ? point
      : undefined;
  });
  useEffect(() => {
    returnPoints.delete(s.park);
  }, [s.park]);
  const [restoredState, setRestoredState] = useState(saved?.state ?? "");
  const [mode, select] = useState<Mode>(saved?.mode ?? "fronts");
  const [q, search] = useState(saved?.q ?? ""),
    [date, setDate] = useState(saved?.date ?? ""),
    [selected, choose] = useState(saved?.selected ?? ""),
    [focused, expand] = useState(saved?.focused ?? false);
  const [scope, setScope] =
    useState<Pick<Pair, "discipline_id" | "discipline" | "work">>();
  const [offsets, setOffsets] = useState({
    fronts: saved?.mode === "fronts" ? saved.offset : 0,
    matrix: 0,
    inspections: saved?.mode === "inspections" ? saved.offset : 0,
    providers: 0,
  });
  const offset = offsets[mode];
  function remember(key: string, inspection?: string) {
    returnPoints.set(s.park, {
      filters,
      state,
      mode,
      q,
      date,
      focused,
      selected: key,
      offset,
      inspection,
    });
  }
  const move = (n: number) => setOffsets((prev) => ({ ...prev, [mode]: n }));
  const deferred = useDeferredValue(q.trim());
  const state =
    f.estado && Object.hasOwn(scopeStatuses, f.estado)
      ? f.estado
      : restoredState;
  const work = f.tipo === "obra" ? f.id : undefined;
  const today = dateKey(new Date(s.serverAt));
  const day = date || f.ate || f.de || today;
  const filtered = !!(
    q ||
    state ||
    work ||
    f.disciplina ||
    f.setor ||
    f.de ||
    f.ate ||
    date
  );
  const rows = useRead<SafetyPage>(
    "safety",
    {
      sector: f.setor,
      discipline_id:
        mode === "matrix"
          ? (scope?.discipline_id ?? f.disciplina)
          : f.disciplina,
      work_id: work,
      date: day,
      ...(mode === "fronts"
        ? { state: state || undefined, q: deferred || undefined, limit, offset }
        : {
            limit: 1,
            [mode === "matrix" ? "sets_offset" : "inspections_offset"]: offset,
          }),
    },
    mode !== "providers",
  );
  const tabsRef = useRef<HTMLDivElement>(null);
  function navigate(id: Mode, p?: Pair) {
    setScope(
      p
        ? {
            discipline_id: p.discipline_id,
            discipline: p.discipline,
            work: p.work,
          }
        : undefined,
    );
    if (id === "matrix") setOffsets((prev) => ({ ...prev, matrix: 0 }));
    select(id);
    if (p || scope)
      requestAnimationFrame(() =>
        tabsRef.current
          ?.querySelector<HTMLButtonElement>("[aria-pressed=true]")
          ?.focus(),
      );
  }
  function reset() {
    expand(false);
    choose("");
    move(0);
  }
  function clear() {
    setRestoredState("");
    search("");
    setDate("");
    reset();
    s.update({
      estado: undefined,
      disciplina: undefined,
      tipo: undefined,
      id: undefined,
      setor: undefined,
      de: undefined,
      ate: undefined,
    });
  }
  return (
    <>
      <PageHeader
        title="Segurança do Trabalho"
        styleName="if-safe-head"
        search={
          mode === "fronts" && (
            <Finder
              label="Buscar empresa, obra ou setor"
              placeholder="Empresa, obra ou setor"
              compact="Buscar frente"
              value={q}
              shortcut
              limit={160}
              busy={rows.isFetching && !!q}
              onChange={(value) => {
                search(value);
                reset();
              }}
            />
          )
        }
      />
      <div className="if-safe-nav">
        <div
          className="if-safety-tabs"
          ref={tabsRef}
          role="group"
          aria-label="Segurança do Trabalho"
          onKeyDown={(e) => moveFocus(e, "horizontal")}
        >
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              aria-pressed={mode === id}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </div>
        {(mode === "fronts" || mode === "matrix") && (
          <div className="if-safe-tools">
            {mode === "fronts" && (
              <select
                aria-label="Situação documental"
                value={state}
                onChange={(e) => {
                  reset();
                  setRestoredState("");
                  s.update({ estado: e.target.value || undefined });
                }}
              >
                <option value="">Todas as situações</option>
                {Object.entries(scopeStatuses).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            )}
            <label className="if-safe-day">
              <span>
                <CalendarDays size={17} />
                Conferência
              </span>
              <input
                aria-label="Data da conferência"
                type="date"
                value={day}
                onChange={(e) => {
                  setDate(e.target.value);
                  move(0);
                }}
              />
            </label>
          </div>
        )}
      </div>
      {mode === "matrix" && scope && (
        <div className="if-inline if-safe-return">
          <button type="button" onClick={() => navigate("fronts")}>
            <ArrowLeft size={17} />
            Voltar à frente
          </button>
          <strong>{scope.work}</strong> <small>{scope.discipline}</small>
          <button
            className="if-link"
            type="button"
            onClick={() => navigate("matrix")}
          >
            Ver todas as matrizes
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {mode === "providers" ? (
        <Providers />
      ) : (
        <Resource query={rows}>
          {(page) => {
            if (mode === "fronts")
              return (
                <Fronts
                  {...{
                    page,
                    selected,
                    choose,
                    focused,
                    expand,
                    offset,
                    filtered,
                    clear,
                  }}
                  move={(n) => {
                    expand(false);
                    choose("");
                    move(n);
                  }}
                  onMatrix={(p) => navigate("matrix", p)}
                  onLeave={remember}
                />
              );
            const count =
              mode === "matrix" ? page.sets.length : page.inspections.length;
            return (
              <>
                {mode === "matrix" ? (
                  <>
                    <Matrix
                      page={page}
                      disciplineId={scope?.discipline_id ?? f.disciplina}
                    />
                    <Templates kind="risk" />
                  </>
                ) : (
                  <Inspections
                    items={page.inspections}
                    active={saved?.inspection}
                    onLeave={(id) => remember(selected, id)}
                  />
                )}
                {(offset > 0 || count === 100) && (
                  <nav className="if-pager" aria-label="Paginação">
                    <button
                      type="button"
                      disabled={!offset}
                      onClick={() => move(offset - 100)}
                    >
                      <ChevronLeft size={17} />
                      Anterior
                    </button>
                    <span>Página {1 + offset / 100}</span>
                    <button
                      type="button"
                      disabled={count < 100}
                      onClick={() => move(offset + 100)}
                    >
                      Próxima
                      <ChevronRight size={17} />
                    </button>
                  </nav>
                )}
              </>
            );
          }}
        </Resource>
      )}
    </>
  );
}
export default function Safety() {
  const s = useScope();
  if (s.can("safety"))
    return (
      <SafetyDesk
        key={[s.filters.setor, s.filters.de, s.filters.ate].join("/")}
      />
    );
  return (
    <>
      <PageHeader title="Segurança do Trabalho" />
      {s.can("office") ? (
        <Providers />
      ) : (
        <Empty
          title="Conferência restrita"
          action={
            <Link className="if-btn" to={s.href("obras")}>
              Ver obras
            </Link>
          }
        >
          Consulte a situação documental na ficha da obra.
        </Empty>
      )}
    </>
  );
}
