import { stamp } from "../domain";
import { type DocumentData, type Section } from "../documents/output";
import { conditions, qty, type Loan } from "./model";

/** Render the current custody position without fabricating an acknowledgment.
 * The file at handover remains the authoritative version. */
export function loanDocument(
  x: Loan,
  edition: number,
  at: string,
  receipt = false,
  proofs: string[] = [],
): DocumentData {
  const accepted = !!(x.issued_at && x.file_id);
  const draft = !x.template?.approved_at,
    cancelled = x.state === "cancelled";
  const copy = cancelled
    ? "Cancelado"
    : receipt
      ? "Conferência"
      : accepted
        ? "Via de consulta"
        : draft
          ? "Minuta"
          : "Para ciência";
  const open = x.lines.filter((l) => l.remaining > 0);
  const total = new Map<string, number>();
  for (const l of receipt ? open : x.lines)
    total.set(
      l.unit,
      (total.get(l.unit) ?? 0) + (receipt ? l.remaining : l.quantity),
    );
  const units = Array.from(total, ([unit, q]) => qty(q, unit));
  const unit = x.lines[0].unit,
    oneUnit = x.lines.every((l) => l.unit === unit);
  const totalIssued = x.lines.reduce((n, l) => n + l.quantity, 0);
  const back = x.returns
    .filter((l) => l.condition !== "lost")
    .reduce((n, l) => n + l.quantity, 0);
  const splitUnits = [
    {
      label: oneUnit ? "Entregue" : "Itens distintos",
      value: oneUnit ? qty(totalIssued, unit) : String(x.lines.length),
    },
    {
      label: oneUnit ? "Devolvido" : "Itens com saldo",
      value: oneUnit ? qty(back, unit) : String(open.length),
    },
  ];
  const main = receipt
    ? x.closed_at
      ? "Encerrada"
      : units.length === 1
        ? units[0]
        : open.length + " itens"
    : stamp(x.due_at).split(",")[0];
  const sections: Section[] = [
    {
      title: receipt ? "Saldo em poder do tomador" : "Itens para conferência",
      columns: [
        "Código",
        "Material e especificação",
        "Patrimônio",
        "Origem",
        receipt ? "Saldo" : "Quantidade",
        "Condição inicial",
      ],
      widths: [14, 24, 15, 16, 15, 16],
      numeric: [4],
      emphasize: [0, 4],
      rows: x.lines.map((l) => [
        l.code,
        [l.label, l.specification].filter(Boolean).join(" · "),
        l.asset_code,
        l.depot,
        qty(receipt ? l.remaining : l.quantity, l.unit),
        l.notes,
      ]),
    },
  ];
  if (receipt) {
    sections.push({
      title: "Devoluções e ocorrências",
      columns: [
        "Data",
        "Código",
        "Quantidade",
        "Condição",
        "Destino",
        "Conferente",
        "Observação",
      ],
      widths: [15, 12, 15, 13, 16, 13, 16],
      numeric: [2],
      emphasize: [2, 3],
      rows: x.returns.map((r) => {
        const l = x.lines.find((item) => item.id === r.loan_item_id);
        return [
          stamp(r.at),
          l?.asset_code || l?.code,
          qty(r.quantity, l?.unit ?? ""),
          conditions[r.condition],
          r.depot,
          r.author,
          r.notes,
        ];
      }),
    });
    sections.push({
      title: x.closed_at ? "Custódia encerrada" : "Devolução parcial",
      style: "caption",
      text: x.closed_at
        ? "Conferência concluída em " + stamp(x.closed_at) + "."
        : "Saldo a recolher até " + stamp(x.due_at) + ".",
    });
  } else {
    sections.push({
      title: x.template
        ? x.template.title + " · Versão " + x.template.version
        : "Termo em revisão",
      style: draft ? "alert" : "terms",
      text:
        x.template?.body ??
        "Sem modelo homologado. Esta minuta não permite a entrega do material.",
    });
  }
  if (proofs.length)
    sections.push({
      title: "Referências das fotos de conferência",
      text: proofs.join("\n"),
    });
  if (cancelled)
    sections.push({
      title: "Empréstimo cancelado",
      style: "alert",
      text: "Este documento não permite retirada.",
    });
  else if (receipt || (!accepted && !draft))
    sections.push({
      title: "Ciência",
      style: "signatures",
      text:
        "Data " +
        (receipt ? "da conferência" : "da entrega") +
        "      ______ / ______ / ____________               Hora      ______ h ______",
    });
  else if (accepted)
    sections.push({
      title: "Via aceita",
      style: "note",
      text: "Consulte o PDF original preservado no empréstimo. Este resumo não substitui a via aceita.",
    });
  return {
    title: receipt ? "Comprovante de devolução" : "Termo de empréstimo",
    kind: receipt ? "return" : "loan",
    edition,
    at,
    classification: copy,
    ref: x.code,
    location: x.code,
    subtitle: x.purpose,
    highlight: {
      label: receipt
        ? x.closed_at
          ? "Custódia"
          : "Com o tomador"
        : "Devolução prevista",
      value: main,
      detail: receipt
        ? "Retirada em " + stamp(x.issued_at)
        : "Até " + (stamp(x.due_at).split(", ")[1] ?? "o fim do dia"),
      secondary: receipt
        ? splitUnits
        : [
            {
              label: oneUnit ? "Quantidade" : "Itens distintos",
              value: oneUnit ? qty(totalIssued, unit) : String(x.lines.length),
            },
            {
              label: "Entrega",
              value: x.issued_at ? stamp(x.issued_at) : "A confirmar",
            },
          ],
    },
    facts: [
      { label: "Tomador", value: x.borrower },
      { label: "Responsável pela retirada", value: x.recipient },
      ...(receipt
        ? []
        : [
            { label: "Contato", value: x.contact },
            ...(x.template?.approved_at
              ? [
                  {
                    label: "Modelo aprovado em",
                    value: stamp(x.template.approved_at),
                  },
                ]
              : []),
          ]),
    ],
    sections,
  };
}
