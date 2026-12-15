import { z } from "zod";
import { placeLabel } from "./agenda.ts";
import {
  accessible,
  findUnit,
  type Runtime,
  type Unit,
  type WindowQuery,
} from "./domain.ts";
import { add, speak, validDate } from "./language.ts";
import type { Candidate } from "./daily-sources.ts";

export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const count = z.number().int().nonnegative().safe();
export const day = z.string().refine(validDate);
export function when(today: string, date: string, time?: string | null) {
  const label =
    date === today
      ? "Hoje"
      : date === add(today, 1)
        ? "Amanhã"
        : date.slice(8) + "/" + date.slice(5, 7) + "/" + date.slice(0, 4);
  return label + (time ? ", " + time : "");
}

const eventSchema = z.object({
  id: z.string().uuid(),
  unit: z.string().uuid().nullable(),
  title: z.string().trim().min(1).max(180),
  place: z.string().max(150).nullable(),
  date: day,
  start: clock.nullable(),
  commissions: z.array(z.string().trim().min(1).max(120)).max(100),
  change: z
    .object({
      before: clock.nullable(),
      dateChanged: z.boolean(),
      placeChanged: z.boolean(),
    })
    .nullable(),
});
export async function appointments(
  rt: Runtime,
  since: string | null,
): Promise<Candidate[]> {
  const events = z
    .array(eventSchema)
    .max(101)
    .parse(
      await rt.auth.rpc("fenasoja_ai_daily_agenda", {
        _org: rt.org,
        _since: since,
      }),
    );
  return events.flatMap((event) => {
    const u = rt.scope?.units.find((u) => u.id === event.unit);
    if (event.unit ? !u?.member || !accessible(rt.scope, u) : !rt.scope?.agenda)
      return [];
    if (
      event.date < rt.today ||
      (event.date === rt.today && (!event.start || event.start < rt.time))
    )
      return [];
    return [appointment(rt, event, u)];
  });
}

function appointment(
  rt: Runtime,
  event: z.infer<typeof eventSchema>,
  u?: Unit,
): Candidate {
  const change = event.change;
  const query: WindowQuery = {
    from: event.date,
    until: add(event.date, 1),
    period: "day",
    filter: "mine",
    unitId: u?.id,
    event: event.id,
  };
  const slug = u && findUnit(u.slug)?.slug;
  const summit = slug === "soy-summit";
  const period = when(rt.today, event.date, event.start);
  const location = event.place?.trim() && placeLabel(event.place.trim());
  const days = (Date.parse(event.date) - Date.parse(rt.today)) / 86400000;
  const time = event.start;
  const minutes = (value: string) => +value.slice(0, 2) * 60 + +value.slice(3);
  const soon = time && days * 1440 + minutes(time) - minutes(rt.time) <= 60;
  const changeLabel = !change
    ? ""
    : change.dateChanged
      ? "Nova data"
      : time && change.before && change.before !== time
        ? "Passou de " + change.before + " para " + time
        : change.placeChanged
          ? "Novo local"
          : "Novo horário";
  const countdown =
    summit && days > 0
      ? days === 1
        ? "Falta 1 dia"
        : "Faltam " + days + " dias"
      : "";
  const detail =
    [changeLabel || countdown, location, !time && "Sem horário definido"]
      .filter(Boolean)
      .join(" · ") ||
    (summit ? "Encontro do Soy Summit" : "Próximo compromisso");
  return {
    theme: change ? "change" : summit ? "summit" : "agenda",
    priority: change ? 0 : soon ? 1 : days === 0 ? 2 : days === 1 ? 4 : 6,
    view: { kind: "agenda", query },
    explanation: event.commissions.length
      ? (event.commissions.length === 1
          ? "Comissão vinculada"
          : "Comissões vinculadas") +
        " · " +
        event.commissions.slice(0, 8).join(", ") +
        (event.commissions.length > 8
          ? " e mais " + (event.commissions.length - 8)
          : "") +
        "."
      : "Não encontrei uma comissão vinculada visível neste compromisso.",
    unit: u?.id,
    destination: { kind: "agenda", unit: slug, event: event.id },
    section: {
      kind: change ? "change" : "agenda",
      title: event.title,
      detail,
      date: event.date,
      start: time ?? undefined,
      source: "Agenda Fenasoja",
      scope: u?.name ?? "Minha agenda",
      period,
      action: change
        ? "Ver mudança"
        : summit
          ? "Ver encontro"
          : "Ver compromisso",
    },
    reading: speak(
      [u?.name, event.title, period, detail].filter(Boolean).join(". ") + ".",
    ),
  };
}

const task = z.object({
  total: count.positive(),
  pending: count.positive(),
  title: z.string().trim().min(1).max(140),
  date: day.nullable(),
  time: clock.nullable(),
  items: z.array(z.string().trim().min(1).max(100)).min(1).max(5),
});
export async function checklist(
  rt: Runtime,
  unit: Unit,
): Promise<Candidate | undefined> {
  const row = task.nullable().parse(
    await rt.auth.rpc("fenasoja_ai_daily_tasks", {
      _org: rt.org,
      _commission: unit.id,
    }),
  );
  if (
    !row ||
    row.pending > row.total ||
    Boolean(row.date) !== Boolean(row.time)
  )
    return;
  const deadline = row.date && row.time && row.date + "T" + row.time;
  const expired = deadline && deadline < rt.today + "T" + rt.time;
  const detail = row.date
    ? (expired ? "Prazo vencido" : "Prazo") +
      " · " +
      when(rt.today, row.date, row.time)
    : "Prazo ainda sem data";
  return {
    theme: "checklist",
    priority: row.date && row.date <= rt.today ? 3 : 5,
    unit: unit.id,
    view: { kind: "unit", id: unit.id, what: "tasks", year: 2028 },
    destination: {
      kind: "module",
      slug: "logistica",
      menu: "checklist",
      year: 2028,
      pending: true,
    },
    section: {
      kind: "checklist",
      title: row.title,
      pending: row.pending,
      total: row.total,
      detail,
      period: "Edição 2028",
      scope: unit.name,
      source: "Checklist",
      action: "Revisar checklist",
    },
    explanation:
      (row.pending > row.items.length
        ? "Primeiras cinco tarefas pendentes"
        : "Pendências de Logística") +
      " · " +
      row.items.join(", ") +
      ".",
    reading: speak(
      "No checklist de Logística, " +
        row.pending +
        " de " +
        row.total +
        (row.pending === 1 ? " item pendente. " : " itens pendentes. ") +
        row.title +
        ". " +
        detail +
        ".",
    ),
  };
}

const reservations = z.object({
  date: day.optional(),
  intervals: z.array(z.object({ from: clock, free: z.literal(false) })).max(1),
});
export async function reservation(
  rt: Runtime,
  space: "restaurante" | "arena",
): Promise<Candidate | undefined> {
  // 'next' in fenasoja_ai_venue only includes confirmed, blocking reservations.
  const data = reservations.parse(
    await rt.auth.rpc("fenasoja_ai_venue", {
      _org: rt.org,
      _space: space,
      _kind: "next",
      _day: rt.today,
      _start: null,
      _end: null,
    }),
  );
  const start = data.intervals[0]?.from;
  if (
    !data.date ||
    !start ||
    data.date + "T" + start < rt.today + "T" + rt.time
  )
    return;
  const title = space === "arena" ? "Arena Fenasoja" : "Restaurante Fenasoja";
  const period = when(rt.today, data.date, start);
  return {
    theme: "venue",
    priority: data.date === rt.today ? 2 : 5,
    view: { kind: "venue", query: { kind: "next", space, date: rt.today } },
    destination: { kind: "venue" },
    section: {
      kind: "agenda",
      date: data.date,
      start,
      period,
      title,
      detail: "Reserva confirmada",
      source: "Restaurante e Arena",
      scope: "Programação",
      action: "Ver programação",
    },
    reading: speak(title + ". Reserva confirmada. " + period + "."),
  };
}
