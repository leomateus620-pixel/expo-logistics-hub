import { z } from 'zod';
import type { Answer, Action, Draft, Command, RequestData } from './contract.ts';
import { fold, speak } from './language.ts';
import catalog from './catalog.json' with { type: 'json' };

const uuid = z.string().uuid();
const unit = z.object({
  id: uuid,
  name: z.string().min(1),
  slug: z.string(),
  member: z.boolean(),
  manage: z.boolean(),
});
export const scopeSchema = z
  .object({
    name: z.string().nullable(),
    caps: z.array(z.string()),
    admin: z.boolean(),
    full: z.boolean(),
    agenda: z.boolean(),
    write: z.boolean(),
    map: z.boolean(),
    analytics: z.boolean(),
    segments: z.array(z.string()),
    project: z.string().uuid().nullable(),
    sales: z.boolean(),
    finance: z.boolean(),
    gastro: z.boolean(),
    venue: z.boolean(),
    president: z.array(z.object({ project_id: uuid, commission_id: uuid, slug: z.string() })),
    units: z.array(unit),
  })
  .nullable();
export type Scope = z.infer<typeof scopeSchema>;
export type Unit = z.infer<typeof unit>;
export type Domain =
  'agenda' | 'event' | 'venue' | 'commercial' | 'finance' | 'unit' | 'history' | 'help' | 'menu' | 'check';
export type Meter = 'voice' | 'speech' | 'turn' | 'interpret';
export type Parameters = Record<string, unknown>;
export type Rpc =
  | 'fenasoja_ai_scope'
  | 'fenasoja_ai_daily'
  | 'fenasoja_ai_daily_agenda'
  | 'fenasoja_ai_daily_tasks'
  | 'fenasoja_ai_daily_month'
  | 'fenasoja_ai_daily_sales'
  | 'fenasoja_ai_audit'
  | 'fenasoja_ai_history'
  | 'fenasoja_ai_event'
  | 'fenasoja_ai_agenda'
  | 'fenasoja_ai_unit_agenda'
  | 'fenasoja_ai_people'
  | 'cronograma_unit_metrics'
  | 'financial_can'
  | 'fenasoja_ai_commercial'
  | 'fenasoja_ai_map'
  | 'president_map_inventory'
  | 'president_map_detail'
  | 'soja_store_access'
  | 'fenasoja_ai_operations'
  | 'fenasoja_ai_venue'
  | 'fenasoja_ai_finance'
  | 'fenasoja_ai_store'
  | 'fenasoja_ai_gastro';
export interface Session {
  actor: string;
  sessionId: string;
  rpc: (name: Rpc, args: Parameters) => Promise<unknown>;
  // Narrow read under the same user JWT as the module. No relation or column comes from the caller.
  visibleWeek?: (org: string, from: string, until: string) => Promise<unknown>;
}
export class Failure extends Error {
  constructor(
    readonly reason: 'denied' | 'expired' | 'quota' | 'unavailable' | 'invalid' | 'auth' | 'network',
    readonly rule = '',
  ) {
    super(reason);
  }
}
export type Flags = {
  daily?: boolean;
  soltis?: boolean;
  enabled: boolean;
  voice: boolean;
  create: boolean;
  interpret: boolean;
};
export type WindowQuery = {
  from: string;
  until: string;
  period: 'day' | 'morning' | 'afternoon';
  filter: 'mine' | 'created' | 'added' | 'responsible' | 'invited';
  next?: boolean;
  who?: boolean;
  referencePlace?: string;
  weekly?: 'visible' | 'personal';
  unitId?: string;
  event?: string;
};
export type Commercial = {
  metric:
    | 'count'
    | 'area'
    | 'confirmed'
    | 'potential'
    | 'orders'
    | 'lot'
    | 'available'
    | 'availableCount'
    | 'soldList'
    | 'map'
    | 'price'
    | 'ambiguous'
    | 'installments'
    | 'overview';
  segment?: string;
  hall?: number;
  block?: string;
  number?: string;
  name?: string;
  lot?: string;
  day?: string;
  president?: boolean;
  second?: boolean;
  dashboard?: boolean;
};
export type Venue = {
  space?: 'arena' | 'restaurante';
  date?: string;
  start?: string;
  end?: string;
  kind: 'next' | 'setup' | 'availability';
  ambiguous?: boolean;
};
export type UnitQuery =
  | 'agenda'
  | 'metrics'
  | 'documents'
  | 'workspace_tasks'
  | 'visit'
  | 'team'
  | 'fleet'
  | 'carts'
  | 'tasks'
  | 'itinerary'
  | 'journeys'
  | 'guests'
  | 'pending'
  | 'stock'
  | 'low'
  | 'points'
  | 'energy'
  | 'costs'
  | 'drinks'
  | 'suppliers'
  | 'consumption'
  | 'menu'
  | 'other';
export type View =
  | { kind: 'agenda'; query: WindowQuery }
  | { kind: 'unit'; id: string; what: UnitQuery; year: number; day?: string }
  | { kind: 'commercial'; query: Commercial }
  | { kind: 'finance'; year?: number; what: string; day?: string }
  | { kind: 'venue'; query: Venue }
  | {
      kind: 'history';
      year?: number;
      what: 'first' | 'president' | 'dates' | 'foundation' | 'question';
      question?: string;
    }
  | {
      kind: 'help';
      topic: 'hello' | 'help' | 'news' | 'link' | 'choices' | 'income' | 'disambiguate' | 'intro';
    };
export type Person = { id?: string; name: string };
export type Wizard = {
  revision: number;
  title?: string;
  date?: string;
  start?: string;
  end?: string;
  place?: string;
  origin?: string;
  people: Person[];
  units: Person[];
  wait?: 'title' | 'date' | 'start' | 'end' | 'duration' | 'period' | 'people' | 'units' | 'place' | 'origin';
  // These uncertainties survive a separate question (e.g. an ambiguous name).
  unclearDate?: boolean;
  needsPeriod?: boolean;
  needsDuration?: boolean;
  repair?: { key: 'people' | 'units'; index: number };
  pick?: { key: 'people' | 'units' | 'origin'; index: number; options: (Person & { label: string })[] };
  review?: { id: string; expires: string; payload: Parameters; draft: Draft };
};
export type DailyState = {
  attempt?: string;
  lease?: string;
  at: string;
  regional: boolean;
  neutral: boolean;
  prepared?: boolean;
  fingerprint: string;
  selected?: 0 | 1;
};
export type State = {
  daily?: DailyState;
  view?: View;
  unit?: string;
  place?: string;
  choices?: { label: string; view: View }[];
  wizard?: Wizard;
  receipt?: { id: string; revision: number; event: string; unit?: string };
};
export type RecordState = { state: State; actions: Action[]; checksum?: string; turnId: string };
export type Runtime = {
  auth: Session;
  scope: Scope;
  org: string | null;
  now: Date;
  today: string;
  time: string;
  flags: Flags;
  input: RequestData;
  previous: RecordState;
  meter: (operation: Meter) => Promise<boolean>;
  suggest?: (phrase: string) => Promise<'agenda' | 'help' | 'history' | 'unknown'>;
};
export type Result = Pick<
  Answer,
  'status' | 'text' | 'spokenText' | 'source' | 'actions' | 'localReading' | 'destination' | 'card'
> & {
  domain: Domain;
  state?: State;
  external?: boolean;
  approvedIntro?: string;
  resource?: string;
};
export function answer(
  domain: Domain,
  text: string,
  opts: Partial<Omit<Result, 'domain' | 'text'>> = {},
): Result {
  return {
    domain,
    status: 'answered',
    text,
    spokenText: speak(text),
    actions: [],
    source: 'Fenasoja AI',
    ...opts,
  };
}
export function denied(rt: Runtime): Result {
  return answer(
    'help',
    rt.scope?.agenda
      ? 'Esse menu é restrito pro teu perfil. Quer ver o que tu tem na agenda?'
      : 'Esse menu é restrito pro teu perfil. Posso te contar a história da Fenasoja.',
    { status: 'denied', actions: rt.scope?.agenda ? ['today'] : ['history'], external: true },
  );
}
export function unavailable(domain: Domain, actions: Action[] = [], state?: State): Result {
  return answer(
    domain,
    actions.includes('open')
      ? 'Ainda não consegui confirmar esse dado. Quer abrir o menu?'
      : 'Ainda não consegui confirmar esse dado.',
    { status: 'unavailable', actions, state, external: true },
  );
}
export const expired = () =>
  answer('help', 'Essa consulta venceu ou o acesso mudou. Consulta de novo pra conferir os dados atuais.', {
    status: 'expired',
    external: true,
  });
export const failed = () =>
  answer('help', 'Não consegui conferir isso agora. Quer tentar de novo?', {
    status: 'error',
    external: true,
  });
export const discrete = 'O resumo está na tela. Quer que eu leia os valores?';
export const canonical = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(?:comissao|assessoria|de|do|da|das|dos|e)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export const findUnit = (slug: string) => catalog.units.find((u) => [u.id, u.slug, u.map].includes(slug));
export const aliases = (u: Unit) =>
  [u.slug, u.name, ...(findUnit(u.slug)?.aliases ?? [])].map(canonical).filter(Boolean);
export function references(s: string, u: Unit) {
  const input = ' ' + canonical(s) + ' ';
  return aliases(u).some((value) => input.includes(' ' + value + ' '));
}
export function matchUnits(rt: Runtime, s: string) {
  const input = ' ' + canonical(s) + ' ';
  const matches = (rt.scope?.units ?? [])
    .map((u) => ({
      u,
      size: Math.max(
        0,
        ...aliases(u)
          .filter((a) => input.includes(' ' + a + ' '))
          .map((a) => a.length),
      ),
    }))
    .filter((x) => x.size > 0 && findUnit(x.u.slug));
  const max = Math.max(0, ...matches.map((m) => m.size));
  return matches.filter((m) => m.size === max).map((m) => m.u);
}
export function accessible(scope: Scope, u: Unit) {
  const entry = findUnit(u.slug);
  if (entry?.slug === 'gastronomia') return !!scope?.gastro;
  return (
    !!scope &&
    !!entry &&
    (u.member ||
      scope.admin ||
      scope.caps.includes(entry.capability) ||
      (entry.slug === 'logistica' && scope.full))
  );
}
export function canCreate(rt: Runtime, u?: Unit) {
  return (
    rt.flags.create &&
    !!rt.scope &&
    (u
      ? u.manage && accessible(rt.scope, u)
      : (rt.scope.agenda && rt.scope.write) ||
        rt.scope.units.some((x) => x.manage && accessible(rt.scope, x)))
  );
}
export const actionOf = (command: Command) => (command.kind === 'action' ? command.action : undefined);
export const selection = (s: string) => {
  const m = fold(s).match(
    /^(?:(?:a|o|opcao|numero) )*(\d{1,2}|primeir[ao]|um|uma|segund[ao]|dois|duas|terceir[ao]|tres|quart[ao]|quatro|quint[ao]|cinco)[.?!]?$/,
  );
  if (!m) return -1;
  return ['primeir|^um', 'segund|^dois|^duas', 'terceir|tres', '^quart|^quatro', '^quint|^cinco'].findIndex(
    (x) => new RegExp(x).test(m[1]),
  ) >= 0
    ? ['primeir|^um', 'segund|^dois|^duas', 'terceir|tres', '^quart|^quatro', '^quint|^cinco'].findIndex(
        (x) => new RegExp(x).test(m[1]),
      )
    : Number(m[1]) - 1;
};
export function choices(
  domain: Domain,
  title: string,
  options: { label: string; view: View }[],
  state: State = {},
): Result {
  if (!options.length || options.length > 64)
    return answer(domain, 'Preciso de um recorte mais específico. Qual unidade ou espaço?', {
      status: 'clarify',
    });
  return answer(domain, title, {
    status: 'clarify',
    state: { ...state, choices: options },
    card: { type: 'choice', title, options: options.map((o) => o.label) },
  });
}
export { catalog };
