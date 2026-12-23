import { money, number, reasons, services, stamp, type Scope } from "../domain";
import {
  csv,
  type DocumentData,
  type Highlight,
  type Section,
} from "../documents/output";
import { type Comparison } from "./compare";
import { recommendations } from "./insights";
import {
  activeStates,
  canRead,
  cellText,
  distribution,
  label,
  labels,
  periodLabel,
  priorities,
  ratio,
  sample,
  scopeLabel,
  serviceText,
  stateText,
  subsets,
  times,
  unitNames,
  type Area,
  type Cell,
  type Extract,
  type Kind,
  type Report,
  type Slice,
  type WindowFilter,
} from "./model";
import { cutoff, ledger, simulate, type Plan } from "./series";

export const bookNames = {
  resumo: "Resumo executivo",
  atendimento: "Atendimento e prioridades",
  equipes: "Dimensionamento de equipe",
  obras: "Obras e orçamento",
  materiais: "Compras e inventário",
  redes: "Redes e medidores",
  controle: "Documentos e ofícios",
  comparar: "Comparação entre edições",
  final: "Relatório gerencial final",
};
export type Mode = Area | "final";
export interface Context {
  edition: number;
  filter: WindowFilter;
  at: string;
  revision: number;
}
export interface Table {
  title: string;
  columns: string[];
  rows: Cell[][];
  note?: string;
  units?: string;
  numeric?: number[];
  total?: Cell[];
  bars?: boolean;
}
export interface Book {
  title: string;
  purpose: string;
  highlight: Highlight;
  tables: Table[];
  info?: string[];
}
export function annexes(scope: Scope, mode: Mode): Slice[] {
  const groups: Partial<Record<Mode, Slice[]>> = {
    atendimento: [
      { section: "received" },
      { section: "completed" },
      { section: "pending" },
      { section: "reasons" },
    ],
    equipes: [{ section: "shifts" }],
    obras: [
      { section: "portfolio" },
      { section: "milestones" },
      { section: "finance", subset: "approved" },
      { section: "finance" },
      { section: "finance", subset: "committed" },
    ],
    materiais: [
      { section: "procurement" },
      { section: "stock" },
      { section: "loans" },
    ],
    redes: [
      { section: "power" },
      { section: "entries" },
      { section: "meters" },
      { section: "readings" },
      { section: "networks" },
    ],
    controle: [{ section: "prevention" }, { section: "office" }],
  };
  if (mode === "final")
    return Object.values(groups)
      .flat()
      .filter((x) => canRead(scope, x.section));
  return (groups[mode] ?? []).filter((x) => canRead(scope, x.section));
}
function note(x: Slice, d: Extract) {
  return [
    d.clock,
    scopeLabel(x),
    d.total + " registros",
    d.units,
    x.section === "stock"
      ? "Reposição a avaliar desconta pedidos por receber e saldo livre da falta, com mínimo zero por variante."
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
function sum(rows: Cell[][], i: number) {
  const values = rows
    .map((r) => r[i])
    .filter((v): v is number => typeof v === "number");
  return values.length
    ? Math.round(values.reduce((s, n) => s + n, 0) * 1e6) / 1e6
    : null;
}
function aggregated(d: Extract, rows: Cell[][]) {
  const leading =
    d.section === "stock"
      ? 3
      : d.section === "loans"
        ? 4
        : d.section === "milestones"
          ? 8
          : -1;
  if (leading < 0) return [];
  const scope = rows.filter((r) => r[leading] != null);
  const units = [...new Set(scope.map((row) => row[leading]))];
  const measures =
    d.section === "stock"
      ? [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19]
      : d.section === "loans"
        ? [7, 8, 9, 10, 11]
        : [9, 10, 11, 12];
  return !units.length
    ? []
    : [
        {
          title: "Totais por unidade · " + labels[d.section],
          columns: ["Unidade", ...measures.map((i) => d.columns[i])],
          rows: units.map((unit) => {
            const part = scope.filter((r) => r[leading] === unit);
            return [unit, ...measures.map((i) => sum(part, i))];
          }),
        },
      ];
}
export function extractTables(x: Slice, d: Extract): Table[] {
  const rows = d.rows.map((r) => r.cells);
  const numeric = d.columns
    .map((_, i) => i)
    .filter((i) => rows.some((r) => typeof r[i] === "number"));
  const totals: Partial<Record<Kind, number[]>> = {
    finance: [d.columns.length - 1],
    meters: [2, 3, 4, 5, 6, 7],
    power: [6, 7, 8, 9],
    procurement: [5, 6],
    shifts: [4, 5, 6],
  };
  const indexes = totals[d.section];
  const total =
    indexes && rows.length
      ? d.columns.map((_, i) =>
          i === 0 ? "Total" : indexes.includes(i) ? sum(rows, i) : null,
        )
      : undefined;
  return [
    {
      title: label(x),
      columns: d.columns,
      rows,
      numeric,
      total,
      units: d.units,
      note: note(x, d),
    },
    ...aggregated(d, rows),
  ];
}
export function detailBook(x: Slice, d: Extract): Book {
  const tables = extractTables(x, d),
    total = tables[0].total;
  const sum = total?.at(-1);
  return {
    title: label(x),
    purpose: d.clock,
    highlight: {
      label: "Registros no extrato",
      value: number(d.total),
      detail: d.units,
      secondary:
        sum != null && x.section === "finance"
          ? [{ label: "Total", value: money(Number(sum)) }]
          : sum != null && x.section === "meters"
            ? [{ label: "Faltam", value: number(Number(sum)) }]
            : undefined,
    },
    tables,
  };
}
export function comparisonBook(c: Comparison): Book {
  return {
    title: bookNames.comparar,
    purpose: c.reference,
    highlight: {
      label: "Edições em análise",
      value: c.active + " e " + c.source,
      detail: c.periods.label,
    },
    info: c.notes.slice(1),
    tables: [
      {
        title: "Indicadores",
        columns: [
          "Indicador",
          "Unidade",
          String(c.active),
          String(c.source),
          "Diferença",
          "Cobertura",
        ],
        numeric: [2, 3, 4],
        rows: c.rows.map((r) => [
          r.name,
          r.unit,
          r.a,
          r.b,
          r.diff,
          r.hint ?? null,
        ]),
        note: "Edição atual menos referência. Variações de avanço em pontos percentuais. Traço indica ausência de base.",
      },
    ],
  };
}
function service(v: Report, full: boolean): Table[] {
  const rows: Table[] = [
    {
      title: "Movimento de pedidos",
      columns: ["Indicador", "Quantidade", "Critério"],
      numeric: [1],
      rows: [
        [
          "Pedidos recebidos",
          v.received,
          "Abertura no período, sem duplicatas",
        ],
        [
          "Contatos consolidados",
          v.consolidated,
          "Registros adicionais conciliados",
        ],
        [
          "Conclusões no período",
          v.completed,
          "Inclusive pedidos de antes do início",
        ],
        [
          "Concluídos entre os recebidos",
          v.cohort_done,
          ratio(v.cohort_done, v.received) + " · Base de " + v.received,
        ],
        ["Visitas realizadas", v.visits, "Chegadas efetivas no período"],
        ["Pedidos com retorno", v.returns, "Ao menos uma nova visita"],
        [
          "Solução na primeira visita",
          v.first_resolved,
          ratio(v.first_resolved, v.first_closed) +
            " · Encerradas na primeira visita: " +
            v.first_closed,
        ],
        ["Pendências", v.pending, "Em aberto no corte"],
        ["Fila inicial", v.initial_queue, "Aguardando despacho no início"],
        ["Fila no corte", v.queue, "Aguardando despacho no corte"],
        [
          "Pico da fila",
          Math.max(v.initial_queue, ...v.hours.map((h) => h.peak)),
          "Maior fila simultânea",
        ],
      ],
    },
    {
      title: "Distribuição de pendências",
      columns: ["Situação no corte", "Pedidos"],
      numeric: [1],
      bars: true,
      rows: activeStates.map((k) => [stateText(k), v.states[k] ?? 0]),
      total: ["Total", v.pending],
    },
  ];
  if (!full) return rows;
  const series = ledger(v);
  const groups = (name: string, filter: Parameters<typeof distribution>[1]) => {
    const g = distribution(v.distribution, filter);
    return [name, g.received, g.completed, g.pending, g.queued];
  };
  rows.push(
    {
      title: "Volume por serviço",
      columns: ["Serviço", "Abertura", "Conclusão", "Pendentes", "Na fila"],
      rows: Object.entries(services).map(([id, n]) =>
        groups(n, (x) => x.service === id),
      ),
    },
    {
      title: "Volume por prioridade no corte",
      columns: ["Prioridade", "Abertura", "Conclusão", "Pendentes", "Na fila"],
      rows: priorities.map((n, i) => groups(n, (x) => x.priority === i)),
    },
    {
      title: "Tempos de atendimento",
      columns: ["Etapa", "Amostra", "Média (s)", "Mediana (s)", "P90 (s)"],
      units: "Segundos",
      rows: times.map((k) => [labels[k], ...sample(v[k])]),
      note: "Amostra zero significa sem medição. P90 abrange 90% dos registros.",
    },
    {
      title: "Visitas impedidas",
      columns: ["Causa", "Ocorrências"],
      rows: Object.entries(v.reasons).map(([k, n]) => [
        reasons[k as keyof typeof reasons],
        n,
      ]),
      bars: true,
    },
    {
      title: "Curva por dia e hora",
      columns: [
        "Dia e hora",
        "Entradas",
        "Visitas",
        "Conclusões",
        "Fila inicial",
        "Pico",
        "Fila final",
      ],
      rows: series.map((r) => [
        r.hour.slice(8, 10) +
          "/" +
          r.hour.slice(5, 7) +
          "/" +
          r.hour.slice(0, 4) +
          " " +
          r.hour.slice(-2) +
          "h",
        r.arrivals,
        r.visits,
        r.completions,
        r.start,
        r.peak,
        r.end,
      ]),
      total: [
        "Período",
        v.received,
        v.visits,
        v.completed,
        v.initial_queue,
        Math.max(v.initial_queue, ...series.map((r) => r.peak)),
        v.queue,
      ],
      note: "Mostramos as horas com movimento. Horas sem evento mantêm o saldo anterior e têm zero entradas, visitas e conclusões.",
    },
  );
  return rows;
}
function staffing(v: Report, p?: Plan): Table[] {
  const out: Table[] = [
    {
      title: "Tempo por equipe e classe de serviço",
      columns: [
        "Equipe",
        "Serviço",
        "Amostra",
        "Média (s)",
        "Mediana (s)",
        "P90 (s)",
      ],
      rows: v.teams.map((t) => [
        t.name,
        serviceText(t.service),
        ...sample(t.duration),
      ]),
      note: "Do início do serviço ou da chegada ao encerramento. Sem amostra não há medição.",
    },
  ];
  const result = p && simulate(p);
  if (result?.needed && p)
    out.push({
      title: "Simulação de reforço",
      columns: ["Premissa ou resultado", "Valor"],
      rows: [
        ["Visitas previstas", Number(p.demand)],
        ["Minutos por visita", Number(p.minutes)],
        ["Janela em horas", Number(p.length)],
        ["Tempo disponível (%)", Number(p.utilization)],
        ["Equipes previstas", p.crews ? Number(p.crews) : null],
        ["Visitas inteiras por equipe", result.capacity],
        ["Equipes necessárias", result.needed],
        ["Reforço", result.more ?? null],
      ],
      note: "Hipótese de uma visita por vez. Capacidade por equipe arredondada para baixo e equipes necessárias para cima. Não há garantia de atendimento.",
    });
  return out;
}
function works(v: Report, full: boolean): Table[] {
  const p = v.portfolio,
    f = v.finance;
  const tables: Table[] = [
    {
      title: "Obras e avanço físico",
      columns: ["Indicador", "Resultado", "Unidade"],
      rows: [
        ["Carteira", p.total, "obras"],
        ["Ativas", p.active, "obras"],
        ["Críticas", p.critical, "obras distintas"],
        ["Em atraso", p.overdue, "obras"],
        ["A recolher", p.collection, "obras"],
        ["Com medição", p.measured, "obras"],
        ["Avanço médio", p.progress, "%"],
      ],
      note: "Média simples das obras medidas e não canceladas, com os pesos aprovados dentro de cada obra.",
    },
  ];
  if (f) {
    tables.push({
      title: "Orçamento e execução",
      columns: ["Posição", "Valor (R$)"],
      units: "BRL",
      rows: [
        ["Orçamento aprovado", f.approved],
        ["Gasto reconhecido líquido", f.executed],
        ["Saldo orçamentário", f.balance],
        ["Compromissos em aberto", f.committed],
        ["Saldo após compromissos", f.free],
        ["Em estudo", f.study],
      ],
      note: "Realizado por competência no intervalo. Orçamento vigente e compromissos no corte. Sem orçamento informado, os saldos ficam sem base.",
    });
    if (full)
      tables.push(
        {
          title: "Realizado por disciplina",
          columns: ["Disciplina", "Valor (R$)"],
          rows: f.by_discipline.map((k) => [k.label, k.amount]),
          total: ["Total", f.executed],
        },
        {
          title: "Realizado por fornecedor",
          columns: ["Fornecedor", "Valor (R$)"],
          rows: f.by_supplier.map((k) => [k.label, k.amount]),
          total: ["Total", f.executed],
        },
      );
  }
  return tables;
}
function materials(v: Report): Table[] {
  const p = v.procurement,
    b = v.stock,
    tables: Table[] = [];
  if (p)
    tables.push({
      title: "Pedidos e entregas",
      columns: ["Indicador", "Quantidade"],
      rows: [
        ["Fornecedores", p.suppliers],
        ["Pedidos", p.orders],
        ["Por receber", p.open],
        ["Em atraso", p.late],
      ],
    });
  if (b)
    tables.push(
      {
        title: "Posição de materiais",
        columns: ["Indicador", "Variantes"],
        rows: [
          ["Em falta", b.pending],
          ["Fora do depósito", b.field],
          ["Devolução vencida", b.overdue],
          ["Contagem incompleta", b.unreviewed],
        ],
      },
      {
        title: "Movimento e saldos por unidade",
        columns: ["Medida", "Unidade", "Quantidade"],
        rows: b.by_unit.flatMap((u) =>
          (Object.keys(unitNames) as (keyof typeof unitNames)[]).map((k) => [
            unitNames[k],
            u.unit,
            u[k],
          ]),
        ),
        note: "Movimentos no intervalo e saldo no corte. Depósitos compartilhados entre setores.",
      },
    );
  return tables;
}
function networks(v: Report): Table[] {
  const p = v.power;
  return p
    ? [
        {
          title: "Cobertura de energia",
          columns: ["Indicador", "Quantidade", "Cobertura"],
          rows: [
            ["Pontos elegíveis", p.eligible, "Ocupação vigente"],
            [
              "Declarações completas",
              p.complete,
              ratio(p.complete, p.eligible) + " dos pontos",
            ],
            ["Declarações pendentes", p.undeclared, "Pontos"],
            ["Pontos sem plano", p.unplanned, "Pontos"],
            [
              "Entradas aprovadas",
              p.approved,
              ratio(p.approved, p.entries) + " de " + p.entries + " entradas",
            ],
            [
              "Medidores instalados",
              p.installed,
              ratio(p.installed, p.required) +
                " de " +
                p.required +
                " exigidos",
            ],
            ["Medidores faltantes", p.shortage, "Picos por tipo"],
          ],
        },
      ]
    : [];
}
function controls(v: Report): Table[] {
  const out: Table[] = [];
  for (const section of ["prevention", "office"] as const) {
    const field = v[section] as Record<string, number> | undefined;
    if (field)
      out.push({
        title: labels[section],
        columns: ["Situação", "Quantidade"],
        rows: Object.entries(subsets[section]!).map(([k, name]) => [
          name,
          field[k],
        ]),
        note:
          section === "prevention"
            ? "Vigência de hoje. Os pendentes incluem requisitos recusados."
            : "Data do documento e situação atual. Atrasos podem coincidir com outras etapas.",
      });
  }
  return out;
}
export function assemble(mode: Mode, v: Report, p?: Plan): Book {
  const summary = mode === "resumo" || mode === "final";
  const tables: Table[] = [];
  const highlight: Highlight = {
    label: "Pedidos recebidos",
    value: number(v.received),
    detail:
      v.cohort_done +
      " concluídos entre os recebidos · " +
      ratio(v.cohort_done, v.received),
    secondary: [
      { label: "Conclusões", value: number(v.completed) },
      { label: "Na fila", value: number(v.queue) },
      { label: "Obras críticas", value: number(v.portfolio.critical) },
    ],
  };
  if (summary) {
    const tips = recommendations(v);
    tables.push({
      title: "Pendências transferíveis e recomendações",
      columns: ["Frente", "Evidência", "Encaminhamento", "Equipe indicada"],
      rows: tips.map((t) => [t.topic, t.reason, t.action, t.owner]),
      note: "Responsáveis sugeridos por função. A distribuição do trabalho depende de confirmação.",
    });
  }
  if (summary || mode === "atendimento")
    tables.push(...service(v, mode !== "resumo"));
  if (mode === "equipes" || mode === "final") {
    tables.push(...staffing(v, p));
    if (mode === "equipes")
      Object.assign(highlight, {
        label: "Visitas realizadas",
        value: number(v.visits),
        detail: v.service.n + " medições de serviço",
        secondary: [
          { label: "Fila no corte", value: number(v.queue) },
          { label: "Com retorno", value: number(v.returns) },
        ],
      });
  }
  if (summary || mode === "obras") {
    tables.push(...works(v, mode !== "resumo"));
    if (!summary)
      Object.assign(highlight, {
        label: "Obras ativas",
        value: number(v.portfolio.active),
        detail: v.portfolio.measured + " com medição",
        secondary: [
          { label: "Críticas", value: number(v.portfolio.critical) },
          { label: "Em atraso", value: number(v.portfolio.overdue) },
        ],
      });
  }
  if (summary || mode === "materiais") {
    tables.push(...materials(v));
    if (!summary)
      Object.assign(highlight, {
        label: "Variantes em falta",
        value: number(v.stock?.pending),
        detail: "Por unidade de medida",
        secondary: [
          { label: "Sem contagem", value: number(v.stock?.unreviewed) },
        ],
      });
  }
  if (summary || mode === "redes") {
    tables.push(...networks(v));
    if (!summary)
      Object.assign(highlight, {
        label: "Pontos elegíveis",
        value: v.power ? number(v.power.eligible) : "Medidores",
        detail: "Ocupação vigente",
        secondary: v.power
          ? [
              { label: "Entradas", value: number(v.power.entries) },
              { label: "Déficit", value: number(v.power.shortage) },
            ]
          : undefined,
      });
  }
  if (summary || mode === "controle") {
    tables.push(...controls(v));
    if (!summary)
      Object.assign(highlight, {
        label: v.prevention ? "Requisitos aplicáveis" : "Ofícios",
        value: number(v.prevention?.applicable ?? v.office?.all),
        detail: "Situação atual",
        secondary: undefined,
      });
  }
  return {
    title: bookNames[mode],
    purpose: "Infraestrutura · Indicadores e registros autorizados",
    highlight,
    tables,
  };
}
function metadata(c: Context, b: Book) {
  const { filter: f } = c;
  return [
    ["Relatório", b.title],
    ["Edição", String(c.edition)],
    ["Setor", f.sector || "Todos os setores"],
    ["Período", periodLabel(f)],
    ["Corte exclusivo", stamp(cutoff(f, c.at))],
    ["Fonte", "Infraestrutura · revisão " + c.revision],
    ["Atualização", "Confirmada pelo servidor"],
    ["Início inclusivo", f.from ? stamp(f.from) : "Sem limite inicial"],
    ["Fim exclusivo", f.to ? stamp(f.to) : "Sem limite final"],
    ["Serviço", f.service ? serviceText(f.service) : "Todos"],
    [
      "Contagem",
      b.tables.reduce((n, t) => n + t.rows.length, 0) + " linhas de relatório",
    ],
  ];
}
export function spreadsheet(c: Context, b: Book) {
  const data: Cell[][] = [...metadata(c, b), ["Critério", b.purpose]];
  b.info?.forEach((x) => data.push(["Observação", x]));
  for (const t of b.tables) {
    data.push(
      [],
      [t.title, t.units ?? "", t.rows.length, "linhas"],
      t.columns,
      ...t.rows,
    );
    if (t.total) data.push(t.total);
    if (t.note) data.push(["Critério", t.note]);
  }
  return csv(data);
}
function toSections(t: Table): Section[] {
  if (!t.rows.length && !t.total)
    return [
      {
        title: t.title,
        text: "Nenhum registro neste recorte.",
        caption: t.note,
      },
    ];
  const numeric =
    t.numeric ??
    t.columns.flatMap((_, i) =>
      t.rows.some((r) => typeof r[i] === "number") ? [i] : [],
    );
  const cols = t.columns.map((_, i) => i);
  // Repeat a stable row number as well as the first field. Several lines can
  // share a protocol, date, equipment type or work name.
  const groups: number[][] = [];
  if (cols.length <= 7) groups.push(cols);
  else
    for (let i = 1; i < cols.length; i += 5)
      groups.push([0, ...cols.slice(i, i + 5)]);
  return groups.map((fields, i) => {
    const repeat = groups.length > 1;
    const render = (row: Cell[], j?: number) =>
      fields.map((k) => {
        const value = cellText(row[k], t.columns[k]);
        return k === 0 && repeat && j != null ? j + 1 + ". " + value : value;
      });
    const names = fields.map((k) => t.columns[k]);
    const widths = fields.map((k) =>
      k === 0
        ? 1.65
        : numeric.includes(k)
          ? 1
          : t.columns[k].length > 10
            ? 1.45
            : 1.3,
    );
    const largest = t.bars
      ? Math.max(1, ...t.rows.map((r) => Number(r[1])))
      : 1;
    return {
      title: t.title + (repeat ? " · " + (i + 1) + " de " + groups.length : ""),
      columns: names,
      widths,
      numeric: fields.flatMap((k, n) => (numeric.includes(k) ? [n] : [])),
      emphasize: [0],
      rows: t.rows.map(render),
      total: t.total && render(t.total),
      weights: t.bars ? t.rows.map((r) => Number(r[1]) / largest) : undefined,
      caption: i === groups.length - 1 ? t.note : undefined,
    };
  });
}
export function documentData(c: Context, b: Book): DocumentData {
  const metadataRows = metadata(c, b);
  const facts = [
    metadataRows[3],
    metadataRows[2],
    metadataRows[4],
    metadataRows[6],
  ];
  if (c.filter.service) facts.push(metadataRows[9]);
  return {
    title: b.title,
    kind: "report",
    classification: "Relatório interno",
    edition: c.edition,
    ref: "Edição " + c.edition + " · Revisão " + c.revision,
    at: c.at,
    subtitle: b.purpose,
    highlight: b.highlight,
    facts: facts.map(([label, value]) => ({ label, value })),
    sections: [
      ...(b.info ?? []).map((text) => ({
        title: text,
        style: "caption" as const,
      })),
      ...b.tables.flatMap(toSections),
      {
        title: "Base de cálculo",
        style: "caption",
        text: [
          "Infraestrutura · Revisão " + c.revision,
          metadataRows[10][1],
          "Início inclusivo e fim exclusivo",
          "Valores monetários em reais (BRL)",
        ].join(" · "),
      },
    ],
  };
}
