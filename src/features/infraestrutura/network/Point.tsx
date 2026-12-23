import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Cable,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileCheck2,
  FileText,
  Gauge,
  History,
  MapPin,
  MapPinned,
  MessageCircle,
  ShieldOff,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import {
  fingerprint,
  keyMaterial,
  mapPath,
  privateURL,
  stamp,
  textLabel,
  type Page,
} from "../domain";
import {
  Action,
  Empty,
  Field,
  Fold,
  Form,
  Modal,
  PageHeader,
  Panel,
  Resource,
} from "../ui";
import { useRead, useScope } from "../scope";
import { EvidenceList } from "../Gallery";
import { Entries } from "./Entries";
import { power, loadStates } from "./load";
import type { Food, Point } from "./model";
import { countOf } from "./energyView";
export { DeclarationPage } from "./DeclarationPage";

function Invite({ point: p }: { point: Point }) {
  const [open, show] = useState(false),
    [url, keep] = useState(""),
    [failed, fail] = useState(""),
    key = useRef("");
  const [copied, setCopied] = useState(false);
  const { serverAt } = useScope();
  const active = p.invitations.some(
    (x) =>
      !x.declaration_id &&
      !x.revoked_at &&
      Date.parse(x.expires_at) > Date.parse(serverAt),
  );
  return (
    <Modal
      title="Solicitar declaração"
      trigger={
        <button className="if-primary">
          <FileText size={18} />
          Solicitar declaração
        </button>
      }
      open={open}
      onOpenChange={(v) => {
        show(v);
        if (!v) {
          keep("");
          key.current = "";
          setCopied(false);
          fail("");
        }
      }}
    >
      {url ? (
        <div className="if-stack">
          <p>
            <CheckCircle2 size={19} /> Convite preparado para {p.operator}.
          </p>
          <label className="if-field">
            <span>Link privado</span>
            <input
              readOnly
              value={url}
              type="text"
              onFocus={(e) => e.target.select()}
            />
          </label>
          <small>
            Copie para o canal conferido. O link só aparece nesta janela e não
            comprova envio.
          </small>
          <button
            className="if-primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                fail("");
              } catch {
                fail("Selecione o link e copie pelo menu do aparelho.");
              }
            }}
          >
            <Copy size={17} />
            {copied ? "Link copiado" : "Copiar link"}
          </button>
          {failed && <p role="alert">{failed}</p>}
          <button
            onClick={() => {
              show(false);
              keep("");
              key.current = "";
              setCopied(false);
            }}
          >
            Fechar
          </button>
        </div>
      ) : (
        <Form
          action="invite_load"
          submit="Gerar convite"
          params={{ point_id: p.id }}
          review="Conferi a empresa e o canal com o responsável pelo ponto."
          prepare={async (d) => {
            key.current ||= keyMaterial();
            return { ...d, fingerprint: await fingerprint(key.current) };
          }}
          after={() => keep(privateURL("declarar-carga", key.current))}
        >
          <p>
            <b>
              {p.code} · {p.operator}
            </b>
          </p>
          {active && (
            <p className="if-alert">
              O convite em aberto será revogado. Confira se há um rascunho em
              uso.
            </p>
          )}
          <Field
            name="reviewed_contact"
            label="Canal e destinatário conferidos"
            wide
          />
        </Form>
      )}
    </Modal>
  );
}
function InviteHistory({ point: p }: { point: Point }) {
  const { serverAt } = useScope();
  return (
    <Fold title={"Convites · " + p.invitations.length} icon={History}>
      {p.invitations.map((i) => {
        const latest = i.events[0],
          disabled =
            !!i.declaration_id ||
            !!i.revoked_at ||
            Date.parse(i.expires_at) <= Date.parse(serverAt);
        const lastReminder = i.events.find((v) => v.action === "reminder");
        const next = lastReminder ? Date.parse(lastReminder.at) + 86400000 : 0;
        const sent = i.events.some((x) => x.action === "manual");
        return (
          <div key={i.id} className="if-net-row">
            <b>
              {i.revoked_at
                ? "Revogado"
                : i.declaration_id
                  ? "Respondido"
                  : disabled
                    ? "Vencido"
                    : textLabel(loadStates, latest?.action)}
            </b>
            <small>
              {i.reviewed_contact} · Válido até {stamp(i.expires_at)}
            </small>
            {i.events.map((v, index) => (
              <p key={index}>
                {stamp(v.at)} · {textLabel(loadStates, v.action)} {v.reason}
              </p>
            ))}
            {p.current && !disabled && next > Date.parse(serverAt) && (
              <small>
                Próximo lembrete a partir de{" "}
                {stamp(new Date(next).toISOString())}.
              </small>
            )}
            {p.current && !disabled && next <= Date.parse(serverAt) && (
              <div className="if-inline">
                <Action
                  title={
                    sent ? "Registrar lembrete" : "Registrar compartilhamento"
                  }
                  icon={MessageCircle}
                  action="load_event"
                  params={{
                    id: i.id,
                    point_id: p.id,
                    event: sent ? "reminder" : "manual",
                  }}
                >
                  <Field name="reason" label="Canal e registro manual" wide />
                  <small className="if-span">
                    O registro manual não confirma entrega nem leitura.
                  </small>
                </Action>
              </div>
            )}
            {!i.revoked_at && (
              <div className="if-inline">
                <Action
                  title="Revogar convite"
                  icon={ShieldOff}
                  action="load_event"
                  params={{ id: i.id, point_id: p.id, event: "revoked" }}
                  review="Confirmo o bloqueio do acesso por este convite."
                >
                  <Field name="reason" label="Justificativa" wide />
                </Action>
              </div>
            )}
          </div>
        );
      })}
    </Fold>
  );
}
function MapLink({ point: p }: { point: Point }) {
  const s = useScope();
  const food = useRead<Page<Food>>(
    "food",
    { id: p.lot_id, limit: 1 },
    !!p.lot_id && p.current,
  );
  if (!p.current || !p.entity_id) return null;
  if (p.lot_id && food.error)
    return (
      <button type="button" onClick={() => food.refetch()}>
        Rever localização
      </button>
    );
  if (p.lot_id && !food.value) return null;
  const place = food.value?.rows[0];
  if (place?.anchor === "unlocated")
    return (
      <span className="if-e-status" data-tone="waiting">
        <MapPin size={15} />
        Localização a conferir
      </span>
    );
  return (
    <Link
      className="if-btn"
      to={s.href(mapPath, {
        tipo: "ponto",
        id: place?.id ?? p.location_id,
        origem: "energia",
        estado: s.filters.estado,
      })}
    >
      <MapPinned size={17} />
      {place?.anchor === "structure"
        ? "Mapa da estrutura"
        : "Localizar no mapa"}
    </Link>
  );
}
function Version({
  point: p,
  item: d,
}: {
  point: Point;
  item: Point["declarations"][number];
}) {
  const s = useScope();
  return (
    <Link
      className="if-e-version"
      to={s.href("energia/declaracoes/" + d.id, {
        tipo: "ponto",
        id: p.id,
        origem: "energia",
        estado: s.filters.estado,
      })}
    >
      <span className="if-e-symbol">
        <FileCheck2 size={20} />
      </span>
      <div>
        <strong>{power(d.watts)}</strong>
        <small>
          Versão {d.version} · {stamp(d.at)}
        </small>
        <span
          className="if-e-status"
          data-tone={
            d.partial || !d.accepted
              ? "waiting"
              : d.review === "accepted"
                ? "ok"
                : d.review === "rectify"
                  ? "attention"
                  : "active"
          }
        >
          {d.partial
            ? "Incompleta"
            : textLabel(
                loadStates,
                d.review ?? (d.accepted ? "submitted" : "draft"),
              )}
        </span>
      </div>
      <span>
        Abrir declaração
        <ArrowRight size={16} />
      </span>
    </Link>
  );
}
function Preparation({ point: p }: { point: Point }) {
  const entries = p.entries,
    needed = entries.filter((e) => e.requires_meter);
  const installed = needed.filter((e) =>
    e.meters.some((m) => m.installed_at && !m.released_at),
  );
  const reserved = needed.filter((e) =>
    e.meters.some((m) => !m.installed_at && !m.released_at),
  );
  return (
    <Panel title="Preparação" icon={Gauge}>
      <dl className="if-e-values">
        <div>
          <dt>Entradas</dt>
          <dd>{entries.length}</dd>
        </div>
        <div>
          <dt>Aprovadas</dt>
          <dd>{entries.filter((e) => e.approved_at).length}</dd>
        </div>
        <div>
          <dt>Reservados</dt>
          <dd>{reserved.length}</dd>
        </div>
        <div>
          <dt>Instalados</dt>
          <dd>{installed.length}</dd>
        </div>
      </dl>
      {p.default_metering && (
        <small>Medição obrigatória por padrão nos pontos externos.</small>
      )}
      {!entries.length ? (
        <p className="if-alert">
          <Cable size={18} />
          Aguardando planejamento de entradas.
        </p>
      ) : needed.length > installed.length ? (
        <p className="if-alert">
          <Gauge size={18} />
          {countOf(
            needed.length - installed.length,
            "medidor por instalar",
            "medidores por instalar",
          )}
        </p>
      ) : (
        <p className="if-e-done">
          <CheckCircle2 size={17} />
          {needed.length ? "Instalações registradas" : "Dispensa registrada"}
        </p>
      )}
    </Panel>
  );
}
export function PointPage({
  id,
  location,
}: {
  id?: string;
  location?: string;
}) {
  const s = useScope(),
    site = useRead<Point | null>("point", { id, location_id: location }),
    tech = s.can("technical");
  const back = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    back.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const fromMap = s.filters.origem === "mapa";
  const target = s.filters.origem === "demandas" ? "demandas" : "energia";
  const p = site.value;
  return (
    <>
      <PageHeader
        title={p?.place || "Ponto de atendimento"}
        styleName="if-e-detail-head"
      >
        {p && <MapLink point={p} />}
      </PageHeader>
      <div className="if-e-crumbs">
        <Link
          ref={back}
          className="if-text"
          to={
            fromMap
              ? s.href(mapPath, {
                  tipo: "local",
                  id: location ?? p?.location_id,
                })
              : s.href(target, { estado: s.filters.estado })
          }
        >
          <ArrowLeft size={17} />
          {fromMap
            ? "Voltar ao mapa"
            : target === "demandas"
              ? "Voltar às demandas"
              : "Voltar aos pontos"}
        </Link>
        {p && (
          <>
            <span>{p.code}</span>
            <small>
              <MapPin size={15} /> {p.sector} ·{" "}
              {p.external ? "Externo" : "Interno"}
            </small>
            <small>
              <UserRound size={15} /> {p.operator}
            </small>
          </>
        )}
      </div>
      <Resource query={site}>
        {(p) =>
          p ? (
            <div className="if-split if-e-details">
              <div className="if-stack">
                {!p.current && (
                  <p className="if-alert">
                    <TriangleAlert size={17} />
                    Histórico da ocupação anterior. Confira a planta e o
                    responsável antes de emitir outro convite.
                  </p>
                )}
                <Panel
                  title="Declarações"
                  icon={FileText}
                  aside={p.current && tech ? <Invite point={p} /> : undefined}
                >
                  {p.declarations[0] ? (
                    <Version point={p} item={p.declarations[0]} />
                  ) : (
                    <p className="if-e-waiting">
                      {p.invitations.some(
                        (i) =>
                          !i.revoked_at &&
                          Date.parse(i.expires_at) > Date.parse(s.serverAt),
                      )
                        ? "Convite em aberto. Aguarde a resposta do responsável."
                        : "Sem declaração recebida."}
                    </p>
                  )}
                  {p.declarations.length > 1 && (
                    <Fold
                      title={countOf(
                        p.declarations.length - 1,
                        "versão anterior",
                        "versões anteriores",
                      )}
                      icon={History}
                    >
                      {p.declarations.slice(1).map((d) => (
                        <Version key={d.id} point={p} item={d} />
                      ))}
                    </Fold>
                  )}
                  {tech && p.invitations.length > 0 && (
                    <InviteHistory point={p} />
                  )}
                </Panel>
                <Entries point={p} />
              </div>
              <div className="if-stack">
                <Preparation point={p} />
                {tech && (
                  <Panel title="Evidências do ponto" icon={ClipboardList}>
                    <EvidenceList
                      compact
                      target={{ point_id: p.id }}
                      kind="network"
                      allow={p.current}
                    />
                  </Panel>
                )}
              </div>
            </div>
          ) : (
            <Empty
              title="Ponto ainda não vinculado"
              action={
                tech ? (
                  <Link
                    className="if-btn"
                    to={s.href("energia", { estado: "plan" })}
                  >
                    Conferir pontos
                  </Link>
                ) : null
              }
            >
              A central precisa conferir o local antes de preparar a instalação.
            </Empty>
          )
        }
      </Resource>
    </>
  );
}
