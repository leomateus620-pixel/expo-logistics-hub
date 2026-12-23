import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CloudOff,
  Expand,
  Flag,
  HardHat,
  Layers,
  ListChecks,
  MapPinned,
  Minimize,
  Radio,
  TriangleAlert,
  UsersRound,
} from "lucide-react";
import { FenasojaBrand } from "@/components/brand/FenasojaBrand";
import { supabase } from "@/integrations/supabase/client";
import { contexts, read, InfraError } from "./api";
import {
  services,
  states,
  time,
  elapsed,
  address,
  parseFilters,
  type Scope,
  type Ticket,
  type ResponseData,
} from "./domain";
import { workStates } from "./works/model";
import "./infra.css";

type XZ = [number, number];
type Physical = { type: string; rings: XZ[][] };
interface RoomRow extends Pick<
  Ticket,
  | "protocol"
  | "state"
  | "sector"
  | "team"
  | "entered_at"
  | "created_at"
  | "service"
  | "priority"
> {
  ordinal: number;
  anchor?: XZ;
  approximate: boolean;
}
interface Room {
  queue: RoomRow[];
  works: {
    sector: string;
    discipline: string;
    state: keyof typeof workStates;
  }[];
  waiting: number;
  working: number;
  total: number;
  oldest?: string;
  base?: string;
  plan?: Physical[] | null;
}
function pageSize() {
  const h = window.innerHeight,
    w = window.innerWidth;
  return Math.max(
    3,
    Math.min(
      10,
      Math.floor(
        (h - (w >= 1300 ? 370 : 350)) / (w >= 1600 ? 86 : w >= 900 ? 65 : 92),
      ),
    ),
  );
}

function useRoom(plan: boolean, offset: number, limit: number) {
  const [room, setRoom] = useState<ResponseData<Room>>(),
    [error, setError] = useState("");
  const [scope, setScope] = useState<Scope>();
  const { edicao, setor } = parseFilters(location.search);
  const physical = useRef<
    { context: string; rev: string; shapes: Physical[] } | undefined
  >(undefined);
  useEffect(() => {
    let cancelled = false,
      running = false,
      timer: number | undefined,
      expired: number | undefined,
      generation = 0;
    let selected: Scope | undefined,
      owner: string | undefined,
      version = -1,
      expires = 0;
    const controller = new AbortController();
    const clear = (message: string) => {
      generation++;
      selected = undefined;
      version = -1;
      physical.current = undefined;
      clearTimeout(expired);
      setRoom(undefined);
      setScope(undefined);
      setError(message);
    };
    const refresh = async () => {
      if (cancelled || running) return;
      running = true;
      const current = generation;
      const live = () => !cancelled && current === generation;
      try {
        if (!navigator.onLine) {
          if (live()) setError("Sem rede · dados defasados");
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!live()) return;
        if (!data.session)
          throw new InfraError("Entre no portal para abrir a TV.", "42501");
        const org = localStorage.getItem("fenasoja_org_id");
        if (!org)
          throw new InfraError("Selecione a organização no painel.", "42501");
        const nextOwner = org + "/" + data.session.user.id;
        if (owner && owner !== nextOwner) {
          owner = nextOwner;
          clear("Confirmando acesso…");
          return;
        }
        owner = nextOwner;
        if (data.session.expires_at && data.session.expires_at !== expires) {
          expires = data.session.expires_at;
          clearTimeout(expired);
          expired = window.setTimeout(
            () => {
              if (!cancelled) clear("Sessão expirada. Entre novamente.");
            },
            Math.max(0, expires * 1000 - Date.now()),
          );
        }
        if (!selected) {
          const choices = await contexts(org, controller.signal);
          if (!live()) return;
          selected = edicao
            ? choices.find((x) => String(x.edition) === edicao)
            : (choices.find((x) => x.edition === 2028) ?? choices[0]);
        }
        if (!selected)
          throw new InfraError("Edição indisponível neste acesso.", "42501");
        const rev = await read<string[]>(
          selected.id,
          "revision",
          {},
          controller.signal,
        );
        if (!live()) return;
        if (rev.data.join() !== selected.rights.join()) {
          clear("Confirmando permissões…");
          return;
        }
        if (rev.revision !== version) {
          const cached = physical.current;
          const result = await read<Room>(
            selected.id,
            "tv",
            {
              sector: setor,
              plan,
              offset,
              limit,
              base:
                plan && cached?.context === selected.id
                  ? cached.rev
                  : undefined,
            },
            controller.signal,
          );
          if (!live()) return;
          const { data: page } = result;
          if (plan && page.base && page.plan)
            physical.current = {
              context: selected.id,
              rev: page.base,
              shapes: page.plan,
            };
          if (
            plan &&
            !page.plan &&
            cached?.context === selected.id &&
            cached.rev === page.base
          )
            page.plan = cached.shapes;
          version = result.revision;
          setScope(selected);
          setRoom(result);
        } else
          setRoom((old) => (old ? { ...old, server_at: rev.server_at } : old));
        setError("");
      } catch (e) {
        if (live()) {
          if (
            e instanceof InfraError &&
            ["42501", "PT401", "PGRST301", "PGRST303"].includes(e.code)
          )
            clear(e.message);
          else setError("Conexão interrompida · dados defasados");
        }
      } finally {
        running = false;
        if (!cancelled) {
          clearTimeout(timer);
          timer = window.setTimeout(
            refresh,
            current === generation ? 2200 : 250,
          );
        }
      }
    };
    const session = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") {
        owner = undefined;
        clear(
          event === "SIGNED_OUT" ? "Sessão encerrada." : "Confirmando acesso…",
        );
      }
    });
    const offline = () => {
      generation++;
      setError("Sem rede · dados defasados");
    };
    const storage = (e: StorageEvent) => {
      if (!e.key || e.key === "fenasoja_org_id") {
        owner = undefined;
        clear("Confirmando organização…");
        void refresh();
      }
    };
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", visible);
    void refresh();
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
      clearTimeout(expired);
      session.data.subscription.unsubscribe();
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [edicao, setor, plan, offset, limit]);
  return { scope, error, room, edicao, setor };
}

// Projection of approved XZ rings from the same park. No business fields,
// site names, free-form hints, or screen coordinates enter the room contract.
function markers(rows: RoomRow[]) {
  const clusters: { index: number; point: XZ; urgent: boolean }[] = [];
  const references = new Map<number, number>();
  for (const row of rows) {
    if (!row.anchor) continue;
    const [x, z] = row.anchor;
    // Aggregate the display symbol only. Never infer a service location.
    let group = clusters.find(
      (c) => Math.hypot(c.point[0] - x, c.point[1] - z) < 7.8,
    );
    if (!group) {
      group = { index: clusters.length + 1, point: row.anchor, urgent: false };
      clusters.push(group);
    }
    if (row.priority > 0) group.urgent = true;
    references.set(row.ordinal, group.index);
  }
  return { clusters, references };
}
const Panorama = memo(function Panorama({
  plan,
  rows,
}: {
  plan?: Physical[] | null;
  rows: RoomRow[];
}) {
  const scene = useMemo(() => {
    if (!plan?.length) return;
    const all = plan.flatMap((shape) => shape.rings.flat());
    if (!all.length) return;
    const xs = all.map((v) => v[0]),
      zs = all.map((v) => v[1]);
    const left = Math.min(...xs) - 3,
      top = Math.min(...zs) - 3;
    return {
      view: [
        left,
        top,
        Math.max(...xs) + 3 - left,
        Math.max(...zs) + 3 - top,
      ].join(" "),
      areas: plan.map((shape, i) => (
        <path
          key={i}
          data-type={shape.type}
          fillRule="evenodd"
          d={shape.rings
            .map((ring) =>
              ring.length
                ? "M" + ring.map((p) => p.join(",")).join("L") + "Z"
                : "",
            )
            .join(" ")}
        />
      )),
    };
  }, [plan]);
  const { clusters } = markers(rows);
  if (!scene)
    return (
      <div className="if-room-empty">
        <MapPinned size={26} />
        Planta indisponível
      </div>
    );
  return (
    <figure className="if-room-map">
      <svg
        viewBox={scene.view}
        role="img"
        aria-label={
          "Planta do parque com " +
          clusters.length +
          " referências de atendimento"
        }
      >
        {scene.areas}
        {clusters.map(({ index, point: [x, z], urgent }) => {
          return (
            <g key={index} transform={"translate(" + x + "," + z + ")"}>
              <circle r={3.4} className={urgent ? "if-hot" : undefined} />
              <text x="0" y="1.1" textAnchor="middle">
                {index}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <Layers size={17} /> Pontos próximos ou na mesma estrutura aparecem
        juntos.
      </figcaption>
    </figure>
  );
});

export default function TV() {
  const [full, setFull] = useState(false),
    [map, setMap] = useState(false);
  const [offset, move] = useState(0),
    [limit, setLimit] = useState(pageSize);
  const [problem, setProblem] = useState("");
  const { room, error, scope, edicao, setor } = useRoom(map, offset, limit);
  const data = room?.data;
  useEffect(() => {
    const fullscreen = () => setFull(Boolean(document.fullscreenElement));
    const resize = () => setLimit(pageSize());
    document.addEventListener("fullscreenchange", fullscreen);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("fullscreenchange", fullscreen);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    if (data && offset && data.total <= offset)
      move(Math.max(0, offset - limit));
  }, [data, offset, limit]);
  const toggle = async () => {
    setProblem("");
    try {
      if (full) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setProblem("O navegador bloqueou a tela cheia.");
    }
  };
  const since = (s: string) =>
    room ? elapsed(s, room.server_at) + " min" : "—";
  const { references } = markers(data?.queue ?? []);
  return (
    <main className="infra if-tv if-stack">
      <header className="if-section if-room-head">
        <div className="if-inline">
          <FenasojaBrand compact tone="dark" />
          <span>
            Infraestrutura{" "}
            {scope && scope.edition !== 2028 && "· " + scope.edition}
          </span>
        </div>
        <div className="if-inline if-room-time" data-stale={!!error}>
          {error ? (
            <>
              <CloudOff size={21} />
              <b role="alert">{error}</b>
            </>
          ) : (
            <Radio size={21} />
          )}{" "}
          {room && (
            <time dateTime={room.server_at}>
              Atualizado às {time(room.server_at)}
            </time>
          )}
        </div>
        <div className="if-actions">
          {document.fullscreenEnabled && (
            <button onClick={toggle}>
              {full ? <Minimize size={18} /> : <Expand size={18} />}
              {full ? "Sair da tela cheia" : "Tela cheia"}
            </button>
          )}
          <a className="if-btn" href={address("dashboard", { edicao, setor })}>
            <ArrowLeft size={17} />
            Sair da TV
          </a>
        </div>
      </header>
      {problem && (
        <div className="if-alert" role="alert">
          <TriangleAlert size={19} />
          {problem}
        </div>
      )}
      {!room && !error && <p role="status">Confirmando acesso…</p>}
      {room && data && (
        <>
          <section className="if-section">
            <h1>{setor || "Atendimentos no parque"}</h1>
            <div role="group" aria-label="Visão da sala" className="if-tabs">
              <button
                type="button"
                aria-pressed={!map}
                onClick={() => setMap(false)}
              >
                <ListChecks size={19} />
                Fila
              </button>
              <button
                type="button"
                aria-pressed={map}
                onClick={() => setMap(true)}
              >
                <MapPinned size={19} />
                Panorama
              </button>
            </div>
          </section>
          <div className="if-room-kpis">
            <div>
              <span>
                <ListChecks size={19} />
                Em aberto
              </span>
              <strong>{data.total}</strong>
            </div>
            <div>
              <span>
                <UsersRound size={19} />
                Na fila
              </span>
              <strong>{data.waiting}</strong>
            </div>
            <div>
              <span>
                <Clock3 size={19} />
                Maior espera
              </span>
              <strong>{data.oldest ? since(data.oldest) : "—"}</strong>
            </div>
            <div>
              <span>
                <HardHat size={19} />
                Com equipe
              </span>
              <strong>{data.working}</strong>
            </div>
          </div>
          <div className={"if-room-body" + (map ? " if-room-panorama" : "")}>
            {map && <Panorama plan={data.plan} rows={data.queue} />}
            <section className="if-room-board" aria-label="Atendimentos">
              {!map && (
                <div className="if-room-key">
                  <span>Pedido</span>
                  <span>Setor</span>
                  <span>Serviço</span>
                  <span>Situação</span>
                  <span>Equipe</span>
                  <span>Espera na fila</span>
                </div>
              )}
              {data.queue.map((t) => {
                return (
                  <div
                    key={t.ordinal + "-" + t.protocol}
                    className="if-room-row"
                  >
                    <strong>
                      {map && <b>{references.get(t.ordinal) ?? "–"}</b>}
                      {t.priority > 0 && (
                        <Flag size={17} aria-label="Prioridade" />
                      )}{" "}
                      #{t.protocol}
                    </strong>
                    <span>{t.sector}</span>
                    <span>{services[t.service]}</span>
                    <span>{states[t.state]}</span>
                    <span>{t.team || "Sem equipe"}</span>
                    <strong>{t.entered_at ? since(t.entered_at) : "—"}</strong>
                  </div>
                );
              })}
              {!data.queue.length && (
                <p className="if-room-empty">Sem pedidos em aberto.</p>
              )}
            </section>
          </div>
          {data.total > limit && (
            <nav aria-label="Páginas da sala" className="if-pager">
              <button
                disabled={!offset}
                onClick={() => move(Math.max(0, offset - limit))}
              >
                <ChevronLeft size={19} />
                Anterior
              </button>
              <span>
                {offset + 1}–{Math.min(data.total, offset + limit)} de{" "}
                {data.total}
              </span>
              <button
                disabled={offset + limit >= data.total}
                onClick={() => move(offset + limit)}
              >
                Próxima
                <ChevronRight size={19} />
              </button>
            </nav>
          )}
          {data.works.length > 0 && (
            <section className="if-room-works">
              <h2>
                <TriangleAlert size={20} /> Frentes críticas
              </h2>
              {data.works.slice(0, 3).map((w, i) => (
                <p key={i}>
                  <strong>{w.sector}</strong> · {w.discipline} ·{" "}
                  {workStates[w.state]}
                </p>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
