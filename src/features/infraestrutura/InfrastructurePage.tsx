import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, CloudOff, MapPinned, RefreshCcw } from "lucide-react";
import { Link, Navigate, useLocation } from "@/lib/app-router";
import { useAuth } from "@/hooks/useAuth";
import { useCurrentOrg } from "@/hooks/useCurrentOrg";
import { getCommissionModule } from "@/modules/commissions/commissionRegistry";
import { contexts, read, InfraError } from "./api";
import {
  address,
  base,
  idSchema,
  scopeTags,
  specialtyLabel,
  mapPath,
  parseFilters,
  stamp,
  time,
  type Scope,
  type ResponseData,
} from "./domain";
import { SessionContext, identity, useNetwork, volatile } from "./scope";
import { Empty, Failure, Loading } from "./ui";
import ScopeTools from "./ScopeTools";
import "./infra.css";

import { mapOrigin } from "./map/return";

import { ParkOutlet } from "./map/retention";

const Gallery = lazy(() => import("./Gallery"));
const Dashboard = lazy(() => import("./Dashboard"));
const Dispatch = lazy(() => import("./Dispatch"));
const Teams = lazy(() => import("./Teams"));
const Works = lazy(() => import("./works/Works"));
const Reports = lazy(() => import("./reports/Reports"));
const Materials = lazy(() => import("./stock/Materials"));
const Water = lazy(() => import("./network/Water"));
const Energy = lazy(() => import("./network/Energy"));
const Safety = lazy(() => import("./documents/Safety"));
const Letters = lazy(() => import("./documents/Letters"));
const Suppliers = lazy(() => import("./works/Suppliers"));

class ScreenBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <Empty
        title="Não foi possível abrir esta área"
        action={
          <button type="button" onClick={() => location.reload()}>
            <RefreshCcw size={18} />
            Recarregar
          </button>
        }
      >
        Confira a conexão e tente novamente.
      </Empty>
    ) : (
      this.props.children
    );
  }
}
const moduleInfo = getCommissionModule("infraestrutura")!;
const menus = moduleInfo.menus.filter((x) => x.group);
function route(
  section: string,
  parts: string[],
  tools: ReactNode,
  park: ReactNode,
) {
  const [inside, item] = parts;
  const id = parts.at(-1);
  if (
    parts.length &&
    (!idSchema.safeParse(id).success ||
      !(
        (parts.length === 1 &&
          ["obras", "demandas", "oficios"].includes(section)) ||
        (parts.length === 2 &&
          item &&
          ((section === "materiais" && inside === "emprestimos") ||
            (section === "energia" && inside === "declaracoes")))
      ))
  )
    return;
  switch (section) {
    case mapPath:
      return park;
    case "anexos":
      return <Gallery />;
    case "dashboard":
      return <Dashboard tools={tools} />;
    case "demandas":
      return <Dispatch id={id} />;
    case "equipes":
      return <Teams />;
    case "obras":
      return <Works id={id} />;
    case "avanco-fisico":
      return <Works progress />;
    case "seguranca-do-trabalho":
      return <Safety />;
    case "energia":
      return <Energy id={id} />;
    case "hidraulica":
      return <Water />;
    case "materiais":
      return <Materials id={id} />;
    case "relatorios":
      return <Reports />;
    case "oficios":
      return <Letters id={id} />;
    case "fornecedores":
      return <Suppliers />;
  }
}
function Workspace({
  org,
  user,
  active,
  choices,
  verify,
}: {
  org: string;
  user: string;
  active: Scope;
  choices: Scope[];
  verify: () => void;
}) {
  const client = useQueryClient(),
    online = useNetwork();
  const reports = useRef<import("./scope").Session["reports"]>({
    key: "",
    page: 1,
  });
  const letters = useRef<import("./scope").Session["letters"]>({});
  const park = useRef<import("./map/model").MapMemory>({});
  const { pathname, search, state } = useLocation();
  const path = pathname.replace(/\/+$/, "");
  const [section, ...parts] = path.split("/").slice(3);
  const shared = parseFilters(search);
  useEffect(() => {
    const origin = mapOrigin(pathname, parseFilters(search));
    if (origin && menus.some((item) => item.path === origin.menu))
      park.current.origin = origin;
  }, [pathname, search]);
  const key = identity({ ...active, user, org });
  const pulse = useQuery({
    ...volatile,
    queryKey: [...key, "revision"],
    queryFn: ({ signal }) => read<string[]>(active.id, "revision", {}, signal),
    refetchInterval: (q) => (online ? (q.state.error ? 8500 : 2200) : false),
    networkMode: "always",
    refetchOnReconnect: true,
  });
  const rev = pulse.data?.revision;
  const lost =
    pulse.error instanceof InfraError &&
    ["42501", "PGRST301", "PGRST302", "PGRST303"].includes(pulse.error.code);
  const changedRights =
    !!pulse.data && pulse.data.data.join() !== active.rights.join();
  const previous = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (lost || changedRights) {
      client.removeQueries({
        queryKey: identity({ ...active, user, org }),
        predicate: (q) => q.queryKey[5] !== "revision",
      });
      verify();
    }
  }, [lost, changedRights, client, verify, active, user, org]);
  useEffect(() => {
    if (rev == null) return;
    if (previous.current === undefined) {
      // The park can outlive this workspace. Reconcile its overlays if the
      // server changed during a trip through another commission.
      void client.invalidateQueries({
        queryKey: [...identity({ ...active, user, org }), "layers"],
        predicate: (q) => {
          const cached = q.state.data as ResponseData<unknown> | undefined;
          return !!cached && cached.revision < rev;
        },
      });
    } else if (previous.current !== rev) {
      void client.invalidateQueries({
        queryKey: identity({ ...active, user, org }),
        predicate: (q) =>
          ![
            "park",
            "atlas",
            "network_sheet",
            "base_revision",
            "revision",
            "food",
            "lot_search",
          ].includes(String(q.queryKey[5])),
      });
    }
    previous.current = rev;
  }, [active, org, user, client, rev]);
  if (lost || changedRights) return <Loading>Confirmando permissões…</Loading>;
  if (pulse.error && !pulse.data)
    return <Failure error={pulse.error} retry={pulse.refetch} />;
  if (!pulse.data) return <Loading />;
  // The outgoing wildcard can receive the next pathname for one render.
  // A return to Portal or a switch of commission must never be redirected here.
  if (
    !/^\/comissoes\/infraestrutura(?:-e-seguranca-do-trabalho)?(?:\/|$)/.test(
      path,
    )
  )
    return null;
  if (path === base || path === base + "-e-seguranca-do-trabalho")
    return <Navigate replace to={address("dashboard", shared)} />;
  const from = menus.find(
    (x) =>
      x.path ===
      (state?.infraOrigin ??
        (shared.origem === "mapa" ? mapPath : shared.origem)),
  );
  const label = from?.label ?? menus.find((x) => x.path === section)?.label;
  const clear = address([section, ...parts].join("/"), {
    ...shared,
    edicao: String(active.edition),
    de: undefined,
    ate: undefined,
    setor: undefined,
    especialidade: undefined,
    meus: undefined,
  });
  const stale = !online || !!pulse.error;
  function refresh() {
    verify();
    void client.invalidateQueries({ queryKey: key });
  }
  const filterCount = scopeTags(shared, section === "equipes");
  const tools = (
    <ScopeTools
      path={[section, ...parts].join("/")}
      count={filterCount}
      clear={clear}
    />
  );
  const element = route(
    section,
    parts,
    tools,
    <ParkOutlet scope={active.id} memory={park.current} />,
  );
  const isMap = section === mapPath && !!element;
  const inlineHeader =
    !!element &&
    !parts.length &&
    (section === "dashboard" || menus.some((menu) => menu.path === section));
  return (
    <SessionContext.Provider
      value={{
        ...active,
        org,
        user,
        choices,
        park: park.current,
        letters: letters.current,
        reports: reports.current,
        online,
        serverAt: pulse.data.server_at,
        mountRevision: pulse.data.mount_revision,
        tools,
        stale,
        refresh,
      }}
    >
      <div className={"infra " + (isMap ? "if-map-page" : "if-stack")}>
        {!isMap && (
          <>
            {!inlineHeader && (
              <div className="if-bar if-back-tools">
                {" "}
                {parts.length > 0 && element && (
                  <Link
                    className="if-text"
                    to={address(from?.path ?? section, {
                      ...shared,
                      origem: undefined,
                    })}
                  >
                    <ChevronLeft size={19} />
                    Voltar · {label}
                  </Link>
                )}
                {tools}
              </div>
            )}
            {filterCount > 0 && (
              <div className="if-inline if-active-filters">
                {[
                  shared.setor,
                  section === "equipes" &&
                    shared.especialidade &&
                    specialtyLabel(shared.especialidade),
                  section === "equipes" && shared.meus && "Meus turnos",
                  shared.de && "De " + stamp(shared.de),
                  shared.ate && "Até " + stamp(shared.ate),
                ]
                  .filter(Boolean)
                  .map((v, i) => (
                    <span className="if-chip" key={i}>
                      {v}
                    </span>
                  ))}
                <Link className="if-text" to={clear}>
                  Limpar filtros
                </Link>
              </div>
            )}
            {stale && (
              <div role="status" className="if-alert">
                <CloudOff size={22} />
                Última leitura às {time(pulse.data.server_at)}.{" "}
                {online
                  ? "Sincronização atrasada."
                  : "Sem rede. Guarde esta tela aberta."}
                <button
                  type="button"
                  className="if-icon"
                  onClick={refresh}
                  aria-label="Tentar sincronizar"
                >
                  <RefreshCcw size={18} />
                </button>
              </div>
            )}
          </>
        )}
        <ScreenBoundary key={pathname}>
          <Suspense fallback={<Loading />}>
            {element ?? (
              <Empty
                title="Destino não encontrado"
                action={
                  <Link to={base + "/dashboard"} className="if-btn">
                    <MapPinned size={18} />
                    Abrir painel
                  </Link>
                }
              >
                Confira o endereço ou escolha outra área no menu.
              </Empty>
            )}
          </Suspense>
        </ScreenBoundary>
      </div>
    </SessionContext.Provider>
  );
}
export default function InfrastructurePage() {
  const { orgId: org } = useCurrentOrg(),
    { user } = useAuth();
  const { search } = useLocation(),
    filters = parseFilters(search);
  const query = useQuery({
    ...volatile,
    queryKey: ["infra-scopes", user?.id, org],
    enabled: !!user && !!org,
    queryFn: ({ signal }) => contexts(org!, signal),
  });
  if (!user || !org || query.isPending) return <Loading />;
  if (
    !query.data ||
    (query.error &&
      !(query.error instanceof InfraError && query.error.code === "offline"))
  )
    return (
      <div className="infra">
        <Failure error={query.error} retry={query.refetch} />
      </div>
    );
  const active = filters.edicao
    ? query.data.find((v) => String(v.edition) === filters.edicao)
    : (query.data.find((v) => v.edition === 2028) ?? query.data[0]);
  if (!active)
    return (
      <div className="infra">
        <Empty
          title="Edição indisponível"
          action={
            <Link className="if-btn" to={base + "/dashboard"}>
              Abrir edição atual
            </Link>
          }
        >
          Confira sua organização e o acesso à comissão.
        </Empty>
      </div>
    );
  return (
    <Workspace
      key={[org, user.id, active.id, active.rights.join()].join("/")}
      org={org}
      user={user.id}
      active={active}
      choices={query.data}
      verify={query.refetch}
    />
  );
}
