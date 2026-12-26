import { isCurrent } from "./shift";
import { type ReactNode, lazy, Suspense, useEffect, useState } from "react";
import { Link } from "@/lib/app-router";
import {
  ArrowRight,
  CalendarClock,
  Check,
  ClipboardList,
  Clock3,
  Copy,
  Download,
  MapPin,
  MapPinned,
  Monitor,
  Plus,
  QrCode,
  Send,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import {
  services,
  time,
  mapPath,
  textLabel,
  type Team,
  type Option,
} from "./domain";
import { Templates } from "./documents/Templates";
import { DispatchOverview, ResourceTeams } from "./Overview";
import "./dashboard.css";
import { useRead, useScope } from "./scope";
import {
  Action,
  Empty,
  Field,
  Fold,
  Form,
  Loading,
  Modal,
  Panel,
  PageHeader,
  Resource,
} from "./ui";
import { OpenRequest, TicketRow, State, type Board } from "./TicketParts";
const ResourceOverview = lazy(() =>
  import("./stock/Materials").then((m) => ({ default: m.ResourceOverview })),
);
const WorkOverview = lazy(() =>
  import("./works/Works").then((m) => ({ default: m.WorkOverview })),
);

function AccessCode() {
  const [qr, setQR] = useState(""),
    [error, warn] = useState(""),
    [copy, setCopy] = useState(false);
  const url = location.origin + "/infra/solicitar";
  useEffect(() => {
    let show = true;
    void import("qrcode")
      .then((mod) =>
        mod.toDataURL(url, {
          width: 560,
          margin: 4,
          errorCorrectionLevel: "M",
        }),
      )
      .then((result) => {
        if (show) setQR(result);
      })
      .catch(() => {
        if (show) warn("Não foi possível gerar o QR. Compartilhe o link.");
      });
    return () => {
      show = false;
    };
  }, [url]);
  const copyURL = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopy(true);
    } catch {
      warn("Selecione o endereço acima para copiar.");
    }
  };
  return (
    <div className="if-stack if-share">
      {qr ? (
        <img alt="QR para solicitar atendimento" src={qr} />
      ) : (
        !error && <Loading>Gerando QR…</Loading>
      )}
      <a className="if-text" href={url} rel="noreferrer" target="_blank">
        {url}
      </a>
      {error && <p role="alert">{error}</p>}
      <div className="if-actions">
        <button onClick={copyURL}>
          {copy ? <Check size={18} /> : <Copy size={18} />}
          {copy ? "Link copiado" : "Copiar link"}
        </button>
        {qr && (
          <a
            className="if-btn"
            download="solicitar-infraestrutura.png"
            href={qr}
          >
            <Download size={18} />
            Baixar QR
          </a>
        )}
        <a
          className="if-btn if-primary"
          target="_blank"
          rel="noreferrer"
          href={
            "https://wa.me/?text=" +
            encodeURIComponent(
              "Solicite atendimento à Infraestrutura da Fenasoja pelo formulário " +
                url,
            )
          }
        >
          <Send size={18} />
          Abrir WhatsApp
        </a>
      </div>
    </div>
  );
}
function AccessLinks() {
  const s = useScope();
  return (
    <div className="if-actions if-screen-links">
      {s.intake && s.can("central") && (
        <Modal
          title="Acesso do expositor"
          trigger={
            <button
              type="button"
              aria-label="QR do formulário"
              title="QR do formulário"
            >
              <QrCode size={19} />
              <span>QR do formulário</span>
            </button>
          }
        >
          <AccessCode />
        </Modal>
      )}
      <a
        className="if-btn"
        href={s.href("dashboard/tv")}
        title="Modo TV"
        aria-label="Modo TV"
      >
        <Monitor size={18} />
        <span>Modo TV</span>
      </a>
    </div>
  );
}
interface Settings {
  revision: number;
  emergency?: string;
  external_metering: boolean;
  numbering_scope?: string;
  accounts?: (Option & { rights: string[] })[];
}
const permissions = {
  coord: "Coordenação",
  central: "Central",
  field: "Campo",
  stock: "Almoxarifado",
  adjust: "Ajustes e baixas",
  technical: "Responsável técnico",
  safety: "Segurança do Trabalho",
  cost: "Custos",
  office: "Ofícios e cadastro",
  issue: "Emissão",
  templates: "Homologação de modelos",
  audit: "Auditoria",
};
function Setup() {
  const s = useScope(),
    settings = useRead<Settings>("settings");
  const [actor, setActor] = useState("");
  // Only delegated tasks can be revoked here. Organization admins already
  // inherit the whole edition and do not need permanent per-user grants.
  const accounts = settings.value?.accounts?.filter(
    (account) => !account.rights.includes("grant"),
  );
  return (
    <Resource query={settings}>
      {(v) => (
        <>
          <Form
            action="settings"
            params={{ version: v.revision }}
            submit="Salvar configurações"
            after={s.refresh}
          >
            <Field
              label="Dia de abertura"
              name="opens_on"
              type="date"
              optional
              value={s.opens_on}
            />
            <Field
              label="Encerramento"
              name="closes_on"
              type="date"
              optional
              value={s.closes_on}
            />
            <Field
              label="Orientação de emergência aprovada"
              name="emergency"
              type="textarea"
              optional
              value={v.emergency}
            />
            <Field
              label="Escopo homologado da numeração de ofícios"
              name="numbering_scope"
              optional
              value={v.numbering_scope}
              wide
            />
            <Field
              label="Receber pedidos pelo formulário público desta edição"
              name="intake"
              type="checkbox"
              optional
              value={s.intake}
            />
            <Field
              label="Exigir medição nas entradas externas aplicáveis"
              name="external_metering"
              type="checkbox"
              optional
              value={v.external_metering}
            />
          </Form>
          <div className="if-actions">
            <Action title="Cadastrar edição" action="edition" after={s.refresh}>
              <Field
                label="Edição"
                name="edition"
                type="number"
                min={2000}
                max={2200}
              />
              <Field
                name="opens_on"
                label="Dia de abertura"
                optional
                type="date"
              />
              <Field name="closes_on" label="Último dia" optional type="date" />
            </Action>
            {v.accounts && accounts && accounts.length > 0 && (
              <Action
                title="Permissões da edição"
                action="grant"
                icon={ShieldCheck}
                review="Conferi a atribuição e a pessoa autorizada."
                after={s.refresh}
              >
                <p className="if-span">
                  Administradores da organização já têm acesso total à
                  Infraestrutura.
                </p>
                <Field
                  label="Pessoa com acesso à comissão"
                  name="actor"
                  options={accounts}
                  onChange={setActor}
                  wide
                />
                {actor && (
                  <p>
                    Funções atuais ·{" "}
                    {accounts
                      .find((m) => m.id === actor)
                      ?.rights.map(
                        (k) =>
                          (
                            ({
                              ...permissions,
                              view: "Consulta",
                            }) as Record<string, string>
                          )[k],
                      )
                      .join(", ")}
                  </p>
                )}
                <Field label="Tarefa" name="task" options={permissions} />
                <Field
                  label="Ação"
                  name="active"
                  options={{ true: "Conceder", false: "Revogar concessão" }}
                />
                <Field label="Justificativa" name="reason" wide />
              </Action>
            )}
          </div>
        </>
      )}
    </Resource>
  );
}

function FieldPanel() {
  const s = useScope(),
    current = useRead<Board>("requests", {
      ...s.period,
      board: true,
      state: "mine",
      limit: 4,
    });
  const teams = useRead<Team[]>("teams");
  const filtered = !!(s.filters.setor || s.filters.de || s.filters.ate);
  return (
    <>
      <PageHeader title="Meu próximo atendimento" />
      <Resource query={current}>
        {(p) => {
          const next = p.rows[0];
          if (!next)
            return (
              <Empty
                title={
                  filtered
                    ? "Nenhum resultado neste filtro"
                    : "Sem atendimento atribuído"
                }
                action={
                  filtered ? (
                    <button
                      onClick={() =>
                        s.update({
                          setor: undefined,
                          de: undefined,
                          ate: undefined,
                        })
                      }
                    >
                      Limpar filtros
                    </button>
                  ) : (
                    <Link className="if-btn" to={s.href("equipes")}>
                      Ver meu turno
                    </Link>
                  )
                }
              />
            );
          return (
            <>
              <article className="if-hero if-next">
                <div className="if-section">
                  <State ticket={next} />
                  <small>{next.protocol}</small>
                </div>
                <div className="if-next-place">
                  <span>
                    <MapPin size={17} /> {next.sector}
                  </span>
                  <h2>
                    {next.place}
                    {next.entry_code ? " · " + next.entry_code : ""}
                  </h2>
                  <p>{services[next.service]}</p>
                </div>
                <div className="if-actions">
                  <Link
                    className="if-btn if-primary"
                    to={s.href("demandas/" + next.id)}
                    state={{ infraOrigin: "dashboard" }}
                  >
                    <ClipboardList size={19} />
                    Registrar visita
                  </Link>
                  <Link
                    className="if-btn"
                    to={s.href(mapPath, { tipo: "demanda", id: next.id })}
                  >
                    <MapPinned size={19} />
                    Como chegar no mapa
                  </Link>
                </div>
              </article>
              {p.total > 1 && (
                <Panel
                  title="Também atribuídos"
                  aside={
                    <Link
                      className="if-text"
                      to={s.href("demandas", { estado: "mine" })}
                    >
                      Ver todos ({p.total}) <ArrowRight size={16} />
                    </Link>
                  }
                >
                  {p.rows.slice(1).map((t) => (
                    <TicketRow key={t.id} ticket={t} />
                  ))}
                </Panel>
              )}
            </>
          );
        }}
      </Resource>
      <Panel
        title="Meu turno"
        icon={CalendarClock}
        aside={
          <Link className="if-text" to={s.href("equipes")}>
            Minha equipe <ArrowRight size={16} />
          </Link>
        }
      >
        <Resource query={teams}>
          {(rows) => {
            const shifts = rows.flatMap((t) =>
              t.shifts
                .filter((x) => isCurrent(x, s.serverAt) && x.mine)
                .map((x) => ({ team: t, turn: x })),
            );
            return shifts.length ? (
              shifts.map(({ team: t, turn: x }) => (
                <div className="if-row" key={x.id}>
                  <div>
                    <strong>{t.name}</strong>
                    <small>
                      {textLabel(
                        { ...services, all: "Multidisciplinar" },
                        t.specialty,
                      )}{" "}
                      · {t.responsible}
                    </small>
                  </div>
                  <span className="if-chip">
                    <Clock3 size={16} />
                    {time(x.starts_at)} – {time(x.ends_at)}
                  </span>
                </div>
              ))
            ) : (
              <small>Nenhum turno em andamento.</small>
            );
          }}
        </Resource>
      </Panel>
      {s.intake && (
        <a
          className="if-btn"
          href="/infra/solicitar"
          rel="noreferrer"
          target="_blank"
        >
          <Plus size={17} />
          Relatar outro problema
        </a>
      )}
    </>
  );
}
export default function Dashboard({ tools }: { tools: ReactNode }) {
  const s = useScope(),
    focus = s.filters.foco || "atendimento";
  if (s.can("field") && !s.can("central", "coord")) return <FieldPanel />;
  const modes = (
    <div className="if-switch" role="group" aria-label="Visão do painel">
      {Object.entries({
        atendimento: "Atendimento",
        obras: "Obras",
        recursos: "Recursos",
      }).map(([id, title]) => (
        <button
          type="button"
          key={id}
          aria-pressed={id === focus}
          onClick={() => s.update({ foco: id as typeof focus })}
        >
          {title}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <header className="if-command-header">
        <div className="if-command-title">
          <h1>Central de operação</h1>
        </div>
        <div className="if-command-access">
          <AccessLinks />
        </div>
        <div className="if-command-primary">
          <Link className="if-btn if-open-park" to={s.href(mapPath)}>
            <MapPinned size={18} />
            Mapa
          </Link>
          <OpenRequest />
        </div>
        {tools}
      </header>
      <Suspense fallback={<Loading />}>
        {focus === "atendimento" ? (
          <DispatchOverview modes={modes} />
        ) : (
          <>
            {focus === "obras" ? (
              <WorkOverview modes={modes} />
            ) : (
              <>
                {modes}
                <ResourceOverview />
                {s.can("central", "technical", "audit", "field") && (
                  <ResourceTeams />
                )}
              </>
            )}
          </>
        )}
      </Suspense>
      <div className="if-command-footer">
        <Link className="if-text" to={s.href("relatorios")}>
          <Clock3 size={18} />
          Conferir relatório
          <ArrowRight size={16} />
        </Link>
        {s.can("coord") && (
          <Fold title="Configurar edição e acesso" icon={Settings2}>
            <Setup />
          </Fold>
        )}
        <Templates />
      </div>
    </>
  );
}
