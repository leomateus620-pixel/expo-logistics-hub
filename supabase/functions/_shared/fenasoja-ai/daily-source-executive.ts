import { z } from "zod";
import { aggregate, rows } from "./commercial.ts";
import { segmentName } from "./commercial-language.ts";
import { percent } from "./contract.ts";
import { add } from "./language.ts";
import { weekLabel, weekStart } from "./week.ts";
import { limited } from "./daily-source-limit.ts";
import { count, day } from "./daily-source-agenda.ts";
import type { Runtime } from "./domain.ts";
import type { Candidate } from "./daily-sources.ts";

const monthly = z.object({
  from: day,
  until: day,
  total: count,
  ranking: z.enum(["principal", "participations"]),
  leaders: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        count: count.positive(),
      }),
    )
    .max(100),
});
const month = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const quantity = (n: number, one: string, many: string) =>
  n + " " + (n === 1 ? one : many);
export function previousMonth(today: string) {
  const until = today.slice(0, 7) + "-01";
  return { from: add(until, -1).slice(0, 7) + "-01", until };
}

export async function closing(rt: Runtime): Promise<Candidate | undefined> {
  const expected = previousMonth(rt.today);
  const { from, until, total, ranking, leaders } = monthly.parse(
    await rt.auth.rpc("fenasoja_ai_daily_month", { _org: rt.org }),
  );
  if (
    from !== expected.from ||
    until !== expected.until ||
    leaders.some((l) => l.count > total || l.count !== leaders[0].count)
  )
    return;
  const period = month.format(new Date(from + "T12:00Z"));
  const detail = !total
    ? "Nenhum evento concluído no período."
    : !leaders.length
      ? "Sem comissões vinculadas."
      : ranking === "principal"
        ? "Comissão principal"
        : "Participações por comissão";
  const title = total === 1 ? "evento concluído" : "eventos concluídos";
  const summary =
    "Na agenda visível, em " + period + ", " + total + " " + title + ". ";
  const leaderText = !leaders.length
    ? ""
    : leaders.length > 3
      ? leaders.length +
        " comissões empataram na liderança, com " +
        leaders[0].count +
        " cada."
      : (leaders.length > 1 ? "Empate entre " : "Liderança de ") +
        leaders.map((l) => l.name).join(" e ") +
        ", com " +
        quantity(leaders[0].count, "evento", "eventos") +
        (leaders.length === 1 ? "" : " cada") +
        ".";
  return {
    theme: "closing",
    priority: 8,
    destination: { kind: "agenda", month: from.slice(0, 7) },
    section: {
      kind: "month",
      title,
      detail,
      period: period[0].toUpperCase() + period.slice(1),
      scope: "Eventos visíveis",
      source: "Agenda Fenasoja",
      action: "Conferir mês",
      total,
      ranking,
      leaders,
    },
    summary: (summary + leaderText).trim(),
    explanation:
      "Conto cada evento concluído uma vez, pela data de início. " +
      (leaders.length === 0
        ? ""
        : ranking === "principal"
          ? "O ranking considera a comissão principal."
          : "Uma comissão recebe uma participação por evento vinculado."),
  };
}

const movement = z.object({
  project: z.string().uuid(),
  from: day,
  day,
  sales: count,
  spaces: count,
  previous: count,
  opened: count,
  contracts: count.optional(),
});
async function weekly(rt: Runtime) {
  const {
    project,
    from,
    day: until,
    ...counts
  } = movement.parse(
    await rt.auth.rpc("fenasoja_ai_daily_sales", { _org: rt.org }),
  );
  if (
    project !== rt.scope?.project ||
    from !== weekStart("esta semana", rt.today) ||
    until !== rt.today ||
    counts.spaces < counts.sales ||
    (counts.sales === 0 && counts.spaces !== 0)
  )
    return;
  const period =
    from === until
      ? new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "long",
          timeZone: "UTC",
        }).format(new Date(from + "T12:00Z"))
      : weekLabel(from, add(until, 1), rt.today) +
        (from.slice(0, 4) === until.slice(0, 4)
          ? " de " + until.slice(0, 4)
          : "");
  return { period, counts };
}

export async function commercial(
  rt: Runtime,
  preferInternal: boolean,
): Promise<Candidate | undefined> {
  const s = rt.scope;
  if (!s || !rt.org) return;
  const internal = preferInternal && s.map && s.analytics && !!s.project;
  // A president assignment is an explicit grant for just one segment.
  // If its slug is ambiguous, leave the choice to the existing manual flow.
  const grant = !internal
    ? s.president.find(
        (p) =>
          segmentName(p.slug) &&
          s.president.filter((a) => a.slug === p.slug).length === 1,
      )
    : undefined;
  if (!internal && !grant) return;
  const query = {
    metric: "count" as const,
    dashboard: true,
    segment: grant?.slug,
    president: !!grant,
  };
  const [snapshot, history] = await Promise.all([
    rows(rt, query, "inventory", grant),
    internal && s.sales ? limited(weekly(rt), 700) : undefined,
  ]);
  if (!snapshot.length) return;
  // 'inventory' never asks for price, sale or financial fields.
  const stats = aggregate(snapshot);
  const total = stats.commercialLots,
    sold = stats.soldLots;
  if (!total) return;
  const scope = grant
    ? "Presidência · " + segmentName(grant.slug)
    : "Visão interna";
  const week = history?.counts;
  const label = week
    ? "Nesta semana, " +
      quantity(week.sales, "venda confirmada", "vendas confirmadas") +
      ", envolvendo " +
      quantity(week.spaces, "espaço", "espaços") +
      ". "
    : "";
  return {
    theme: grant ? "progress" : "commercial",
    priority: 7,
    view: { kind: "commercial", query },
    unit: grant?.commission_id,
    destination: {
      kind: "map",
      segment: grant?.slug,
      dashboard: true,
      president: !!grant,
    },
    section: {
      kind: "progress",
      title: grant
        ? percent(sold, total) + " dos espaços vendidos"
        : "Situação atual",
      detail:
        total === 1 ? "espaço comercializável" : "espaços comercializáveis",
      source: "Dashboard Comercial",
      scope,
      period: history?.period ?? "Situação atual",
      action: grant ? "Ver minha área" : "Abrir comercial",
      total,
      sold,
      open: stats.saleOpenLots,
      available: stats.availableLots,
      negotiating: stats.byStatus.IN_NEGOTIATION.lotCount,
      week,
    },
    summary:
      scope +
      ". " +
      label +
      "Agora, " +
      sold +
      " de " +
      total +
      (total === 1 ? " espaço comercializável" : " espaços comercializáveis") +
      (sold === 1 ? " está vendido." : " estão vendidos."),
    explanation:
      "A situação atual exclui cessões e espaços indisponíveis. " +
      (week
        ? "A semana começa na segunda-feira e considera vendas com assinatura comprovada. Cada pedido conta uma venda. A comparação vai até o mesmo dia e horário da semana anterior." +
          (week.contracts !== undefined
            ? " Contratos são documentos ativos dessas vendas."
            : "")
        : "Sem série semanal nesta consulta."),
  };
}
