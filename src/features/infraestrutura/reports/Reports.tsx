import { lazy, Suspense, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  ChartColumn,
  ClipboardCheck,
  Download,
  FolderClock,
  GitCompareArrows,
  HardHat,
  Headset,
  Search,
  UsersRound,
  Zap,
} from "lucide-react";
import { Link, useLocation } from "@/lib/app-router";
import { Finder } from "../Finder";
import { Empty, Loading, PageHeader, Resource } from "../ui";
import { useScope, useRead } from "../scope";
import { services } from "../domain";
import {
  areas,
  detailKey,
  focusTrigger,
  label,
  library,
  route,
  searchText,
  sectionArea,
  visibleAreas,
  type Area,
  type Board,
  type Report,
  type Open,
  type Slice,
} from "./model";
import { initialPlan, type Plan } from "./series";
import {
  Controls,
  Materials,
  Networks,
  Service,
  Summary,
  Teams,
  Works,
} from "./Sections";
import { Details } from "./Details";
import { Panel } from "./Parts";
import { ExportDialog, type Request } from "./ExportDialog";
import "./reports.css";

const History = lazy(() => import("./History"));
const Compare = lazy(() => import("./ComparePanel"));
const icons = {
  resumo: ChartColumn,
  atendimento: Headset,
  equipes: UsersRound,
  obras: HardHat,
  materiais: Boxes,
  redes: Zap,
  controle: ClipboardCheck,
  comparar: GitCompareArrows,
};
function AreaPicker({ area, go }: { area: Area; go: (k: Area) => void }) {
  const s = useScope(),
    items = visibleAreas(s);
  return (
    <nav className="ir-areas" aria-label="Análises disponíveis">
      {items.map((k) => {
        const Icon = icons[k];
        return (
          <button
            type="button"
            key={k}
            onClick={() => go(k)}
            aria-current={area === k ? "page" : undefined}
          >
            <Icon size={16} />
            {areas[k]}
          </button>
        );
      })}
      <label>
        <ChartColumn size={17} />
        <select
          aria-label="Análise"
          value={area}
          onChange={(e) => go(e.target.value as Area)}
        >
          {items.map((k) => (
            <option key={k} value={k}>
              {areas[k]}
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
function Results({
  search,
  open,
  clear,
}: {
  search: string;
  open: Open;
  clear: () => void;
}) {
  const s = useScope(),
    hits = library(s).filter((x) =>
      searchText(label(x) + " " + areas[sectionArea(x.section)]).includes(
        searchText(search),
      ),
    );
  return (
    <Panel icon={Search} title={"Indicadores encontrados · " + hits.length}>
      {hits.length ? (
        <div className="ir-results">
          {hits.map(({ section, ...x }) => (
            <button
              type="button"
              key={section + x.subset}
              onClick={() => open(section, x)}
            >
              <span>
                {label({ section, ...x })}
                <small>{areas[sectionArea(section)]}</small>
              </span>
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      ) : (
        <Empty
          title="Nenhum indicador encontrado"
          action={
            <button type="button" onClick={clear}>
              Limpar busca
            </button>
          }
        >
          Tente “medidores”, “visitas” ou “obras”.
        </Empty>
      )}
    </Panel>
  );
}
function Surface({
  area,
  board,
  plan,
  change,
}: {
  area: Area;
  board: Board;
  plan: Plan;
  change: (p: Plan) => void;
}) {
  switch (area) {
    case "resumo":
      return <Summary {...board} />;
    case "atendimento":
      return <Service {...board} />;
    case "equipes":
      return <Teams {...board} plan={plan} change={change} />;
    case "obras":
      return <Works {...board} />;
    case "materiais":
      return <Materials {...board} />;
    case "redes":
      return <Networks {...board} />;
    case "controle":
      return <Controls {...board} />;
  }
}
function ReportsHome() {
  const s = useScope(),
    location = useLocation(),
    { area, detail, denied } = route(s, s.filters);
  const [search, set] = useState(""),
    [request, prepare] = useState<{ entry: string; value: Request }>(),
    [forecast, update] = useState<{ key: string; value: Plan }>();
  const choose = (value?: Request) =>
    prepare(value ? { entry: location.key, value } : undefined);
  const boardService =
    detail && location.state?.reportEntry
      ? location.state.reportService
      : s.filters.servico;
  const service =
    (area === "atendimento" || area === "equipes") &&
    typeof boardService === "string" &&
    Object.hasOwn(services, boardService)
      ? boardService
      : undefined;
  const filter = { ...s.period, service };
  const key = JSON.stringify(filter);
  const query = useRead<Report>(
    "report",
    filter,
    area !== "comparar" || !!detail,
  );
  const plan =
    forecast?.key === key
      ? forecast.value
      : query.value
        ? initialPlan(query.value)
        : undefined;
  function go(k: Area) {
    set("");
    s.navigate(
      s.href("relatorios", {
        estado: k === "resumo" ? undefined : k,
        servico: ["equipes", "atendimento"].includes(k)
          ? s.filters.servico
          : undefined,
      }),
    );
  }
  const open: Open = (section, opts = {}) => {
    s.reports.key = "";
    const x: Slice = { section, ...opts };
    s.navigate(
      s.href("relatorios", {
        estado: detailKey(area, x),
        causa: x.cause,
        servico: x.service || service,
      }),
      {
        state: {
          reportEntry: true,
          reportHour: x.hour,
          reportUnit: x.unit,
          reportTeam: x.team,
          reportService: service,
        },
      },
    );
  };
  const close = () => {
    s.reports.key = "";
    if (location.state?.reportEntry) s.navigate(-1);
    else
      s.navigate(s.href("relatorios", { estado: area, servico: service }), {
        replace: true,
      });
  };
  const extras = useMemo(() => {
    const info = location.state;
    const checked = (v: unknown, max: number) =>
      typeof v === "string" && v.length <= max ? v : undefined;
    return {
      hour: checked(info?.reportHour, 13),
      team: checked(info?.reportTeam, 120),
      unit: checked(info?.reportUnit, 24),
    };
  }, [location.state]);
  const readDetail = detail && {
    ...detail,
    ...extras,
    service: s.filters.servico as keyof typeof services | undefined,
  };
  const cleared = () => set("");
  return (
    <>
      <PageHeader
        title="Relatórios"
        styleName="ir-head"
        search={
          area !== "comparar" && (
            <Finder
              shortcut
              value={search}
              onChange={set}
              placeholder="Buscar indicador ou relatório"
              compact="Buscar indicador"
              label="Buscar indicador ou relatório"
            />
          )
        }
      >
        {s.can("cost") && (
          <Link
            className="if-btn ir-history"
            to={s.href("relatorios", { estado: "history" })}
            aria-label="Importar histórico"
          >
            <FolderClock size={17} />
            <span>Histórico</span>
          </Link>
        )}
        {area !== "comparar" && (
          <button
            type="button"
            className="if-primary"
            disabled={!query.value || !!query.error || s.stale}
            onClick={(e) => {
              focusTrigger(e);
              choose({ area });
            }}
            aria-label="Exportar relatório"
          >
            <Download size={17} />
            <span>Exportar</span>
          </button>
        )}
      </PageHeader>
      <div className="ir-workspace" onClickCapture={focusTrigger}>
        <AreaPicker area={area} go={go} />
        {denied && (
          <Empty
            title="Extrato indisponível para este perfil"
            action={
              <button type="button" onClick={() => go(area)}>
                Fechar
              </button>
            }
          />
        )}
        {area === "comparar" && !detail ? (
          <Suspense fallback={<Loading />}>
            <Compare
              onExport={(comparison) =>
                choose({ area: "comparar", comparison })
              }
            />
          </Suspense>
        ) : (
          <Resource query={query}>
            {(v) => (
              <>
                {search.trim() ? (
                  <Results search={search} open={open} clear={cleared} />
                ) : (
                  <div key={area} className="ir-stack ir-enter">
                    <Surface
                      key={key}
                      area={area}
                      board={{ v, go, open, at: query.data!.server_at }}
                      plan={plan!}
                      change={(value) => update({ key, value })}
                    />
                  </div>
                )}
                {readDetail && (
                  <Details
                    key={location.key}
                    x={readDetail}
                    filters={s.filters}
                    v={v}
                    period={filter}
                    close={close}
                    onExport={(slice) => choose({ area, slice })}
                  />
                )}
              </>
            )}
          </Resource>
        )}
      </div>
      {request && request.entry === location.key && (
        <ExportDialog
          request={request.value}
          close={() => choose(undefined)}
          filter={filter}
          plan={plan}
        />
      )}
    </>
  );
}
export default function Reports() {
  const s = useScope();
  if (s.filters.estado === "history" && s.can("cost"))
    return (
      <>
        <PageHeader
          title="Histórico da feira"
          styleName="ir-head ir-history-head"
        >
          <Link className="if-btn" to={s.href("relatorios")}>
            <ArrowLeft size={17} />
            Relatórios
          </Link>
        </PageHeader>
        <History />
      </>
    );
  return <ReportsHome />;
}
