import { number, stamp, type Params } from "../domain";
import { savePDF, type DocumentData } from "../documents/output";
export type Appliance = {
  id: string;
  name: string;
  quantity: number;
  power: number | null;
  unit: "W" | "kW";
  watts: number | null;
  voltage?: string;
  plate?: string;
  simultaneous?: boolean | null;
};
export interface Declaration {
  code: string;
  place: string;
  edition: number;
  company: string;
  declarant: string;
  version: number;
  at: string;
  accepted_at?: string;
  term?: string;
  term_version?: number;
  water: boolean;
  sewage: boolean;
  notes?: string;
  watts: number | null;
  partial: boolean;
  items: Appliance[];
}
export interface Review extends Declaration {
  id: string;
  point_id: string;
  previous_id?: string;
  current: boolean;
  latest: boolean;
  checks: {
    id: string;
    item_id: string;
    expected: number;
    observed: number;
    action_needed: string;
    at: string;
    actor_name?: string;
    observation?: string;
    file_id?: string;
  }[];
  reviews: {
    id: string;
    at: string;
    state: string;
    reviewer_name?: string;
    reason: string;
  }[];
}
export const loadStates: Record<string, string> = {
  pending: "Sem declaração",
  prepared: "Convite preparado",
  viewed: "Formulário aberto",
  submitted: "Devolvida",
  manual: "Compartilhamento manual",
  reminder: "Lembrete registrado",
  revoked: "Revogado",
  review: "Em revisão",
  accepted: "Aceita",
  rectify: "Retificação necessária",
  draft: "Rascunho",
};
export function milliwatts(item: Params) {
  const q = String(item.quantity ?? ""),
    p = String(item.power ?? "");
  if (
    !/^[1-9][0-9]{0,4}$/.test(q) ||
    !/^\d{1,9}([.]\d{1,3})?$/.test(p) ||
    Number(p) <= 0 ||
    !["W", "kW"].includes(String(item.unit))
  )
    return null;
  const [whole, decimal = ""] = p.split(".");
  return (
    BigInt(q) *
    BigInt(whole + decimal.padEnd(3, "0")) *
    (item.unit === "kW" ? 1000n : 1n)
  );
}
export function powerSum(items: Params[]) {
  const values = items.map(milliwatts);
  const partial = values.length === 0 || values.includes(null);
  const total = values.reduce<bigint>((n, w) => n + (w ?? 0n), 0n);
  return { partial, total: values.some((x) => x !== null) ? total : null };
}
export function wattsLabel(n: bigint | null) {
  if (n === null) return "Potência pendente";
  const fraction = String(n % 1000n)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return (
    (n / 1000n).toLocaleString("pt-BR") +
    (fraction ? "," + fraction : "") +
    " W"
  );
}
export const power = (n?: number | null) =>
  n == null ? "Potência pendente" : number(n, 3) + " W";
export function receiptDocument(d: Declaration): DocumentData {
  const notes = d.items.filter(
    (x) => x.plate || x.voltage || x.simultaneous != null,
  );
  const count = d.items.reduce((n, x) => n + x.quantity, 0);
  const sum = powerSum(d.items);
  const total = sum.total === null ? "Pendente" : wattsLabel(sum.total);
  const kw =
    sum.total == null
      ? ""
      : (sum.total / 1000000n).toLocaleString("pt-BR") +
        (sum.total % 1000000n
          ? "," +
            String(sum.total % 1000000n)
              .padStart(6, "0")
              .replace(/0+$/, "")
          : "");
  const known = d.watts != null && sum.total != null;
  const complete = known && !d.partial && !sum.partial;
  const circuit = d.code + " · " + d.place;
  return {
    edition: d.edition,
    title: "Declaração de carga",
    kind: "power",
    at: d.at,
    classification: d.accepted_at ? "Comprovante" : "Rascunho",
    subtitle: circuit,
    ref: "Versão " + d.version,
    location: d.code,
    highlight: {
      label: complete
        ? "Potência instalada declarada"
        : "Declaração incompleta",
      value: known ? kw : "Pendente",
      unit: known ? "kW" : undefined,
      detail:
        (known ? (complete ? "" : "Parcial · ") + total + "  /  " : "") +
        count +
        (count === 1 ? " aparelho" : " aparelhos"),
      secondary: [
        { label: "Água", value: d.water ? "Sim" : "Não" },
        { label: "Esgoto", value: d.sewage ? "Sim" : "Não" },
      ],
    },
    facts: [
      { label: "Empresa", value: d.company },
      { label: "Declarante", value: d.declarant },
    ],
    sections: [
      {
        title: "Equipamentos",
        columns: ["Equipamento", "Quantidade", "Potência unitária", "Subtotal"],
        rows: d.items.map((x) => [
          x.name,
          x.quantity,
          x.power == null ? "Pendente" : number(x.power, 3) + " " + x.unit,
          x.watts == null ? "Pendente" : power(x.watts),
        ]),
        widths: [38, 15, 23, 24],
        numeric: [1, 2, 3],
        emphasize: [0, 3],
        weights: d.items.map((x) =>
          d.watts && x.watts ? x.watts / d.watts : 0,
        ),
        total: [
          complete ? "Potência instalada" : "Soma parcial",
          count,
          "",
          total,
        ],
      },
      ...(notes.length
        ? [
            {
              title: "Informações de placa e uso",
              widths: [29, 17, 30, 24],
              columns: ["Equipamento", "Tensão", "Placa", "Uso simultâneo"],
              rows: notes.map((x) => [
                x.name,
                x.voltage,
                x.plate,
                x.simultaneous == null
                  ? "Não informado"
                  : x.simultaneous
                    ? "Sim"
                    : "Não",
              ]),
            },
          ]
        : []),
      ...(d.notes
        ? [{ title: "Observações do declarante", text: d.notes }]
        : []),
      ...(d.term
        ? [
            {
              title: "Termo da declaração · Versão " + d.term_version,
              text: d.term,
              style: "terms" as const,
            },
          ]
        : []),
      {
        title: d.accepted_at
          ? "Aceite registrado"
          : "Recebida para conferência",
        style: d.accepted_at ? "accepted" : "alert",
        text: d.accepted_at
          ? d.declarant +
            " confirmou a versão " +
            d.version +
            " em " +
            stamp(d.accepted_at) +
            " pelo convite individual do ponto."
          : "Rascunho recebido em " +
            stamp(d.at) +
            ". A equipe conferirá os dados antes do aceite.",
      },
      {
        title: "Análise técnica",
        style: "caption",
        text: "A potência foi informada pelo declarante. A avaliação da instalação cabe ao profissional responsável.",
      },
    ],
  };
}
export const downloadDeclaration = async (d: Declaration) =>
  savePDF(receiptDocument(d), "declaracao-" + d.code + "-v" + d.version);
