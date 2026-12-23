import { number, stamp } from "../domain";
import type { Contour, DocumentData } from "../documents/output";

export const resultLabels = {
  crossing: "Interferência detectada",
  near: "Proximidade",
  unknown: "Conferir em campo",
  clear: "Sem interseção detectada",
};
export const steps = {
  reviewed: "Revisado",
  manual: "Envio manual registrado",
  failed: "Falha de envio",
  received: "Recebimento comprovado",
  acknowledged: "Ciência obtida",
};
export type Position = [number, number];
export interface RiskSummary {
  id: string;
  at: string;
  lot_code: string;
  lot_id: string;
  state?: keyof typeof steps;
  result: keyof typeof resultLabels;
  outdated: boolean;
  notice_id?: string;
}
export interface Risk {
  id: string;
  at: string;
  lot_id: string;
  code: string;
  entity_id: string;
  geometry_version: number;
  base_revision: string;
  uncertain: boolean;
  source_coverage: boolean;
  geometry: Position[][][] | null;
  conflict: boolean;
  operator?: string;
  operator_id?: string;
  outdated: boolean;
  result: keyof typeof resultLabels;
  template_id?: string;
  version?: number;
  body?: string;
  calibrated: boolean;
  survey?: string;
  survey_revision?: string;
  precision_m?: number;
  margin_m?: number;
  hits: {
    source: string;
    network: "distribution" | "hydrant_supply" | "sewage";
    kind: string;
    diameter_mm?: number;
    revision: string;
    accuracy: string;
    relation: string;
    parts: Position[][];
  }[];
  notice?: {
    id: string;
    contact: string;
    recipient?: string;
    state: keyof typeof steps;
    reviewed_at: string;
    instruction: string;
    version: number;
  };
  events: {
    at: string;
    action: keyof typeof steps;
    evidence: string;
    actor: string;
  }[];
}
export const warning =
  "Conferir em campo. Este recorte não autoriza escavação ou cravação.";
const names = {
  distribution: "Azul · Abastecimento",
  hydrant_supply: "Vermelho · Alimentação de hidrantes",
  sewage: "Marrom · Esgoto",
  irrigation: "Verde · Irrigação",
  well: "Azul-escuro · Poço",
};
function role(h: Risk["hits"][number]) {
  return h.kind === "irrigation" || h.kind === "well" ? h.kind : h.network;
}
export function legend(r: Risk) {
  const keys = new Set(r.hits.filter((h) => h.parts.length).map(role));
  return ["Contorno marinho · Lote", ...Array.from(keys, (k) => names[k])].join(
    "     ",
  );
}
export function precision(r: Risk) {
  const survey = r.calibrated
    ? "Levantamento " +
      r.survey +
      " · " +
      r.survey_revision +
      " · Precisão " +
      number(r.precision_m, 4) +
      " m · Faixa " +
      number(r.margin_m, 3) +
      " m"
    : "Sem margem técnica calibrada";
  return (
    survey + (r.uncertain ? " · Referência visual de precisão limitada" : "")
  );
}
export function contours(r: Risk): Contour[] {
  if (!r.geometry) return [];
  const shape: Contour[] = r.geometry.flatMap((poly) =>
    poly.map((points, i): Contour => ({
      points,
      role: i ? "hole" : "outline",
    })),
  );
  const vertices = r.geometry.flat(2);
  const xs = vertices.map((p) => p[0]),
    zs = vertices.map((p) => p[1]);
  const x = Math.min(...xs),
    z = Math.min(...zs);
  const width = Math.max(...xs) - x,
    height = Math.max(...zs) - z;
  const ratio = Math.min(152 / width, 78 / height);
  const point = ([px, pz]: Position): Position => [
    82 + ratio * (px - x - width / 2),
    45 + ratio * (pz - z - height / 2),
  ];
  const traces = r.hits.flatMap((h) =>
    h.parts.map((points): Contour => ({ role: role(h), points })),
  );
  return [...shape, ...traces].map((c) => ({
    ...c,
    points: c.points.map(point),
  }));
}
export function noticeDocument(r: Risk, edition: number): DocumentData {
  if (!r.notice || r.outdated || r.conflict || !r.geometry || !r.template_id)
    throw Error("Revise novamente o lote e o responsável.");
  return {
    title: "Aviso preventivo",
    kind: "notice",
    subtitle: "Lote " + r.code + " · " + resultLabels[r.result],
    at: r.notice.reviewed_at,
    edition,
    classification: "Recorte do lote",
    ref: "Revisão " + r.geometry_version + " · " + stamp(r.notice.reviewed_at),
    location: r.code,
    sections: [
      { title: "", diagram: contours(r) },
      {
        title: "Conferir em campo",
        style: "alert",
        text: "Este recorte não autoriza escavação ou cravação.",
      },
      { title: "Orientação · Versão " + r.version, text: r.notice.instruction },
      {
        title: "Contato da Infraestrutura",
        style: "note",
        text: r.notice.contact,
      },
      {
        title: "Origem e precisão",
        style: "caption",
        text:
          "Planta " +
          r.base_revision.split("/")[0] +
          " · Plano local XZ · Sem escala para locação. " +
          precision(r) +
          ".",
      },
    ],
  };
}
