import type { DailySection, Destination } from "./contract.ts";
import {
  accessible,
  findUnit,
  type Runtime,
  type Unit,
  type View,
} from "./domain.ts";
import { appointments, checklist, reservation } from "./daily-source-agenda.ts";
import { limited } from "./daily-source-limit.ts";
import { closing, commercial } from "./daily-source-executive.ts";

export type Candidate = {
  priority: number;
  theme: string;
  section: DailySection;
  destination?: Destination;
  view?: View;
  unit?: string;
  summary: string;
  explanation?: string;
};
type Profile = {
  persona: string | null;
  lastPresented: string | null;
  first: boolean;
  recent: { theme: string; variant: number }[];
};

function invitation(unit: Unit): Candidate | undefined {
  const entry = findUnit(unit.slug);
  if (!entry) return;
  const slug = entry.slug;
  // No official stock minimum or per-user release feed exists. A module link
  // does not imply a stock permission, an alert or a recent change.
  const store = slug === "soja-store",
    summit = slug === "soy-summit",
    logistics = slug === "logistica";
  const home = store || summit || logistics;
  const detail = home
    ? "Confira a visão geral da comissão."
    : "Confira a programação da comissão.";
  return {
    priority: 10,
    theme: store
      ? "stock"
      : summit
        ? "summit"
        : logistics
          ? "checklist"
          : "invite",
    unit: unit.id,
    destination: home
      ? {
          kind: "module",
          slug,
          menu: "home",
          year: logistics ? 2028 : undefined,
        }
      : { kind: "agenda", unit: slug },
    view: { kind: "unit", id: unit.id, what: "menu", year: 2028 },
    section: {
      kind: "invite",
      title: unit.name,
      detail,
      source: "Portal Fenasoja",
      scope: "Minha comissão",
      period: "Edição 2028",
      action: store
        ? "Abrir Soja Store"
        : summit
          ? "Abrir Soy Summit"
          : logistics
            ? "Abrir Logística"
            : "Abrir agenda",
    },
    summary: unit.name + ". " + detail,
  };
}
const venueInvite: Candidate = {
  priority: 10,
  theme: "venue",
  destination: { kind: "venue" },
  view: { kind: "venue", query: { kind: "next" } },
  section: {
    kind: "invite",
    title: "Restaurante e Arena",
    detail: "Confira a programação dos espaços.",
    source: "Portal Fenasoja",
    scope: "Programação",
    period: "Agenda",
    action: "Ver programação",
  },
  summary: "Confira a programação do Restaurante e Arena.",
};
const agendaInvite: Candidate = {
  priority: 9,
  theme: "invite",
  destination: { kind: "agenda" },
  section: {
    kind: "invite",
    title: "Agenda Fenasoja",
    detail: "Confira a programação da semana.",
    source: "Portal Fenasoja",
    scope: "Agenda",
    period: "Hoje",
    action: "Abrir agenda",
  },
  summary: "Confira a programação da semana na Agenda Fenasoja.",
};

function rank(c: Candidate, p: Profile) {
  const tag = p.persona;
  if (p.first) {
    if (tag === "fabiano" && c.section.kind === "progress") return -3;
    if (tag === "fabiano" && c.section.kind === "month") return -2;
    const preferred =
      tag === "roque"
        ? "venue"
        : tag === "cassio"
          ? "summit"
          : tag === "eduardo"
            ? "checklist"
            : tag === "tina"
              ? "stock"
              : undefined;
    if (preferred === c.theme) return c.section.kind === "invite" ? -1 : -2;
    if (
      ["fernanda", "zelia", "djeison"].includes(tag ?? "") &&
      c.theme === "agenda" &&
      !c.unit
    )
      return -2;
  }
  if (c.priority < 4) return c.priority;
  // Keep equally useful topics in rotation. An urgent change always wins.
  if (
    tag === "fabiano" &&
    (c.section.kind === "progress" || c.section.kind === "month")
  )
    return 6;
  return c.priority;
}

type Source = Candidate | Candidate[] | undefined;
/** Called only for the winning reservation, a manual read or revalidation. */
export async function dailySources(
  rt: Runtime,
  p: Profile,
): Promise<Candidate[]> {
  const s = rt.scope;
  if (!rt.org || !s) return [];
  const executive = p.persona === "fabiano";
  const units = s.units.filter((u) => u.member && accessible(s, u));
  const logistics = units.find((u) => findUnit(u.slug)?.slug === "logistica");
  const venue =
    s.venue &&
    (p.persona === "roque" || s.caps.includes("venue_events_access"));
  const sources: Promise<Source>[] = [];
  if (
    (s.agenda || units.length) &&
    !(executive && p.first && s.agenda && s.map && s.analytics)
  )
    sources.push(appointments(rt, p.lastPresented));
  if (logistics) sources.push(checklist(rt, logistics));
  if (venue)
    sources.push(reservation(rt, "restaurante"), reservation(rt, "arena"));
  if (executive && s.agenda) sources.push(closing(rt));
  const internal =
    executive || (s.caps.includes("map.analytics.view") && !s.president.length);
  if ((internal && s.map && s.analytics) || s.president.length)
    sources.push(commercial(rt, internal));
  const candidates = (
    await Promise.all(sources.map((work) => limited(work)))
  ).flatMap((c) => c ?? []);
  if (s.agenda) candidates.push(agendaInvite);
  if (venue) candidates.push(venueInvite);
  for (const u of units) {
    const candidate = invitation(u);
    if (candidate) candidates.push(candidate);
  }
  const last = (theme: string) => (p.recent[0]?.theme === theme ? 1 : 0);
  const repeats = (theme: string) =>
    p.recent.filter((r) => r.theme === theme).length;
  const instant = ({ section: s }: Candidate) =>
    s.kind === "agenda" || s.kind === "change"
      ? s.date + "T" + (s.start ?? "24:00")
      : "";
  // The source list and SQL ties are ordered. Latency must never break a tie.
  return candidates
    .map((c) => ({ ...c, priority: rank(c, p) }))
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        (a.priority < 4
          ? 0
          : last(a.theme) - last(b.theme) ||
            repeats(a.theme) - repeats(b.theme)) ||
        instant(a).localeCompare(instant(b)),
    );
}
