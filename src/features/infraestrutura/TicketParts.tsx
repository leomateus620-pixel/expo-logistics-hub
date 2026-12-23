import { isCurrent } from "./shift";
import { useEffect, useState } from "react";
import {
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Droplets,
  Flag,
  HardHat,
  HelpCircle,
  MapPin,
  Phone,
  PlugZap,
  Plus,
  ShieldAlert,
  Truck,
  Users,
  Waves,
  Wrench,
  Zap,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import {
  channels,
  elapsed,
  mapPath,
  reasons,
  services,
  states,
  type Ticket,
  type TicketDetail,
  type Place,
  type Team,
  type Option,
  type Page,
} from "./domain";
import { useOperation, useRead, useScope } from "./scope";
import { Action, Empty, Failure, Field, Form, Modal, Resource } from "./ui";
import { prepareFile } from "./files";

export interface Board extends Page<Ticket> {
  counts: Record<string, number>;
  oldest?: string;
  services: { service: keyof typeof services; n: number; oldest: string }[];
  blocked: Partial<Record<keyof typeof reasons, number>>;
}
const serviceIcons = {
  energy: PlugZap,
  fault: Zap,
  water: Droplets,
  sewage: Waves,
  maintenance: Wrench,
  other: HelpCircle,
};
export function ServiceIcon({
  service,
  size = 20,
}: {
  service: keyof typeof serviceIcons;
  size?: number;
}) {
  const Icon = serviceIcons[service];
  return <Icon size={size} aria-hidden="true" />;
}
export function State({ ticket: t }: { ticket: Ticket }) {
  const urgent = t.state === "internal" || t.state === "refused";
  const finished = t.state === "done";
  const Icon = urgent
    ? ShieldAlert
    : finished
      ? Check
      : t.state === "assigned" || t.state === "working"
        ? HardHat
        : Clock;
  return (
    <span
      className="if-chip"
      data-tone={
        urgent
          ? "red"
          : finished
            ? "green"
            : ["received", "exhibitor"].includes(t.state)
              ? "amber"
              : ""
      }
    >
      <Icon size={15} />
      {states[t.state]}
    </span>
  );
}
export function TicketRow({
  ticket: t,
  onSelect,
  selected,
  from = "dashboard",
}: {
  ticket: Ticket;
  onSelect?: () => void;
  selected?: boolean;
  from?: string;
}) {
  const s = useScope();
  const body = (
    <>
      <span className="if-service" data-service={t.service} aria-hidden="true">
        <ServiceIcon service={t.service} size={21} />
      </span>
      <span className="if-ticket-home">
        <strong>
          {t.place}
          {t.entry_code ? " · " + t.entry_code : ""}
        </strong>
        <span className="if-ticket-service">{services[t.service]}</span>
        <small>
          {t.protocol} · {t.sector}
        </small>
        {t.team && (
          <small>
            <HardHat size={15} /> {t.team}
          </small>
        )}
        {t.priority > 0 && (
          <b className="if-priority">
            <Flag size={15} />
            {t.priority === 2 ? "Urgente" : "Prioridade"}
            {t.priority_reason && " · " + t.priority_reason}
          </b>
        )}
      </span>
      <span className="if-ticket-state">
        <State ticket={t} />
        {t.entered_at && (
          <small className="if-ticket-wait">
            <Clock size={14} /> {elapsed(t.entered_at, s.serverAt)} min
          </small>
        )}
        {t.repeat_count > 0 && (
          <small>
            <Phone size={14} /> +{t.repeat_count}
          </small>
        )}
      </span>
      <ChevronRight size={18} />
    </>
  );
  if (!s.can("central", "field", "technical", "audit"))
    return (
      <div className="if-row">
        <div>
          <strong>
            {t.protocol} · {t.sector}
          </strong>
          <small>{services[t.service]}</small>
        </div>
        <State ticket={t} />
      </div>
    );
  return onSelect ? (
    <button
      className="if-row if-ticket"
      data-selected={selected}
      aria-pressed={selected}
      type="button"
      onClick={onSelect}
    >
      {body}
    </button>
  ) : (
    <Link
      className="if-row if-ticket"
      to={s.href("demandas/" + t.id, s.filters)}
      state={{ infraOrigin: from }}
    >
      {body}
    </Link>
  );
}
// Keep the touched row under the pointer until the activation is delivered.
export function TicketQueue({
  rows,
  onPick,
  selected,
  render,
}: {
  render?: (t: Ticket, previous?: Ticket) => import("react").ReactNode;
  rows: Ticket[];
  onPick?: (id: string) => void;
  selected?: string;
}) {
  const [held, hold] = useState<Ticket[]>();
  useEffect(() => {
    if (!held) return;
    let frame: number;
    const release = () => {
      frame = requestAnimationFrame(() => hold(undefined));
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", release);
      cancelAnimationFrame(frame);
    };
  }, [held]);
  return (
    <div
      className="if-rows"
      onPointerDownCapture={() => hold(rows)}
      onClickCapture={() => hold(undefined)}
    >
      {(held ?? rows).map((t, index, list) =>
        render ? (
          render(t, list[index - 1])
        ) : (
          <TicketRow
            key={t.id}
            ticket={t}
            selected={selected === t.id}
            onSelect={onPick ? () => onPick(t.id) : undefined}
          />
        ),
      )}
    </div>
  );
}
export function OpenRequest({
  place,
  previous,
}: {
  place?: Place;
  previous?: string;
}) {
  const [open, setOpen] = useState(false),
    [service, setService] = useState("");
  const s = useScope(),
    locations = useRead<Place[]>("locations", {}, open);
  if (!s.can("central")) return null;
  return (
    <Modal
      title={previous ? "Novo pedido vinculado" : "Nova demanda"}
      wide
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setService("");
      }}
      trigger={
        <button type="button" className={previous ? "" : "if-primary"}>
          <Plus size={19} />
          {previous ? "Abrir pedido vinculado" : "Nova demanda"}
        </button>
      }
    >
      <Form
        action="open"
        params={{ parent_id: previous }}
        draftKey={"request." + (previous || place?.id || "new")}
        onDraft={(values) => setService(values.service ?? "")}
        submit="Registrar e conferir duplicidade"
        prepare={(d) => {
          const loc = locations.value?.find((x) => x.id === d.location_id);
          if (!loc && !d.location_hint)
            throw new Error(
              "Selecione o local ou informe a referência para triagem.",
            );
          if (!/^\d{10,15}$/.test(String(d.phone ?? "").replace(/\D/g, "")))
            throw new Error("Informe o WhatsApp com DDD.");
          return { ...d, location_hint: loc?.code || d.location_hint };
        }}
        after={(r) => {
          setOpen(false);
          setService("");
          s.navigate(s.href("demandas/" + r.id, s.filters));
        }}
      >
        <Field
          name="service"
          label="Serviço"
          options={services}
          onChange={setService}
        />
        <Field
          name="origin"
          label="Origem"
          options={Object.fromEntries(
            Object.entries(channels).filter(([k]) => k !== "public"),
          )}
          value="phone"
        />
        <h3 className="if-form-section">
          <MapPin size={18} />
          Local do atendimento
        </h3>
        {locations.error ? (
          <Failure error={locations.error} retry={locations.refetch} />
        ) : (
          <Field
            label="Local confirmado"
            name="location_id"
            options={
              locations.value?.map((l) => ({
                id: l.id,
                label: l.code + " · " + l.label,
              })) ?? []
            }
            value={place?.id}
            optional
            placeholder={
              locations.isPending ? "Carregando locais…" : "Conferir na triagem"
            }
            disabled={locations.isPending}
          />
        )}
        <Field
          label="Referência para triagem"
          name="location_hint"
          placeholder="Quadra, lote ou estande"
          optional
          maxLength={250}
        />
        <Field
          name="sector"
          label="Setor"
          optional
          value={place?.sector ?? s.filters.setor}
          maxLength={120}
          wide={service !== "energy"}
        />
        {service === "energy" && (
          <>
            <Field
              name="entry_code"
              label="Entrada elétrica"
              optional
              maxLength={70}
            />
            <div className="if-confirmations if-span">
              <Field
                name="ready"
                label="Estande pronto"
                type="checkbox"
                optional
              />
              <Field
                name="clear"
                label="Acesso livre"
                type="checkbox"
                optional
              />
              <Field
                name="different"
                type="checkbox"
                label="É outro problema"
                optional
              />
            </div>
          </>
        )}
        <h3 className="if-form-section">
          <Phone size={17} />
          Contato do solicitante
        </h3>
        <Field
          name="company"
          label="Empresa ou expositor"
          maxLength={200}
          autoComplete="off"
        />
        <Field
          name="contact"
          label="Nome de contato"
          maxLength={200}
          autoComplete="off"
        />
        <Field
          name="phone"
          label="WhatsApp com DDD"
          type="tel"
          autoComplete="off"
          maxLength={30}
        />
        <Field
          name="email"
          label="E-mail"
          type="email"
          autoComplete="off"
          maxLength={254}
        />
        <Field
          name="description"
          label="Descrição do atendimento"
          type="textarea"
          maxLength={1200}
          rows={2}
        />
      </Form>
    </Modal>
  );
}
function Visit({ ticket: t }: { ticket: TicketDetail }) {
  const scope = useScope();
  const [open, setOpen] = useState(false),
    [outcome, setOutcome] = useState("done");
  const people = useRead<Option[]>(
    "people",
    {},
    open && outcome === "internal",
  );
  const upload = useOperation(),
    [progress, setProgress] = useState(0);
  const [file, setFile] = useState<{ file: File; id?: string }>();
  const [causes, setCauses] = useState<Record<string, string>>({}),
    [replies, setReplies] = useState<Record<string, string>>({});
  const cause = causes[outcome] ?? "";
  const replyKey = outcome + ":" + cause;
  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) return;
    setCauses({});
    setReplies({});
    setOutcome("done");
    setFile(undefined);
    setProgress(0);
  }
  const obstacle: Record<string, string> = {
    access: "O acesso estava bloqueado.",
    cabling: "É necessário conferir o cabeamento.",
    not_ready: "O estande ainda estava em preparação.",
    absent: "Não encontramos o responsável.",
  };
  const suggestion =
    outcome === "exhibitor"
      ? (obstacle[cause] ? obstacle[cause] + " " : "") +
        "Quando resolver, toque em “Já está pronto” no acompanhamento para voltar à fila."
      : outcome === "internal"
        ? "A equipe está resolvendo uma pendência interna. Seu lugar na fila será preservado."
        : (t.service === "energy"
            ? "Ligação concluída."
            : "Serviço concluído.") +
          " Se precisar de ajuda, informe o protocolo " +
          t.protocol +
          ".";
  return (
    <Modal
      title={
        <>
          Registrar visita
          <small className="if-visit-reference">
            <MapPin size={15} aria-hidden /> <strong>{t.place}</strong> ·{" "}
            <span>{t.protocol}</span>
          </small>
        </>
      }
      trigger={
        <button className="if-primary">
          <ClipboardCheck size={18} />
          Registrar visita
        </button>
      }
      open={open}
      onOpenChange={changeOpen}
    >
      <Form
        action="finish"
        params={{ id: t.id, version: t.version, outcome }}
        className="if-visit"
        submit="Confirmar visita"
        after={() => {
          changeOpen(false);
          if (!scope.can("central", "technical", "audit"))
            scope.navigate(scope.href("dashboard"), { replace: true });
        }}
        review="Revisei o resultado e a mensagem para o solicitante."
        reviewKey={replyKey}
        prepare={async (data) => {
          if (!file && !data.no_photo_reason)
            throw new Error(
              "Anexe uma foto ou informe por que não foi possível fotografar.",
            );
          if (!file) return data;
          if (file.id) return { ...data, file_id: file.id };
          const result = await upload.run(
            "file",
            await prepareFile(
              file.file,
              "visit",
              "Visita · " + t.protocol,
              setProgress,
            ),
            { quiet: true },
          );
          if (!result)
            throw new Error(
              "Foto não confirmada. Mantenha o formulário aberto e tente novamente.",
            );
          setFile({ ...file, id: result.id });
          return { ...data, file_id: result.id };
        }}
      >
        <div
          className="if-stack if-choice-group"
          role="group"
          aria-label="Resultado da visita"
        >
          {Object.entries({
            done: "Serviço concluído",
            exhibitor: "Aguardando expositor",
            internal: "Aguardando Infraestrutura",
          }).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={outcome === key}
              onClick={() => setOutcome(key)}
            >
              {key === "done" ? (
                <Check size={18} />
              ) : key === "exhibitor" ? (
                <Truck size={18} />
              ) : (
                <HardHat size={18} />
              )}
              {label}
            </button>
          ))}
        </div>
        {outcome !== "done" && (
          <Field
            key={outcome}
            wide={outcome !== "internal"}
            label="Motivo"
            name="cause"
            options={Object.fromEntries(
              Object.entries(reasons).filter(([k]) =>
                (outcome === "internal"
                  ? ["technical", "material", "internal_access", "other"]
                  : ["access", "cabling", "not_ready", "absent", "other"]
                ).includes(k),
              ),
            )}
            value={cause}
            onChange={(value) =>
              setCauses((old) => ({ ...old, [outcome]: value }))
            }
          />
        )}
        {outcome === "internal" && (
          <Resource query={people}>
            {(list) => (
              <Field
                label="Responsável pela providência"
                name="owner"
                options={list}
              />
            )}
          </Resource>
        )}
        {outcome === "done" && (
          <>
            <Field name="materials" label="Materiais aplicados" optional />
            {t.service === "energy" && (
              <Field label="Medidor utilizado" name="meter_code" optional />
            )}
          </>
        )}
        <Field
          name="reason"
          label={
            outcome === "internal"
              ? "Providência interna"
              : "Observação interna"
          }
          optional={outcome !== "internal"}
          wide
        />
        <label className="if-field if-span">
          <span>
            <Camera size={18} /> Foto da visita
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              const f = e.target.files?.[0];
              setFile(f ? { file: f } : undefined);
              setProgress(0);
            }}
          />
        </label>
        {progress > 0 && progress < 100 && (
          <progress
            value={progress}
            max={100}
            aria-label="Compressão da foto"
          />
        )}
        {file && (file.id || upload.error) && (
          <small className="if-span">
            {file.id
              ? "Foto recebida. Falta confirmar a visita."
              : upload.error}
          </small>
        )}
        {!file && (
          <Field
            name="no_photo_reason"
            label="Se não fotografou, indique o motivo"
            wide
          />
        )}
        <Field
          key={replyKey}
          name="reply"
          hint="O WhatsApp incluirá local, horário da visita e protocolo."
          type="textarea"
          label="Resposta ao solicitante"
          value={replies[replyKey] ?? suggestion}
          onChange={(value) =>
            setReplies((old) => ({ ...old, [replyKey]: value }))
          }
          maxLength={800}
        />
      </Form>
    </Modal>
  );
}
export function Claim({
  ticket: t,
  compact = false,
}: {
  ticket: Ticket;
  compact?: boolean;
}) {
  const s = useScope(),
    coord = s.can("coord"),
    [selectTeam, setSelectTeam] = useState(false);
  const teams = useRead<Team[]>(
    "teams",
    {},
    selectTeam && s.can("central") && t.state === "queued",
  );
  const params = { id: t.id, version: t.version };
  const eligible =
    teams.value
      ?.filter(
        (team) =>
          team.available &&
          !team.busy &&
          !team.request_id &&
          (team.specialty === "all" ||
            team.specialty === t.service ||
            (team.specialty === "energy" && t.service === "fault")),
      )
      .flatMap((team) =>
        team.shifts
          .filter((turn) => isCurrent(turn, s.serverAt))
          .map((turn) => ({
            id: turn.id,
            label: team.name + " · " + team.responsible,
          })),
      ) ?? [];

  if (!s.can("central") || t.state !== "queued") return null;
  return (
    <Modal
      open={selectTeam}
      onOpenChange={setSelectTeam}
      title="Despachar equipe"
      trigger={
        <button type="button" className={compact ? "if-claim" : "if-primary"}>
          <HardHat size={18} />
          {compact ? "Despachar" : "Despachar equipe"}
        </button>
      }
    >
      <Resource query={teams}>
        {() =>
          !eligible.length ? (
            <Empty
              title="Nenhuma equipe elegível livre"
              action={
                <Link className="if-btn" to={s.href("equipes")}>
                  Conferir turnos
                </Link>
              }
            />
          ) : (
            <Form
              action="claim"
              params={params}
              submit="Confirmar despacho"
              after={() => setSelectTeam(false)}
            >
              <p>
                <strong>
                  {t.place}
                  {t.entry_code && " · " + t.entry_code}
                </strong>{" "}
                · {services[t.service]}
                <br />
                <small>
                  {t.protocol} · {t.sector}
                </small>
              </p>
              <Field
                name="shift_id"
                label="Equipe em turno"
                options={eligible}
                wide
              />
              {coord && (
                <Field
                  name="reason"
                  label="Justificativa para atendimento fora de ordem"
                  optional
                  wide
                />
              )}
            </Form>
          )
        }
      </Resource>
    </Modal>
  );
}
export function NextActions({ ticket: t }: { ticket: TicketDetail }) {
  const s = useScope(),
    central = s.can("central");
  const op = useOperation();
  const places = useRead<Place[]>(
    "locations",
    {},
    central && t.state === "received",
  );
  const params = { id: t.id, version: t.version };
  if (!central && !(s.can("field") && t.mine)) return null;
  return (
    <div className="if-stack">
      {t.state === "received" && central && (
        <>
          {!t.location_id && (
            <div className="if-alert">
              <MapPin size={18} />
              Local a conferir. Vincule o endereço correto antes de despachar.
            </div>
          )}
          <Action
            title={t.location_id ? "Revisar local" : "Confirmar local"}
            icon={MapPin}
            primary={!t.location_id}
            action="reconcile"
            params={params}
          >
            <Field
              name="location_id"
              label="Local"
              options={
                places.value?.map((x) => ({
                  id: x.id,
                  label: x.code + " · " + x.label,
                })) ?? []
              }
              value={t.location_id}
              wide
            />
            <Field
              name="entry_code"
              label="Entrada elétrica"
              optional
              value={t.entry_code}
              maxLength={70}
            />
            <Field label="Motivo da conferência" name="reason" />
            <Field
              type="checkbox"
              label="Confirmado como outra ocorrência"
              name="different"
              value={t.different}
              optional
            />
          </Action>
          {t.location_id ? (
            <Action
              title="Colocar na fila"
              icon={Users}
              primary
              action="queue"
              params={params}
              review="Confirmei o local, a prontidão e o acesso livre."
            >
              <p>
                {services[t.service]} · {t.place}
              </p>
              {!t.ready && (
                <p className="if-alert">
                  A prontidão não foi confirmada na abertura. Confira com o
                  solicitante antes de liberar.
                </p>
              )}
            </Action>
          ) : (
            <Link className="if-btn" to={s.href(mapPath)}>
              Localizar no mapa
            </Link>
          )}
        </>
      )}
      {t.state === "queued" && central && (
        <>
          <Claim ticket={t} />
        </>
      )}
      {t.state === "assigned" && (
        <button
          className="if-primary"
          disabled={op.pending}
          onClick={() => op.run("arrive", params, { quiet: true })}
        >
          <MapPin size={19} />
          Registrar chegada
        </button>
      )}
      {t.state === "working" && (
        <>
          {!t.visits.at(-1)?.started_at && (
            <button
              disabled={op.pending}
              onClick={() => op.run("start", params, { quiet: true })}
            >
              <Clock size={18} />
              Iniciar serviço
            </button>
          )}
          <Visit key={t.id} ticket={t} />
        </>
      )}
      {t.state === "exhibitor" && central && (
        <Action
          title="Já está pronto"
          action="ready"
          params={params}
          primary
          review="O solicitante confirmou que o impedimento foi resolvido."
        >
          <p>O pedido voltará ao fim da fila desta prioridade.</p>
        </Action>
      )}
      {t.state === "internal" && central && (
        <Action
          title="Retomar atendimento"
          primary
          action="resume"
          params={params}
          review="A providência da feira foi concluída."
        >
          <p>
            {t.visits.at(-1)?.remedy} · {t.visits.at(-1)?.owner}
          </p>
        </Action>
      )}
      {op.error && (
        <p role="alert" className="if-negative">
          {op.error}
        </p>
      )}
      <Link
        className="if-btn"
        to={s.href(mapPath, { tipo: "demanda", id: t.id })}
      >
        <MapPin size={18} />
        Como chegar no mapa
      </Link>
    </div>
  );
}
