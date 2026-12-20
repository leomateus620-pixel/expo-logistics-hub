import { isCompletedEvent } from "@/lib/cronograma-dashboard-selectors";
import { normalizeKey } from "@/lib/cronograma-commission-distribution";
import {
  eventOverlapsRange,
  formatEventPeriod,
  getEventPeriod,
} from "@/lib/cronograma-event-period";
import { CRONOGRAMA_LOCATION_OPTIONS } from "@/lib/cronograma-location-options";
import { matchesCronogramaLocation } from "@/lib/cronograma-agenda-mode";
import {
  getEventCommissionItems,
  splitEventResponsibles,
  type CommissionItem,
} from "../eventRelations";
import type { CronogramaEvent, CronogramaSubevent } from "../types";

export const emptyReportFilters = {
  commission: "",
  location: "",
  from: "",
  to: "",
};
export type ReportFilters = typeof emptyReportFilters;
type Option = { key: string; label: string };
const noCommission = { key: "none", label: "Sem comissão informada" };
const noLocation = { key: "none", label: "Sem local informado" };
const collator = new Intl.Collator("pt-BR", { numeric: true });
const compare = collator.compare;

function locationOf(event: CronogramaEvent): Option {
  const official = CRONOGRAMA_LOCATION_OPTIONS.find(({ code }) =>
    matchesCronogramaLocation(event, code),
  );
  if (official) return { key: "code:" + official.code, label: official.label };
  const label = event.location?.trim();
  if (!label) return noLocation;
  return {
    key: event.locationCode
      ? "code:" + event.locationCode
      : "text:" + normalizeKey(label),
    label,
  };
}

// Only exact, unambiguous aliases can connect historical labels to registered units.
function commissionResolver(items: CommissionItem[]) {
  const slugs = new Map<string, string | null>();
  const names = new Map<string, string | null>();
  const labels = new Map<string, string>();
  function register(
    index: Map<string, string | null>,
    alias: string,
    key: string,
  ) {
    if (!index.has(alias)) index.set(alias, key);
    else if (index.get(alias) !== key) index.set(alias, null);
  }
  for (const { id, slug } of items) {
    if (id && slug) register(slugs, slug, "id:" + id);
  }
  function identity({ id, slug }: CommissionItem) {
    if (id) return "id:" + id;
    if (slug) return slugs.get(slug) ?? "slug:" + slug;
  }
  function labelOf({ slug, label }: CommissionItem) {
    return slug === "ccpf" || normalizeKey(label) === "ccpf"
      ? "CCPF · Conselho Consultivo Permanente FENASOJA"
      : label;
  }
  for (const item of items) {
    const key = identity(item);
    if (!key) continue;
    register(names, normalizeKey(item.label), key);
    const current = labels.get(key);
    if (
      !current ||
      current === item.slug ||
      (item.id && item.label !== item.slug && item.label !== "Comissão")
    ) {
      labels.set(key, labelOf(item));
    }
  }
  return (links: CommissionItem[]) => {
    const found = new Map<string, Option>();
    for (const item of links) {
      const name = normalizeKey(item.label);
      const key = identity(item) ?? names.get(name) ?? "text:" + name;
      found.set(key, { key, label: labels.get(key) ?? labelOf(item) });
    }
    return [...found.values()];
  };
}

function subeventLinks(event: CronogramaSubevent) {
  const tasks = [...(event.actions ?? []), ...(event.provisions ?? [])];
  const commissions = getEventCommissionItems(event);
  for (const task of tasks) {
    if (task.commissionName || task.commissionSlug) {
      commissions.push(
        ...getEventCommissionItems({
          commission: task.commissionName ?? undefined,
          commissionSlug: task.commissionSlug ?? undefined,
        }),
      );
    }
  }
  return { event, commissions };
}

function options(items: Option[]) {
  return [...new Map(items.map((item) => [item.key, item])).values()].sort(
    (a, b) => compare(a.label, b.label),
  );
}

/** Input is the authorized, merged agenda after the mode filter, before dashboard filters. */
export function indexAgendaReport(events: CronogramaEvent[]) {
  const seen = new Set<string>();
  const entries = [];
  for (const event of events) {
    if (!isCompletedEvent(event) || seen.has(event.id)) continue;
    seen.add(event.id);
    const subevents = (event.subevents ?? [])
      .filter(
        (sub) =>
          sub.status !== "cancelled" &&
          sub.status !== "rescheduled" &&
          sub.storage !== "queued",
      )
      .map(subeventLinks);
    entries.push({
      event,
      commissions: getEventCommissionItems(event),
      subevents,
    });
  }
  const resolve = commissionResolver(
    entries.flatMap((entry) => [
      ...entry.commissions,
      ...entry.subevents.flatMap((sub) => sub.commissions),
    ]),
  );
  const rows = entries
    .map((entry) => {
      const commissions = resolve(entry.commissions);
      const subevents = entry.subevents.map((sub) => ({
        event: sub.event,
        commissions: resolve(sub.commissions),
      }));
      const all = [
        ...commissions,
        ...subevents.flatMap((sub) => sub.commissions),
      ];
      return {
        event: entry.event,
        commissions,
        subevents,
        location: locationOf(entry.event),
        areas: all.length ? all : [noCommission],
      };
    })
    .sort(
      ({ event: a }, { event: b }) =>
        (a.date || "z").localeCompare(b.date || "z") ||
        (a.startTime || "z").localeCompare(b.startTime || "z") ||
        compare(a.title, b.title) ||
        a.id.localeCompare(b.id),
    );
  return {
    rows,
    commissions: options(rows.flatMap((row) => row.areas)),
    locations: options(rows.map((row) => row.location)),
  };
}

type ReportIndex = ReturnType<typeof indexAgendaReport>;

export function selectAgendaReport(index: ReportIndex, filters: ReportFilters) {
  const { commission, location, from, to } = filters;
  const invalid = Boolean(from && to && from > to);
  const rows = invalid
    ? []
    : index.rows.filter(
        (row) =>
          (!commission || row.areas.some((area) => area.key === commission)) &&
          (!location || location === row.location.key) &&
          (!(from || to) || eventOverlapsRange(row.event, from, to)),
      );
  return { rows, invalid };
}

export function reportFilename({ from, to }: ReportFilters) {
  const period =
    from && to
      ? from + "-a-" + to
      : from
        ? "desde-" + from
        : to
          ? "ate-" + to
          : "todo-periodo";
  return "agenda-fenasoja-realizados-" + period + ".pdf";
}

export type ReportField = [label: string, value: string];

function peopleFields(event: CronogramaSubevent, main: boolean): ReportField[] {
  const { responsible, responsibles, guests } = splitEventResponsibles(event);
  const fields: ReportField[] = [];
  const add = (label: string, names: string[]) => {
    if (names.length) fields.push([label, names.join(" · ")]);
  };
  if (main || responsible)
    fields.push(["Responsáveis", responsible?.label || "Não informado"]);
  add(
    "Corresponsáveis",
    responsibles.slice(1).map((item) => item.label),
  );
  const internal = guests
    .filter((item) => !item.isExternal)
    .map((item) => item.label);
  const external = guests
    .filter((item) => item.isExternal)
    .map((item) => item.label);
  if ("guests" in event) {
    const ids = new Set<string>();
    for (const guest of event.guests ?? []) {
      if (!guest.name.trim() || (guest.id && ids.has(guest.id))) continue;
      if (guest.id) ids.add(guest.id);
      const group = /^extern[oa]s?$/i.test(guest.category?.trim() ?? "")
        ? external
        : internal;
      group.push(guest.name.trim());
    }
  }
  add("Convidados", internal);
  add("Convidados externos", external);
  if (!main) {
    for (const [label, tasks] of [
      ["Ações", event.actions],
      ["Providências", event.provisions],
    ] as const) {
      const names = (tasks ?? []).flatMap(
        (task) => task.responsibleName?.trim() || [],
      );
      add("Responsáveis · " + label, names);
    }
  }
  return fields;
}

function eventFields(row: ReportIndex["rows"][number]): ReportField[] {
  const labels = (items: Option[]) =>
    items.map((item) => item.label).join(" · ");
  const fields: ReportField[] = [
    [
      "Local",
      row.event.locationCode
        ? row.location.label
        : row.event.location?.trim() || noLocation.label,
    ],
    ["Comissões", labels(row.commissions) || noCommission.label],
    ...peopleFields(row.event, true),
  ];
  for (const { event, commissions } of row.subevents) {
    const sub = peopleFields(event, false);
    if (commissions.length) sub.unshift(["Comissões", labels(commissions)]);
    if (sub.length) fields.push(["Subevento", event.title], ...sub);
  }
  return fields;
}

// Some older display names and free-text locations include contact details.
function displayText(value: string) {
  return (
    value
      .replace(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/gi, "")
      .replace(/[^\s·<>@]+@[^\s·<>@]+/g, "")
      .replace(/\b(?:CPF\s*[:.-]?\s*)?\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/gi, "")
      .replace(/(?:\+55\s*)?(?:\(\d{2}\)\s*|\b\d{2}\s*)?\b\d{4,5}-\d{4}\b/g, "")
      .replace(/<\s*>|\(\s*\)/g, "")
      .trim() || "Não informado"
  );
}

/** Build the allowlist only on demand. No identifiers, notes or source records go to the worker. */
export function reportDocument(
  index: ReportIndex,
  rows: ReportIndex["rows"],
  filters: ReportFilters,
) {
  const date = (value: string) => value.split("-").reverse().join("/");
  const { from, to } = filters;
  const period =
    from && to
      ? date(from) + " a " + date(to)
      : from
        ? "A partir de " + date(from)
        : to
          ? "Até " + date(to)
          : "Todo o período";
  const summary: ReportField[] = [
    ["Período", period],
    [
      "Comissão",
      index.commissions.find((c) => c.key === filters.commission)?.label ??
        "Todas as comissões",
    ],
    [
      "Local",
      index.locations.find((l) => l.key === filters.location)?.label ??
        "Todos os locais",
    ],
  ];
  const safeField = ([label, value]: ReportField): ReportField => [
    label,
    displayText(value),
  ];
  return {
    summary: summary.map(safeField),
    events: rows.map((row) => ({
      title: displayText(row.event.title),
      period: getEventPeriod(row.event).start
        ? formatEventPeriod(row.event)
        : "Data não informada",
      fields: eventFields(row).map(safeField),
    })),
  };
}

export type ReportDocument = ReturnType<typeof reportDocument>;
