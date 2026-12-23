import { rowData } from "../forms";
import { NetworkFinder } from "./HydroControls";
import { useDeferredValue, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  GitFork,
  ChevronRight,
  Download,
  FileCheck2,
  History,
  MapPinned,
  Plus,
  Ruler,
  ShieldCheck,
  Waves,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import { read, errorText } from "../api";
import {
  stamp,
  mapPath,
  number,
  type Page,
  type Option,
  type Params,
} from "../domain";
import {
  Action,
  Empty,
  Field,
  Fold,
  Form,
  Modal,
  PageHeader,
  Pager,
  Panel,
  Resource,
} from "../ui";
import { useRead, useScope } from "../scope";
import { Lookup, Lines } from "../rows";
import { Templates } from "../documents/Templates";
import { savePDF } from "../documents/output";
import { EvidenceList } from "../Gallery";
import { NetworkPage, Editor, SourcePage } from "./Networks";
import { Catalog } from "./HydroCatalog";
import {
  useNetworkReturn,
  useNetworkView,
  type NetworkView,
} from "./HydroView";
import {
  resultLabels,
  steps,
  contours,
  legend,
  noticeDocument,
  precision,
  warning,
  type RiskSummary,
  type Risk,
} from "./notice";
import { kinds, networks } from "./model";
import "./network.css";

interface Risks extends Page<RiskSummary> {
  base_revision: string;
  surveys: (Option & { precision_m: number; stale: boolean })[];
}
function Survey({ base }: { base: string }) {
  const [open, show] = useState(false);
  return (
    <Modal
      title="Registrar levantamento"
      wide
      open={open}
      onOpenChange={show}
      trigger={
        <button>
          <Ruler size={17} />
          Registrar levantamento
        </button>
      }
    >
      <Form
        action="survey"
        params={{ base_revision: base }}
        submit="Salvar levantamento"
        prepare={(v) => {
          const controls = rowData(v, "control", [
            "label",
            "x",
            "z",
            "easting_m",
            "northing_m",
          ]);
          return { ...v, controls };
        }}
        after={() => show(false)}
        review="Conferi a revisão, a escala e a precisão dos pontos de controle."
      >
        <Field name="source" label="Origem do levantamento" />
        <Field name="revision" label="Versão" />
        <Field
          name="units_per_meter"
          label="Unidades XZ por metro"
          type="number"
          step="any"
          min={0.0000000001}
        />
        <Field
          name="precision_m"
          label="Precisão declarada (m)"
          type="number"
          step={0.0001}
        />
        <Field name="responsible" label="Responsável técnico" />
        <Field name="reason" label="Referência da validação" maxLength={600} />
        <Lines
          prefix="control"
          legend="Ponto de controle"
          add="Adicionar controle"
          initial={[{}, {}, {}]}
          max={30}
        >
          {(name) => (
            <>
              <Field name={name("label")} label="Marco de referência" wide />
              <Field
                name={name("x")}
                label="X na planta"
                min={-200}
                max={200}
                step="any"
                type="number"
              />
              <Field
                name={name("z")}
                label="Z na planta"
                min={-200}
                max={200}
                step="any"
                type="number"
              />
              <Field
                name={name("easting_m")}
                label="Leste (m)"
                min={-1e9}
                step="any"
                type="number"
              />
              <Field
                name={name("northing_m")}
                label="Norte (m)"
                min={-1e9}
                step="any"
                type="number"
              />
            </>
          )}
        </Lines>
      </Form>
    </Modal>
  );
}
interface Parcel {
  id: string;
  entity_id: string;
  code: string;
  label?: string;
}
function CheckRisk({
  data,
  lot,
  code,
}: {
  data: Risks;
  lot?: string;
  code?: string;
}) {
  const s = useScope(),
    [cal, choose] = useState("");
  const surveys = data.surveys.filter((h) => !h.stale);
  return (
    <Action
      title={lot && data.total ? "Reavaliar lote" : "Conferir lote"}
      action="interference"
      primary
      icon={Plus}
      button="Abrir revisão"
      params={lot ? { lot_id: lot } : {}}
      after={(r) =>
        s.navigate(
          s.href("hidraulica", {
            estado: "notices",
            id: r.id,
            tipo: "alerta",
            origem: s.filters.origem === "mapa" ? "mapa" : undefined,
          }),
        )
      }
    >
      {lot && code && (
        <div className="if-span if-h-reference">
          <strong>{code}</strong>
          <small>Lote selecionado</small>
        </div>
      )}
      {!lot && <Lookup label="Lote em vigor" name="lot_id" view="lot_search" />}
      {surveys.length > 0 && (
        <Field
          label="Levantamento conferido"
          name="survey_id"
          options={surveys}
          placeholder="Somente geometria"
          optional
          wide
          onChange={choose}
        />
      )}
      {cal ? (
        <Field
          name="margin_m"
          label="Faixa de atenção aprovada (m)"
          min={0.001}
          type="number"
          step={0.001}
          wide
        />
      ) : (
        <p className="if-alert">
          Sem levantamento, a consulta aponta cruzamentos e mantém a conferência
          em campo.
        </p>
      )}
    </Action>
  );
}
function LotRisks({ id }: { id: string }) {
  const s = useScope();
  const query = useRead<Page<Parcel>>("lot_search", { id, limit: 1 });
  const view = useNetworkView("parcel");
  const all = (
    <Link className="if-text" to={s.href("hidraulica", { estado: "notices" })}>
      <ArrowLeft size={16} />
      Todas as revisões
    </Link>
  );
  return (
    <>
      <PageHeader title="Interferências" styleName="if-h-head" />
      <Resource query={query}>
        {({ rows: [lot] }) =>
          lot ? (
            <>
              <div className="if-h-crumbs">
                {all}
                <span>{lot.code}</span>
                {lot.label && lot.label !== lot.code && (
                  <small>{lot.label}</small>
                )}
                <Link
                  className="if-text"
                  to={s.href(mapPath, {
                    tipo: "ponto",
                    id: lot.entity_id,
                    origem: "hidraulica",
                  })}
                >
                  <MapPinned size={16} />
                  Voltar ao mapa
                </Link>
              </div>
              <RiskList view={view} lot={lot} />
            </>
          ) : (
            <Empty title="Lote indisponível nesta edição" action={all} />
          )
        }
      </Resource>
    </>
  );
}
function RiskList({ view: v, lot }: { view: NetworkView; lot?: Parcel }) {
  const s = useScope(),
    q = useDeferredValue(v.q.trim());
  const query = useRead<Risks>("notices", {
    q,
    lot_id: lot?.id,
    offset: v.offset,
    limit: 25,
  });
  useNetworkReturn(v, query.value?.total, 25);
  return (
    <Resource query={query}>
      {(data) => (
        <>
          <div className="if-split if-h-risk">
            <div tabIndex={-1} id="if-h-results">
              <Panel
                title={lot ? "Revisões deste lote" : "Revisões por lote"}
                icon={GitFork}
                aside={<CheckRisk data={data} lot={lot?.id} code={lot?.code} />}
              >
                {!data.total ? (
                  <Empty
                    title={
                      q
                        ? "Nenhum resultado neste filtro"
                        : lot
                          ? "Sem revisão para este lote"
                          : "Nenhum lote em revisão"
                    }
                    action={
                      q ? (
                        <button onClick={() => v.search("")}>
                          Limpar filtros
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  data.rows.map((t) => (
                    <Link
                      className="if-row"
                      key={t.id}
                      id={"if-h-" + t.id}
                      onClick={() => v.returnTo(t.id)}
                      to={s.href("hidraulica", {
                        estado: "notices",
                        tipo: "alerta",
                        id: t.id,
                        origem: lot ? "mapa" : undefined,
                      })}
                    >
                      <div>
                        <b>{t.lot_code}</b>
                        <small>
                          {stamp(t.at)} · {resultLabels[t.result]}
                        </small>
                      </div>
                      <span
                        className="if-chip"
                        data-tone={
                          t.outdated ? "red" : t.state ? "blue" : "amber"
                        }
                      >
                        {t.outdated
                          ? "Rever planta"
                          : t.state
                            ? steps[t.state]
                            : "Pendente"}
                      </span>
                      <ChevronRight size={16} />
                    </Link>
                  ))
                )}
                <Pager
                  total={data.total}
                  limit={25}
                  offset={v.offset}
                  set={v.page}
                />
              </Panel>
            </div>
            <div className="if-stack">
              <Panel title="Levantamentos" icon={Ruler}>
                {data.surveys.length ? (
                  data.surveys.map((x) => (
                    <div key={x.id} className="if-net-row">
                      <b>{x.label}</b>
                      <small>
                        {x.stale ? "Rever planta" : "Vigente"} · Precisão{" "}
                        {number(x.precision_m, 4)} m
                      </small>
                    </div>
                  ))
                ) : (
                  <small>Sem levantamento conferido</small>
                )}
                <Survey base={data.base_revision} />
              </Panel>
            </div>
          </div>
          <Templates kind="preventive" />
        </>
      )}
    </Resource>
  );
}
function Plot({ data: r }: { data: Risk }) {
  const colors = {
    distribution: "#00699b",
    hydrant_supply: "#b01934",
    irrigation: "#00755e",
    well: "#134eaa",
    sewage: "#6e4319",
    outline: "#031834",
    hole: "#031834",
  };
  return (
    <figure className="if-stack">
      <svg
        className="if-net-frame"
        viewBox="0 0 178 90"
        role="img"
        aria-label={
          "Recorte do lote " +
          r.code +
          " no plano local XZ. " +
          resultLabels[r.result]
        }
      >
        {contours(r).map(({ role, points }, i) => {
          const c = colors[role],
            p = points.map((v) => v.join(",")).join(" ");
          if (role === "outline" || role === "hole")
            return (
              <polygon
                key={i}
                points={p}
                stroke={c}
                strokeWidth=".5"
                fill={role === "hole" ? "white" : "#e4e9fc"}
              />
            );
          return points.length === 1 ? (
            <circle
              key={i}
              cx={points[0][0]}
              cy={points[0][1]}
              r={role === "well" ? "1.08" : "1.35"}
              stroke={c}
              strokeWidth={role === "well" ? ".75" : 0}
              fill={role === "well" ? "white" : c}
            />
          ) : (
            <polyline
              key={i}
              points={p}
              stroke={c}
              strokeWidth="1"
              strokeDasharray={
                role === "hydrant_supply" ? "3.5 1.4" : undefined
              }
              fill="none"
            />
          );
        })}
        <g fontSize="3" fill="currentColor">
          <path
            d="M163 15V6H173"
            fill="none"
            stroke="currentColor"
            strokeWidth=".4"
          />
          <text x="169" y="5">
            +X
          </text>
          <text x="164" y="16">
            +Z
          </text>
        </g>
      </svg>
      <figcaption className="if-h-diagram-legend">
        {legend(r)
          .split(/\s{2,}/)
          .map((item) => (
            <small key={item}>{item}</small>
          ))}
      </figcaption>
    </figure>
  );
}
function NoticeActions({ data: r }: { data: Risk }) {
  const s = useScope(),
    notice = r.notice,
    [busy, set] = useState(false),
    [error, fail] = useState("");
  const events: Partial<Record<keyof typeof steps, (keyof typeof steps)[]>> = {
    reviewed: ["manual", "failed"],
    failed: ["manual"],
    manual: ["received", "failed"],
    received: ["acknowledged"],
  };
  const actions = {
    manual: "Registrar envio manual",
    failed: "Registrar falha",
    received: "Registrar recebimento",
    acknowledged: "Registrar ciência",
    reviewed: "Revisar",
  };
  const context: Params = {
    risk_id: r.id,
    template_id: r.template_id,
    operator_id: r.operator_id,
    version: notice?.version,
  };
  async function download() {
    set(true);
    fail("");
    try {
      const { data } = await read<Risk>(s.id, "notices", { id: r.id });
      await savePDF(noticeDocument(data, s.edition), "aviso-" + data.code);
    } catch (e) {
      fail(errorText(e));
    } finally {
      set(false);
    }
  }
  if (r.outdated)
    return (
      <p className="if-negative">
        Planta, rede, responsável ou orientação alterados. Gere outra revisão
        antes de compartilhar.
      </p>
    );
  if (r.conflict || !r.operator_id)
    return (
      <p className="if-alert">Conferir responsável. O aviso está bloqueado.</p>
    );
  if (!["near", "crossing"].includes(r.result))
    return (
      <p className="if-alert">
        Sem trecho para aviso. Confira o local com a equipe técnica.
      </p>
    );
  if (!r.template_id)
    return (
      <p className="if-alert">
        A orientação preventiva ainda precisa de um modelo homologado.
      </p>
    );
  return (
    <div className="if-stack">
      <b>{r.operator}</b>
      <Fold title={"Orientação · Versão " + r.version} icon={FileCheck2}>
        <p className="if-data-block">{r.body}</p>
      </Fold>
      {!notice ? (
        <Action
          primary
          icon={ShieldCheck}
          title="Revisar aviso"
          button="Confirmar revisão"
          action="notice"
          params={{ ...context, state: "reviewed" }}
          review="Conferi ocupante, canal, planta, trecho e orientação preventiva."
        >
          <b className="if-span">
            {r.code} · {r.operator}
          </b>
          <p className="if-data-block">{r.body}</p>
          <Field
            name="recipient"
            label="Destinatário e canal conferidos"
            wide
          />
          <Field
            name="contact"
            label="Contato da Infraestrutura para o aviso"
            wide
          />
          <Field
            name="evidence"
            label="Referência da conferência"
            wide
            maxLength={600}
          />
        </Action>
      ) : (
        <>
          <strong>{steps[notice.state]}</strong>
          <p>{notice.recipient}</p>
          <button className="if-primary" onClick={download} disabled={busy}>
            <Download size={18} />
            {busy ? "Gerando…" : "Baixar aviso PDF"}
          </button>
          {error && <p role="alert">{error}</p>}
          {events[notice.state]?.map((evt) => (
            <Action
              title={actions[evt]}
              key={evt}
              action="notice"
              params={{ ...context, state: evt }}
              review="Conferi o destino e o comprovante desta etapa."
            >
              <p>
                {r.code} · {r.operator} · {notice.recipient}
              </p>
              <Field
                name="evidence"
                label={
                  evt === "failed"
                    ? "Motivo da falha"
                    : "Referência do comprovante ou registro manual"
                }
                wide
                maxLength={600}
              />
            </Action>
          ))}
        </>
      )}
    </div>
  );
}
function Review({ id }: { id: string }) {
  const s = useScope(),
    query = useRead<Risk>("notices", { id }),
    list = useRead<Risks>("notices", { limit: 1 });
  return (
    <Resource query={query}>
      {(r) => (
        <>
          <PageHeader title={resultLabels[r.result]} styleName="if-h-head">
            {list.value && (
              <CheckRisk data={list.value} lot={r.lot_id} code={r.code} />
            )}
          </PageHeader>
          <div className="if-h-crumbs">
            <Link
              className="if-text"
              to={s.href("hidraulica", {
                estado: "notices",
                ...(s.filters.origem === "mapa"
                  ? { tipo: "lote", id: r.lot_id, origem: "mapa" }
                  : {}),
              })}
            >
              <ArrowLeft size={17} />
              Interferências
            </Link>
            <span>{r.code}</span>
            <small>{stamp(r.at)}</small>
            <Link
              className="if-text"
              to={s.href(mapPath, {
                tipo: "ponto",
                id: r.entity_id,
                origem: "hidraulica",
              })}
            >
              <MapPinned size={17} />
              Ver lote
            </Link>
          </div>
          <div className="if-split">
            <div className="if-stack">
              <Panel title="Recorte da planta" icon={Waves}>
                {r.geometry ? (
                  <Plot data={r} />
                ) : (
                  <Empty title="Geometria sem cobertura confiável" />
                )}
                <small>{precision(r)}</small>
                <p className="if-alert">
                  <AlertTriangle size={18} />
                  {warning}
                </p>
                {r.hits.map((h, i) => (
                  <div key={i} className="if-row">
                    <div>
                      {h.accuracy === "visual" &&
                      h.revision.startsWith("A0-") &&
                      !r.outdated ? (
                        <Link
                          className="if-text"
                          to={s.href("hidraulica", {
                            tipo: "planta",
                            fonte: h.source,
                            estado: "notices",
                            id: r.id,
                            origem: s.filters.origem,
                          })}
                        >
                          {kinds[h.kind as keyof typeof kinds] ??
                            networks[h.network]}{" "}
                          · {h.source}
                          <ChevronRight size={15} />
                        </Link>
                      ) : (
                        <b>{h.source}</b>
                      )}
                      <small>
                        {networks[h.network]} ·{" "}
                        {h.revision.startsWith("A0-")
                          ? h.revision
                          : "v" + h.revision}{" "}
                        {h.diameter_mm && " · " + number(h.diameter_mm) + " mm"}
                      </small>
                    </div>
                    <span>
                      {h.relation === "near" ? "Proximidade" : "Interseção"}
                    </span>
                  </div>
                ))}
              </Panel>
            </div>
            <div className="if-stack">
              <Panel title="Aviso preventivo" icon={ShieldCheck}>
                <NoticeActions data={r} />
              </Panel>
              {!!r.events.length && (
                <Panel title="Histórico" icon={History}>
                  {r.events.map((v, i) => (
                    <div key={i} className="if-net-row">
                      <b>{steps[v.action]}</b>
                      <p>{v.evidence}</p>
                      <small>{stamp(v.at)}</small>
                    </div>
                  ))}
                </Panel>
              )}
              {r.notice && (
                <Panel title="Comprovantes" icon={FileCheck2}>
                  <EvidenceList
                    compact
                    target={{ notice_id: r.notice.id }}
                    kind="notice"
                    allow={!r.outdated}
                  />
                </Panel>
              )}
            </div>
          </div>
        </>
      )}
    </Resource>
  );
}
function WaterList({ notice }: { notice: boolean }) {
  const s = useScope(),
    v = useNetworkView(notice ? "risks" : "water");
  return (
    <>
      <PageHeader
        title="Água e hidrantes"
        search={<NetworkFinder view={v} />}
        styleName="if-h-head"
      >
        {s.can("technical") && !notice ? (
          <Editor key={v.network ?? "all"} initial={v.network} />
        ) : null}
      </PageHeader>
      {s.can("technical") && (
        <nav className="if-h-nav" aria-label="Áreas de hidráulica">
          <button
            type="button"
            aria-pressed={!notice}
            onClick={() => s.update({ estado: "net" })}
          >
            <Waves size={18} />
            Rede e ensaios
          </button>
          <button
            type="button"
            aria-pressed={notice}
            onClick={() => s.update({ estado: "notices" })}
          >
            <GitFork size={18} />
            Interferências
          </button>
        </nav>
      )}
      {notice ? <RiskList view={v} /> : <Catalog view={v} />}
    </>
  );
}
export default function Water() {
  const s = useScope(),
    f = s.filters,
    notice = f.estado === "notices" && s.can("technical");
  if (f.id && f.tipo === "rede") return <NetworkPage key={f.id} id={f.id} />;
  if (f.fonte && f.tipo === "planta")
    return <SourcePage key={f.fonte} code={f.fonte} />;
  if (f.id && notice && f.tipo === "lote")
    return <LotRisks key={f.id} id={f.id} />;
  if (f.id && notice && f.tipo === "alerta") return <Review id={f.id} />;
  return <WaterList key={notice ? "risks" : "water"} notice={notice} />;
}
