import { useState, type Dispatch, type SetStateAction } from "react";
import {
  AlertTriangle,
  Archive,
  Camera,
  Check,
  Droplets,
  History,
  LocateFixed,
  MapPin,
  Move,
  Plus,
  Sun,
  Undo2,
  X,
} from "lucide-react";
import { Link } from "@/lib/app-router";
import type { ParkStore } from "@/features/commercial-map/state/useCommercialMapStore";
import { ParkQualitySelector } from "@/features/commercial-map/components/panels/UltraQuality";
import { PARK_APPEARANCES } from "@/features/commercial-map/state/parkAppearance";
import type { CameraPreset } from "@/features/commercial-map/types";
import { stamp, textLabel, states, type Option } from "../domain";
import { useScope, useRead } from "../scope";
import { Action, Field, Fold, Form, Modal, Resource } from "../ui";
import { TicketSheet } from "../Dispatch";
import { CheckLot } from "../network/EnergyAccess";
import { WorkPin } from "./WorkPin";
import { icons } from "./icons";
import { coLocatedHydrant, poleName, referenceName, shortLot } from "./atlas";
import { Lookup } from "../rows";
import type { Work, WorkDetail } from "../works/model";
import {
  accuracy,
  condition,
  drawingKeys,
  layers,
  shapes,
  type Draft,
  type Layer,
  type Mark,
  type ParkData,
  type Shape,
  type XZ,
} from "./model";
export function SceneSettings({ store: useStore }: { store: ParkStore }) {
  const scene = useStore();
  return (
    <div className="if-stack">
      <div className="if-grid">
        <Field
          label="Enquadramento"
          name="camera"
          value={scene.cameraPreset}
          options={{
            overview: "Parque inteiro",
            top: "Vista superior",
            isometric: "Isométrica",
            pavilions: "Pavilhões",
            exporural: "Exporural",
            parking: "Estacionamento",
            gates: "Portões",
            semear: "Semear",
          }}
          onChange={(a) => {
            if (a) scene.requestCameraPreset(a as CameraPreset);
          }}
        />
        <Field
          label="Aparência"
          name="appearance"
          options={PARK_APPEARANCES}
          value={scene.appearance}
          onChange={(a) => {
            if (a) scene.setAppearance(a as keyof typeof PARK_APPEARANCES);
          }}
        />
        <ParkQualitySelector />
      </div>
      <div className="if-inline">
        <button type="button" onClick={() => scene.advanceLight(true)}>
          <Sun size={18} />
          Avançar luz
        </button>
        <button
          type="button"
          aria-pressed={scene.rainModeActive}
          onClick={scene.toggleRainMode}
        >
          Chuva
        </button>
        <button
          type="button"
          aria-pressed={scene.treesVisible}
          onClick={() => scene.setTreesVisible(!scene.treesVisible)}
        >
          Árvores
        </button>
        <button
          type="button"
          aria-pressed={scene.labelsVisible}
          onClick={() => scene.setLabelsVisible(!scene.labelsVisible)}
        >
          Identificação
        </button>
      </div>
      <small>
        Os materiais do parque não indicam disponibilidade para venda nem
        situação de ligação. A situação operacional aparece nas fichas.
      </small>
    </div>
  );
}
function canMark(layer: Layer, can: (...rights: string[]) => boolean) {
  return layer === "works" || layer === "resources"
    ? can("coord")
    : ["power", "water", "alerts", "hydrants"].includes(layer)
      ? can("technical")
      : can("central");
}
export type SetDraft = Dispatch<SetStateAction<Draft | undefined>>;
export function Drawing({
  draft: d,
  setDraft: set,
  data,
  interior,
  done,
}: {
  draft: Draft;
  setDraft: SetDraft;
  data: ParkData;
  interior: string | null;
  done: (id: string, layer: Layer) => void;
}) {
  const [review, show] = useState(false),
    s = useScope(),
    m = d.initial,
    ref = m ?? d.link;
  const [layer, choose] = useState<Layer>(
    ref?.layer ??
      (s.can("coord") ? "works" : s.can("central") ? "requests" : "power"),
  );
  const required = d.shape === "area" ? 3 : d.shape === "line" ? 2 : 1;
  const ready = d.path.length >= required;
  const options = drawingKeys
    .filter((k) => canMark(k, s.can))
    .map((k) => ({ id: k, label: layers[k][0] }));
  const [linked, setWork] = useState<Work>();
  const detail = useRead<WorkDetail>(
    "work",
    { id: linked?.id },
    !!linked && layer === "works" && review,
  );
  const history = useRead<Version[]>("reference", { id: m?.id }, !!m?.outdated);
  const presets = history.value?.[0]?.lineage ?? [];
  const initial = d.lot?.id ?? (m?.outdated ? undefined : m?.lot_id);
  return (
    <div className="if-drawing if-stack">
      <div className="if-section">
        <h2>
          <MapPin size={18} />
          {m ? "Revisar posição" : "Marcar no mapa"}
        </h2>
        <button aria-label="Cancelar marcação" onClick={() => set(undefined)}>
          <X size={17} />
        </button>
      </div>
      <div className="if-tabs">
        {Object.entries(shapes).map(([shape, name]) => (
          <button
            key={shape}
            aria-pressed={shape === d.shape}
            onClick={() =>
              set({
                ...d,
                shape: shape as Shape,
                path: shape === "point" ? d.path.slice(0, 1) : d.path,
                edit: undefined,
              })
            }
          >
            {name}
          </button>
        ))}
      </div>
      <p>
        {d.edit != null
          ? "Toque na nova posição do vértice " + (d.edit + 1) + "."
          : "Toque no plano para marcar ou no vértice para corrigir."}
      </p>
      <div className="if-inline">
        <b>
          {d.path.length} de {required} mínimos
        </b>
        <button
          disabled={!d.path.length}
          onClick={() =>
            set({ ...d, path: d.path.slice(0, -1), edit: undefined })
          }
        >
          <Undo2 size={16} />
          Desfazer
        </button>
        <button
          disabled={!ready}
          onClick={() => show(true)}
          className="if-primary"
        >
          <Check size={17} />
          Conferir
        </button>
      </div>
      <Fold title="Vértices XZ" icon={LocateFixed}>
        {d.path.map(([x, z], i) => (
          <button key={i} onClick={() => set({ ...d, edit: i })}>
            {i + 1} · {x} / {z}
          </button>
        ))}
        <form
          className="if-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget),
              p = [Number(form.get("x")), Number(form.get("z"))] as XZ;
            set({
              ...d,
              path:
                d.shape === "point"
                  ? [p]
                  : d.edit == null
                    ? [...d.path, p]
                    : d.path.map((v, i) => (d.edit === i ? p : v)),
              edit: undefined,
            });
            e.currentTarget.reset();
          }}
        >
          <Field
            label="X"
            name="x"
            type="number"
            step="any"
            min={-500}
            max={500}
          />
          <Field
            label="Z"
            name="z"
            type="number"
            step="any"
            min={-500}
            max={500}
          />
          <button>
            <Plus size={18} />
            Aplicar vértice
          </button>
        </form>
      </Fold>
      <Modal title="Conferir marcação" open={review} onOpenChange={show}>
        <Form
          action={m?.outdated ? "reassociate" : "feature"}
          submit="Salvar no parque"
          review="Conferi o traçado, a referência e a precisão."
          params={{
            id: m?.id,
            version: m?.version,
            base_revision: data.revision,
            path: d.path,
            shape: d.shape,
            layer,
            entity_id: d.entity?.id ?? ref?.entity_id,
            interior_id: interior ?? ref?.interior_id,
            work_id: ref?.work_id,
            section_id: ref?.section_id,
            request_id: ref?.request_id,
            asset_id: ref?.asset_id,
            node_id: ref?.node_id,
            location_id: ref?.location_id,
            ...(initial ? { lot_id: initial } : {}),
          }}
          after={(r) => done(r.id, layer)}
        >
          <p>
            {shapes[d.shape]} · {d.path.length} vértice(s) · Base{" "}
            {data.reference} · Versão {data.version}
          </p>
          <Field
            name="label"
            label="Identificação"
            value={ref?.label ?? d.entity?.name}
            wide
          />
          {!ref && (
            <Field
              name="layer"
              label="Camada"
              options={options}
              value={layer}
              onChange={(v) => choose(v as Layer)}
            />
          )}
          {!ref && layer === "works" && (
            <Lookup<Work>
              name="work_id"
              view="works"
              label="Vincular à obra"
              optional
              choose={setWork}
            />
          )}
          {layer === "works" && linked && (
            <Resource query={detail}>
              {(w) =>
                w.sections.length > 0 ? (
                  <Field
                    name="section_id"
                    label="Trecho da obra"
                    options={w.sections.map((a) => ({
                      id: a.id,
                      label: a.place,
                    }))}
                    optional
                  />
                ) : null
              }
            </Resource>
          )}
          <Field
            name="sector"
            label="Setor"
            key={linked?.id}
            value={linked?.sector ?? ref?.sector ?? s.filters.setor}
          />
          <Field
            name="source"
            label="Fonte"
            value={m?.source ?? "Mapa do parque"}
          />
          <Field
            name="accuracy"
            label="Precisão"
            options={
              s.can("technical")
                ? accuracy
                : { visual: accuracy.visual, field: accuracy.field }
            }
            value={m?.accuracy ?? "visual"}
          />
          <Field
            name="disposition"
            label="Situação"
            options={condition}
            value={m?.disposition ?? "planned"}
          />
          {interior && (
            <Field
              name="floor_label"
              label="Pavimento"
              value={m?.floor_label}
            />
          )}
          {m?.outdated && m.lot_id && (
            <>
              <Field
                label="Correspondência confirmada"
                name="lot_id"
                options={[
                  ...presets,
                  ...data.lots
                    .filter((x) => !presets.some((p) => p.id === x.id))
                    .map((x) => ({ id: x.id, label: x.publicIdentifier })),
                ]}
                wide
              />
              {s.can("technical") && (
                <Field
                  type="checkbox"
                  optional
                  label="Revisei tecnicamente a correspondência fora da linhagem."
                  name="manual_review"
                />
              )}
            </>
          )}
          {m && <Field name="reason" label="Justificativa da revisão" wide />}
        </Form>
      </Modal>
    </div>
  );
}
interface Version {
  version: number;
  at: string;
  source: string;
  author: string;
  reference: string;
  reason: string;
  lineage: Option[];
  path: XZ[];
}
function HistoryList({ id }: { id: string }) {
  const q = useRead<Version[]>("reference", { id });
  return (
    <Resource query={q}>
      {(rows) =>
        rows.map((x) => (
          <div key={x.version}>
            <b>
              v{x.version} · {stamp(x.at)}
            </b>
            <p>
              {x.author} · {x.source}
            </p>
            <small>
              {x.reason || "Marcação inicial"} · {x.path.length} vértice(s) ·{" "}
              {x.reference.split("/")[0]}
            </small>
          </div>
        ))
      }
    </Resource>
  );
}
function TechnicalPin({ mark: m }: { mark: Mark }) {
  const s = useScope(),
    item = m.technical!;
  const Icon = icons[m.layer];
  const hydrant =
    item.kind === "transformer" ? coLocatedHydrant(item.code) : undefined;
  const raw = item.original;
  const pos = (m as { anchor?: [number, number] }).anchor;
  const offset =
    raw && pos && Math.hypot(raw[0] - pos[0], raw[1] - pos[1]) > 0.00001;
  const power = item.kind === "pole" || item.kind === "transformer";
  const title =
    m.layer === "legacy"
      ? "A3 · caixas d’água e hidrantes"
      : referenceName(item.drawing === "photo" ? "A0" : item.drawing);
  const coord = (v: readonly number[]) =>
    v
      .map((x) => x.toLocaleString("pt-BR", { maximumFractionDigits: 4 }))
      .join(" / ");
  const details = item.kind !== "wire" && item.kind !== "assembly";
  return (
    <>
      <div className="if-sheet-equipment">
        <div>
          <small>
            {layers[m.layer][0]} ·{" "}
            {item.drawing === "photo" ? "Exporural" : item.drawing}
          </small>
          <h2>{m.label}</h2>
          <small>{shortLot(item.lot) ?? m.sector}</small>
        </div>
        <Icon size={26} />
        {m.hint && <p>{m.hint}</p>}
      </div>
      {details && (
        <dl className="if-sheet-plan">
          <div>
            <dt>Referência</dt>
            <dd>{title}</dd>
          </div>
          <div>
            <dt>Código</dt>
            <dd>{item.code}</dd>
          </div>
          {item.suggestedSupport && (
            <div>
              <dt>Poste sugerido pelo modelo anterior</dt>
              <dd>{poleName(item.suggestedSupport)}</dd>
            </div>
          )}
          {raw && (
            <div>
              <dt>Planta XZ</dt>
              <dd>{coord(raw)}</dd>
            </div>
          )}
          {pos && offset && (
            <div>
              <dt>Exibição XZ</dt>
              <dd>{coord(pos)}</dd>
            </div>
          )}
          {item.mount?.position && (
            <div>
              <dt>Campo XZ</dt>
              <dd>{coord(item.mount.position)}</dd>
            </div>
          )}
          {item.mount?.height != null && (
            <div>
              <dt>Altura informada</dt>
              <dd>{item.mount.height.toLocaleString("pt-BR")} m</dd>
            </div>
          )}
        </dl>
      )}
      {hydrant && (
        <Link
          className="if-btn"
          to={s.href("hidraulica", {
            estado: "net",
            tipo: "planta",
            fonte: hydrant,
            origem: "mapa",
          })}
        >
          <Droplets size={17} /> Consultar hidrante deste ponto
        </Link>
      )}
      {details && !m.node_id && m.layer !== "legacy" && (
        <Link
          className="if-btn if-primary"
          to={s.href(power ? "energia" : "hidraulica", {
            estado: "net",
            tipo: "planta",
            fonte: item.code,
            origem: "mapa",
          })}
        >
          <Icon size={17} />
          Abrir na rede
        </Link>
      )}
    </>
  );
}
export function ObjectInfo({
  mark: m,
  edit,
  locate,
  close,
  limited,
  add,
}: {
  mark: Mark;
  edit: () => void;
  locate: () => void;
  close: () => void;
  limited: boolean;
  add: (area?: string) => void;
}) {
  const s = useScope(),
    editable =
      !m.technical &&
      m.layer !== "food" &&
      canMark(m.layer, s.can) &&
      !m.fromEdition;
  const linkedWork = m.work_id && !m.fromEdition;
  return (
    <>
      {linkedWork ? (
        <WorkPin key={m.work_id} m={m} add={add} />
      ) : m.technical ? (
        <TechnicalPin mark={m} />
      ) : (
        <>
          <div className="if-inline">
            <span className="if-chip">{layers[m.layer][0]}</span>
            {m.fromEdition && <b>Edição {m.fromEdition}</b>}
            {m.state && (
              <b>
                {textLabel(states, m.state) === "—"
                  ? m.hint
                  : textLabel(states, m.state)}
              </b>
            )}
          </div>
          <h2>{m.label}</h2>
          <span>
            {m.sector} {m.floor_label}
          </span>
          {m.hint && <p>{m.hint}</p>}
        </>
      )}
      {m.outdated && (
        <p className="if-alert">
          <AlertTriangle size={20} />A planta ou o vínculo mudou. Confira a
          posição antes de usar.
        </p>
      )}
      {m.accuracy && (
        <small>
          {accuracy[m.accuracy]} · {m.source} ·{" "}
          {textLabel(condition, m.disposition)} · v{m.version}
        </small>
      )}
      <div className="if-inline">
        {!limited && !m.outdated && (
          <button onClick={locate}>
            <LocateFixed size={18} />
            Enquadrar
          </button>
        )}
        {m.work_id && m.fromEdition && (
          <Link
            to={s.href("obras/" + m.work_id, { edicao: String(m.fromEdition) })}
            className="if-btn if-primary"
          >
            Abrir obra de {m.fromEdition}
          </Link>
        )}
        {m.location_id && (
          <Link
            className="if-btn"
            to={s.href("energia", {
              tipo: "local",
              id: m.location_id,
              origem: "mapa",
            })}
          >
            Declaração e medidores
          </Link>
        )}
        {m.layer === "food" && !m.location_id && m.lot_id && (
          <CheckLot id={m.lot_id} label="Preparar ponto" fromMap />
        )}
        {m.node_id && (
          <Link
            className="if-btn"
            to={s.href(
              ["power", "poles", "transformers"].includes(m.layer)
                ? "energia"
                : "hidraulica",
              { tipo: "rede", id: m.node_id, estado: "net", origem: "mapa" },
            )}
          >
            Abrir equipamento
          </Link>
        )}
        {m.asset_id && (
          <Link
            className="if-btn"
            to={s.href("materiais", {
              tipo: "ativo",
              id: m.asset_id,
              estado: "assets",
              origem: "mapa",
            })}
          >
            Abrir patrimônio
          </Link>
        )}
        {editable && !limited && (!linkedWork || m.version) && (
          <button onClick={edit}>
            <Move size={18} />
            {m.version
              ? m.outdated
                ? "Reassociar"
                : "Mover"
              : "Marcar no mapa"}
          </button>
        )}
        {editable && m.version && (
          <Action
            action="archive_feature"
            title="Arquivar"
            icon={Archive}
            params={{ id: m.id, version: m.version }}
            after={close}
            review="Preservar a marcação no histórico."
          >
            <Field name="reason" label="Justificativa" wide />
          </Action>
        )}
      </div>
      {m.version &&
        !m.fromEdition &&
        s.can("audit", "coord", "central", "technical") && (
          <Fold title="Revisões da planta" icon={History}>
            <HistoryList id={m.id} />
          </Fold>
        )}
      {m.request_id && s.can("field", "technical", "central", "audit") && (
        <TicketSheet key={m.request_id} id={m.request_id} full />
      )}
    </>
  );
}
