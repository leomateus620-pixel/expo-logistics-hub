import { useState } from "react";
import {
  CalendarPlus,
  ArrowRight,
  CalendarDays,
  PlayCircle,
  Clock,
  HardHat,
  MapPin,
  PauseCircle,
  Search,
  UsersRound,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import {
  services,
  stamp,
  time,
  states,
  zone,
  type Option,
  type Shift,
  type Team,
  textLabel,
} from "./domain";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Finder } from "./Finder";
import { PageHeader, Action, Empty, Field, Fold, Resource } from "./ui";
import { useRead, useScope } from "./scope";

import { ServiceIcon } from "./TicketParts";
import { isCurrent, shiftProgress } from "./shift";
import "./teams.css";

const specialties = { all: "Multidisciplinar", ...services };
const norm = (q: string) =>
  q
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function TimeFields({ people }: { people: Option[] }) {
  const [q, search] = useState(""),
    [members, pick] = useState<string[]>([]);
  const match = people.filter((p) => norm(p.label).includes(norm(q.trim())));
  return (
    <>
      <Field label="Início do turno" type="datetime-local" name="starts_at" />
      <Field label="Fim do turno" type="datetime-local" name="ends_at" />
      <fieldset className="if-lines if-span">
        <legend>Equipe institucional</legend>
        <small>O responsável entra no turno automaticamente.</small>
        {people.length > 6 && (
          <label className="if-search">
            <Search size={17} />
            <input
              type="search"
              aria-label="Buscar integrante"
              placeholder="Buscar integrante"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        {members.map((id) => (
          <input type="hidden" key={id} value={id} name="members" />
        ))}
        <div className="if-people">
          {match.map((p) => (
            <label key={p.id} className="if-check">
              <input
                type="checkbox"
                checked={members.includes(p.id)}
                onChange={(e) =>
                  pick(
                    e.target.checked
                      ? [...members, p.id]
                      : members.filter((id) => id !== p.id),
                  )
                }
              />
              {p.label}
            </label>
          ))}
        </div>
        {!match.length && (
          <small>
            {people.length
              ? "Nenhum integrante encontrado."
              : "Sem pessoas disponíveis nesta comissão."}
          </small>
        )}
        {members.length > 0 && (
          <small role="status">
            {members.length}{" "}
            {members.length === 1
              ? "integrante selecionado"
              : "integrantes selecionados"}
          </small>
        )}
      </fieldset>
    </>
  );
}
function timing(data: Record<string, unknown>, form: HTMLFormElement) {
  if (String(data.ends_at) <= String(data.starts_at))
    throw Error("O turno precisa terminar depois do início.");
  return { ...data, people: new FormData(form).getAll("members") };
}
const stateOf = (t: Team, serverAt: string) =>
  t.busy || t.request_id
    ? "busy"
    : !t.available
      ? "paused"
      : t.shifts.some((x) => isCurrent(x, serverAt))
        ? "free"
        : "away";
const statuses = {
  busy: "Em serviço",
  free: "Livre",
  paused: "Em pausa",
  away: "Fora do turno",
};
function ShiftRow({ shift: x }: { shift: Shift }) {
  const s = useScope();
  return (
    <div className="if-row">
      <Clock size={18} />
      <div>
        <strong>
          {x.mine
            ? "Meu turno"
            : isCurrent(x, s.serverAt)
              ? "Turno atual"
              : "Turno"}
        </strong>
        <small>
          {stamp(x.starts_at)} – {stamp(x.ends_at)}
        </small>
        {x.people?.length > 0 && <span>{x.people.join(" · ")}</span>}
      </div>
    </div>
  );
}
const shortDay = (at: string) =>
  new Date(at).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: zone,
  });
function ShiftLine({ shift: x }: { shift: Shift }) {
  const { serverAt } = useScope(),
    live = isCurrent(x, serverAt);
  const upcoming = Date.parse(x.starts_at) > Date.parse(serverAt);
  const start = shortDay(x.starts_at),
    end = shortDay(x.ends_at);
  const label = live
    ? x.mine
      ? "Meu turno"
      : "Turno atual"
    : upcoming
      ? "Próximo turno"
      : "Último turno";
  const value = shiftProgress(x, serverAt);
  return (
    <div className="if-duty" data-live={live}>
      <div>
        <span>{label}</span>
        <span>
          {start}
          {start !== end && " – " + end}
        </span>
      </div>
      <div>
        <time dateTime={x.starts_at}>{time(x.starts_at)}</time>
        <progress
          aria-label={label + " · tempo decorrido"}
          max={100}
          value={value}
          aria-valuetext={Math.floor(value) + "% do turno"}
        />
        <time dateTime={x.ends_at}>{time(x.ends_at)}</time>
      </div>
    </div>
  );
}

function Assignment({ t }: { t: Team }) {
  const s = useScope();
  if (t.request_id && s.can("central", "technical", "field", "audit"))
    return (
      <Link
        className="if-duty-current"
        state={{ infraOrigin: "equipes" }}
        to={s.href("demandas/" + t.request_id)}
      >
        <MapPin size={19} />
        <div>
          <strong>
            {t.place || "Atendimento atual"}
            {t.sector && <span> · {t.sector}</span>}
          </strong>
          <span>
            {t.service ? services[t.service] : "Atendimento atual"}
            {t.protocol && " · " + t.protocol}
          </span>
        </div>
        <span>
          {t.request_state && states[t.request_state]} <ArrowRight size={16} />
        </span>
      </Link>
    );
  const state = stateOf(t, s.serverAt);
  if (state !== "free" || !s.can("central")) return null;
  return (
    <Link
      className="if-duty-next"
      to={s.href("demandas", {
        estado: "unassigned",
        servico: Object.hasOwn(services, t.specialty) ? t.specialty : undefined,
      })}
    >
      Consultar fila de atendimento <ArrowRight size={17} />
    </Link>
  );
}

function Card({
  t,
  people,
}: {
  t: Team;
  people: ReturnType<typeof useRead<Option[]>>;
}) {
  const s = useScope(),
    state = stateOf(t, s.serverAt);
  const current = t.shifts.find((x) => isCurrent(x, s.serverAt));
  const next = t.shifts
    .filter((x) => Date.parse(x.starts_at) > Date.parse(s.serverAt))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const featured = current ?? next ?? t.shifts[0],
    others = t.shifts.filter((x) => x.id !== featured?.id);
  const members =
    featured?.people?.filter(
      (name, i) =>
        name !== t.responsible || featured.people.indexOf(name) !== i,
    ) ?? [];
  return (
    <article className="if-crew" data-specialty={t.specialty}>
      <header>
        <div className="if-role">
          {Object.hasOwn(services, t.specialty) ? (
            <ServiceIcon
              service={t.specialty as keyof typeof services}
              size={23}
            />
          ) : (
            <HardHat size={23} />
          )}
        </div>
        <div>
          <h2>{t.name}</h2>
          <small>{textLabel(specialties, t.specialty)}</small>
        </div>
        <span className="if-crew-state" data-state={state}>
          {statuses[state]}
        </span>
      </header>
      <div className="if-duty-info">
        {featured ? (
          <ShiftLine shift={featured} />
        ) : (
          <span className="if-no-shift">
            <CalendarDays size={18} /> Sem turno definido
          </span>
        )}
        {t.responsible && (
          <div className="if-duty-people">
            <div>
              <small>Responsável</small>
              <strong>{t.responsible}</strong>
            </div>
            {members.length > 0 && (
              <div>
                <small>Integrantes</small>
                <span>{members.join(" · ")}</span>
              </div>
            )}
            {t.contractor && (
              <div>
                <small>Prestador</small>
                <span>{t.contractor}</span>
              </div>
            )}
          </div>
        )}
      </div>
      <Assignment t={t} />
      {others.length > 0 && (
        <Fold title={"Outros turnos · " + others.length} icon={Clock}>
          {others.map((x) => (
            <ShiftRow key={x.id} shift={x} />
          ))}
        </Fold>
      )}
      {s.can("coord") && (
        <footer>
          <Action
            title={t.available ? "Pausar equipe" : "Tornar disponível"}
            icon={t.available ? PauseCircle : PlayCircle}
            action="availability"
            params={{
              team_id: t.id,
              version: t.version,
              available: !t.available,
            }}
          >
            <strong>{t.name}</strong>
            {t.available && t.busy && (
              <p>A visita em andamento continua atribuída.</p>
            )}
          </Action>
          <Action
            title="Novo turno"
            icon={CalendarPlus}
            action="shift"
            params={{ team_id: t.id }}
            prepare={timing}
            disabled={!people.value}
          >
            <Resource query={people}>
              {(list) => <TimeFields people={list} />}
            </Resource>
          </Action>
        </footer>
      )}
    </article>
  );
}
export default function Teams() {
  const s = useScope(),
    manager = s.can("coord");
  const reduce = useReducedMotion();
  const teams = useRead<Team[]>("teams", {
      ...s.period,
      specialty: s.filters.especialidade,
      mine: s.filters.meus === "1" || undefined,
    }),
    people = useRead<Option[]>("people", {}, manager);
  const [status, filter] = useState("");
  const [q, find] = useState("");
  const term = norm(q.trim());
  return (
    <>
      <PageHeader
        title="Equipes de campo"
        styleName="if-crew-head"
        search={
          <Finder
            label="Buscar equipe, pessoa ou especialidade"
            placeholder="Equipe, pessoa ou especialidade"
            compact="Buscar equipe"
            value={q}
            onChange={find}
            shortcut
          />
        }
      >
        {manager && (
          <Action
            title="Nova equipe"
            action="team"
            icon={UsersRound}
            primary
            prepare={timing}
          >
            <Field name="name" label="Nome da equipe" />
            <Field
              name="specialty"
              label="Especialidade"
              options={specialties}
            />
            <Resource query={people}>
              {(list) => (
                <>
                  <Field
                    label="Responsável"
                    name="responsible"
                    options={list}
                  />
                  <Field name="contractor" label="Prestador externo" optional />
                  <TimeFields people={list} />
                </>
              )}
            </Resource>
          </Action>
        )}
      </PageHeader>
      <Resource query={teams}>
        {(rows) => {
          const results = term
            ? rows.filter((t) =>
                [
                  t.name,
                  t.responsible,
                  t.contractor,
                  t.place,
                  t.protocol,
                  textLabel(specialties, t.specialty),
                  ...t.shifts.flatMap((x) => x.people ?? []),
                ].some((value) => value && norm(value).includes(term)),
              )
            : rows;
          const visible = results.filter(
            (x) => !status || stateOf(x, s.serverAt) === status,
          );
          const tabs = Object.entries({
            "": "Todas",
            free: "Livres",
            busy: "Em serviço",
            paused: "Pausadas",
            away: "Fora do turno",
          }).map(([key, label]) => ({
            key,
            label,
            total: key
              ? results.filter((t) => stateOf(t, s.serverAt) === key).length
              : results.length,
          }));
          if (
            !rows.length &&
            (s.filters.especialidade ||
              s.filters.meus ||
              s.period.from ||
              s.period.to ||
              s.period.sector)
          )
            return (
              <Empty
                title="Nenhum resultado neste filtro"
                action={
                  <button
                    onClick={() => {
                      find("");
                      filter("");
                      s.update({
                        especialidade: undefined,
                        meus: undefined,
                        de: undefined,
                        ate: undefined,
                        setor: undefined,
                      });
                    }}
                  >
                    Limpar filtros
                  </button>
                }
              >
                Confira o setor e a escala do período.
              </Empty>
            );
          if (!rows.length)
            return (
              <Empty title="Nenhum turno cadastrado">
                {manager
                  ? "Use Nova equipe para iniciar a escala."
                  : "Consulte a central para confirmar sua escala."}
              </Empty>
            );
          return (
            <>
              <LayoutGroup id="shift-status">
                <div
                  className="if-team-tabs"
                  role="group"
                  aria-label="Filtrar equipes"
                >
                  {tabs.map(({ key, label, total }) => (
                    <button
                      key={key}
                      aria-pressed={key === status}
                      onClick={() => filter(key)}
                    >
                      {label} <b>{total}</b>
                      {key === status && (
                        <motion.span
                          aria-hidden
                          className="if-team-underline"
                          layoutId={reduce ? undefined : "status-line"}
                          transition={{
                            duration: 0.21,
                            ease: [0.2, 0.75, 0.35, 1],
                          }}
                        />
                      )}
                    </button>
                  ))}
                  <select
                    aria-label="Disponibilidade"
                    value={status}
                    onChange={(e) => filter(e.target.value)}
                  >
                    {tabs.map(({ key, label, total }) => (
                      <option key={key} value={key}>
                        {label} · {total}
                      </option>
                    ))}
                  </select>
                </div>
              </LayoutGroup>
              {visible.length ? (
                <div className="if-crews">
                  {visible.map((t) => (
                    <Card key={t.id} t={t} people={people} />
                  ))}
                </div>
              ) : (
                <Empty
                  title="Nenhum resultado neste filtro"
                  action={
                    <button
                      onClick={() => {
                        filter("");
                        find("");
                      }}
                    >
                      Limpar filtros
                    </button>
                  }
                />
              )}
            </>
          );
        }}
      </Resource>
    </>
  );
}
