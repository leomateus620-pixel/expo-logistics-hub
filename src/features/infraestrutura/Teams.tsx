import { useId, useState } from "react";
import {
  CalendarPlus,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  UserRoundPlus,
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
interface MemberOption extends Option {
  leadership: boolean;
}
const externalLead = "external";
function CrewFields({ team }: { team?: Team }) {
  const query = useRead<MemberOption[]>("crew_people");
  const labelId = useId();
  const [lead, selectLead] = useState(team?.responsible_id || "");
  return (
    <Resource query={query}>
      {(people) => {
        const manualLead = people.length === 0 || lead === externalLead;
        return (
          <>
            {!team && (
              <>
                {people.length > 0 && (
                  <label className="if-field">
                    <span id={labelId}>Responsável</span>
                    <select
                      required
                      name="lead_choice"
                      value={lead}
                      aria-labelledby={labelId}
                      onChange={(event) => selectLead(event.target.value)}
                    >
                      <option value="">Selecione</option>
                      <optgroup label="Comissão de Infraestrutura">
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                            {p.leadership ? " · Coordenação" : ""}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Apoio externo">
                        <option value={externalLead}>
                          Informar outro nome…
                        </option>
                      </optgroup>
                    </select>
                  </label>
                )}
                {manualLead && (
                  <Field
                    name="external_lead"
                    label="Responsável externo"
                    maxLength={120}
                    hint={
                      people.length === 0
                        ? "A comissão ainda não tem integrantes disponíveis para a escala."
                        : undefined
                    }
                  />
                )}
                <Field name="contractor" label="Empresa prestadora" optional />
              </>
            )}
            <TimeFields people={people} lead={lead} />
          </>
        );
      }}
    </Resource>
  );
}
function TimeFields({
  people,
  lead,
}: {
  people: MemberOption[];
  lead: string;
}) {
  const [q, search] = useState(""),
    [members, pick] = useState<string[]>([]);
  const eligible = people.filter((p) => p.id !== lead);
  const match = eligible.filter((p) => norm(p.label).includes(norm(q.trim())));
  return (
    <>
      <Field label="Início do turno" type="datetime-local" name="starts_at" />
      <Field label="Fim do turno" type="datetime-local" name="ends_at" />
      {eligible.length > 0 && (
        <fieldset className="if-lines if-span if-crew-members">
          <legend>Integrantes da Infraestrutura</legend>
          {eligible.length > 6 && (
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
          {eligible
            .filter((p) => members.includes(p.id))
            .map(({ id }) => (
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
                <span>
                  {p.label}
                  {p.leadership && <small>Coordenação</small>}
                </span>
              </label>
            ))}
          </div>
          {!match.length && <small>Nenhum integrante encontrado.</small>}
        </fieldset>
      )}
      <details className="if-fold if-span if-external-roster">
        <summary>
          <UserRoundPlus size={18} /> Incluir apoio externo
          <ChevronDown className="if-drop" size={18} />
        </summary>
        <div className="if-stack">
          <Field
            name="guest_names"
            type="textarea"
            label="Nomes do apoio externo"
            rows={3}
            maxLength={4840}
            optional
            hint="Um nome por linha. Os nomes ficam registrados neste turno."
          />
        </div>
      </details>
    </>
  );
}
function timing(data: Record<string, unknown>, form: HTMLFormElement) {
  if (!data.starts_at || !data.ends_at)
    throw Error("Informe o período do turno.");
  if (String(data.ends_at) <= String(data.starts_at))
    throw Error("O turno precisa terminar depois do início.");
  const { lead_choice, guest_names, ...fields } = data;
  delete fields.members;
  const guests = String(guest_names || "")
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean);
  if (guests.length > 40 || guests.some((name) => name.length > 120))
    throw Error(
      "Use até 40 nomes de apoio externo, com até 120 caracteres cada.",
    );
  return {
    ...fields,
    ...(lead_choice && lead_choice !== externalLead
      ? { responsible: lead_choice }
      : {}),
    people: new FormData(form).getAll("members"),
    external_people: guests,
  };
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
        {!!x.external_people?.length && (
          <span>Apoio externo · {x.external_people.join(" · ")}</span>
        )}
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

function Card({ t }: { t: Team }) {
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
              <small>
                {t.external_lead ? "Responsável externo" : "Responsável"}
              </small>
              <strong>{t.responsible}</strong>
            </div>
            {members.length > 0 && (
              <div>
                <small>Integrantes</small>
                <span>{members.join(" · ")}</span>
              </div>
            )}
            {!!featured?.external_people?.length && (
              <div>
                <small>Apoio externo</small>
                <span>{featured.external_people.join(" · ")}</span>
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
          >
            <CrewFields team={t} />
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
  });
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
            <CrewFields />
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
                  ...t.shifts.flatMap((x) => [
                    ...(x.people ?? []),
                    ...(x.external_people ?? []),
                  ]),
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
                    <Card key={t.id} t={t} />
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
