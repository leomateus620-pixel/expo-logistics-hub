import { isCompletedEvent } from "@/lib/cronograma-dashboard-selectors";
import { normalizeKey } from "@/lib/cronograma-commission-distribution";
import {
  eventOverlapsRange,
  formatEventPeriod,
  getEventPeriod,
} from "@/lib/cronograma-event-period";
import { CRONOGRAMA_LOCATION_OPTIONS } from "@/lib/cronograma-location-options";
import { normalizeSearchTerm } from "@/lib/org-units";
import { resolveOrgUnitIdentity } from "../org-unit-identity/registry";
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
const monthName = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

// Exact historical spellings, scoped to the report. A room and its building
// must remain separate even when one name contains the other.
const byCode = new Map<string, Option>();
const byLocationName = new Map<string, Option>();
function registerPlace(label: string, aliases: string[], code?: string) {
  const option = {
    key: code ? "code:" + code : "text:" + normalizeKey(label),
    label,
  };
  if (code) byCode.set(code, option);
  for (const name of [label, ...aliases]) {
    byLocationName.set(normalizeSearchTerm(name), option);
  }
}
const historicalNames = {
  casa_fenasoja: ["Casa da FENASOJA", "Casa FENASOJQ", "Casa Fena Soja"],
  sala_voluntarios: [
    "Sala Voluntários",
    "Sala dos Voluntários na Casa FENASOJA",
    "Sala dos Voluntários da Casa FENASOJA",
    "Sala dos Voluntários Casa FENASOJA",
  ],
  centro_eventos_fenasoja: ["Centro de Eventos da FENASOJA"],
  auditorio_centro_administrativo: ["Auditório do Centro Administrativo"],
};
for (const { code, label } of CRONOGRAMA_LOCATION_OPTIONS) {
  registerPlace(label, historicalNames[code], code);
}
registerPlace("CENTRO CÍVICO", [
  "Centro Cívico Cultural",
  "Centro Cívico Cultural Antônio Carlos Borges",
]);
registerPlace("AUDITÓRIO UNIJUÍ", ["Auditório da Unijuí"]);
registerPlace("PREFEITURA MUNICIPAL", ["Prefeitura"]);
registerPlace("ON-LINE VIA GOOGLE MEET", [
  "On-line Google Meet",
  "Online via Google Meet",
  "Online Google Meet",
]);
registerPlace("GH BRANDTECH", [
  "Sede da GH Brand Tech",
  "Sede GH Brandtech",
  "GH Brand Tech",
]);

function locationOf(event: CronogramaEvent): Option {
  const label = event.location?.trim();
  if (event.locationCode) {
    return (
      byCode.get(event.locationCode) ??
      (label ? { key: "code:" + event.locationCode, label } : noLocation)
    );
  }
  if (!label) return noLocation;
  return (
    byLocationName.get(normalizeSearchTerm(label)) ?? {
      key: "text:" + normalizeKey(label),
      label,
    }
  );
}

function canonicalCommission(item: CommissionItem): CommissionItem {
  // The registry recognizes historical slugs and exact official names.
  // For example, both "central" and the seed's "comissao-central" resolve
  // to Comissão Central, even when the latter only appears on a subevent.
  const unit = resolveOrgUnitIdentity({ slug: item.slug, name: item.label });
  if (!unit) return item;
  return {
    ...item,
    slug: unit.id,
    label:
      item.label === item.slug || item.label === "Comissão"
        ? unit.name
        : item.label,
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
  return { event, commissions: commissions.map(canonicalCommission) };
}

function options(items: Option[]) {
  return [...new Map(items.map((item) => [item.key, item])).values()].sort(
    (a, b) => compare(a.label, b.label),
  );
}

// A single displayed name may represent several stored keys. Group only the
// filter choices, retaining each original link and its ID on the event.
function commissionOptions(items: Option[]) {
  const groups = new Map<string, Option & { keys: Set<string> }>();
  for (const item of options(items)) {
    const name = normalizeKey(item.label);
    const group = groups.get(name);
    if (group) {
      group.key = "group:" + name;
      group.keys.add(item.key);
    } else {
      groups.set(name, { ...item, keys: new Set([item.key]) });
    }
  }
  return [...groups.values()];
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
      commissions: getEventCommissionItems(event).map(canonicalCommission),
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
    commissions: commissionOptions(rows.flatMap((row) => row.areas)),
    locations: options(rows.map((row) => row.location)),
  };
}

export type ReportIndex = ReturnType<typeof indexAgendaReport>;
export type ReportFormat = "detailed" | "visual";

export function selectAgendaReport(index: ReportIndex, filters: ReportFilters) {
  const { commission, location, from, to } = filters;
  const selected = index.commissions.find(
    (option) => option.key === commission,
  );
  const invalid = Boolean(from && to && from > to);
  const rows = invalid
    ? []
    : index.rows.filter(
        (row) =>
          (!commission ||
            row.areas.some((area) =>
              selected ? selected.keys.has(area.key) : area.key === commission,
            )) &&
          (!location || location === row.location.key) &&
          (!(from || to) || eventOverlapsRange(row.event, from, to)),
      );
  return { rows, invalid };
}

export function reportFilename(
  { from, to }: ReportFilters,
  format: ReportFormat = "detailed",
) {
  const period =
    from && to
      ? from + "-a-" + to
      : from
        ? "desde-" + from
        : to
          ? "ate-" + to
          : "todo-periodo";
  return (
    "agenda-fenasoja-" +
    (format === "visual" ? "resumo-visual-" : "realizados-") +
    period +
    ".pdf"
  );
}

export type ReportField = [label: string, value: string | string[]];

function peopleFields(event: CronogramaSubevent, main: boolean): ReportField[] {
  const { responsible, responsibles, guests } = splitEventResponsibles(event);
  const fields: ReportField[] = [];
  const add = (label: string, names: string[]) => {
    if (names.length)
      fields.push([label, names.length >= 5 ? names : names.join(" · ")]);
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
export function displayText(value: string) {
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

export function reportSummary(index: ReportIndex, filters: ReportFilters) {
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
  const summary: [string, string][] = [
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
  return summary.map(([label, value]): [string, string] => [
    label,
    displayText(value),
  ]);
}

/** Build the allowlist only on demand. No identifiers, notes or source records go to the worker. */
export function reportDocument(
  index: ReportIndex,
  rows: ReportIndex["rows"],
  filters: ReportFilters,
) {
  const safeField = ([label, value]: ReportField): ReportField => [
    label,
    Array.isArray(value) ? value.map(displayText) : displayText(value),
  ];
  return {
    summary: reportSummary(index, filters),
    events: rows.map((row) => {
      const { start } = getEventPeriod(row.event);
      return {
        title: displayText(row.event.title),
        period: start ? formatEventPeriod(row.event) : "Data não informada",
        month: start
          ? monthName.format(new Date(start + "T12:00:00-03:00"))
          : "Data não informada",
        fields: eventFields(row).map(safeField),
      };
    }),
  };
}

export type ReportDocument = ReturnType<typeof reportDocument>;
