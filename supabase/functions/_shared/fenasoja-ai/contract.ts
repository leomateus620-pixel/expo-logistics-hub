import { z } from 'zod';

const uuid = z.string().uuid();
const label = z.string().trim().min(1).max(220);
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const total = z.number().finite().nonnegative().safe();
const proof = z.string().min(22).max(24576);
export const actions = z.enum([
  'today',
  'tomorrow',
  'next',
  'new',
  'open',
  'area',
  'availableCount',
  'soldList',
  'count',
  'confirmed',
  'potential',
  'history',
  'menu',
  'private',
  'retry',
]);
const dailyCommand = z
  .object({
    kind: z.literal('daily'),
    step: z.enum([
      'prepare',
      'consume',
      'abandon',
      'presented',
      'audio',
      'interrupted',
      'summary',
      'open',
      'explain',
      'replay',
    ]),
    index: z.union([z.literal(0), z.literal(1)]).optional(),
    regional: z.boolean().optional(),
    neutral: z.boolean().optional(),
  })
  .strict();
const edit = z
  .object({
    title: z.string().trim().min(3).max(160),
    date: day,
    start: time,
    end: time,
    place: z.string().trim().min(1).max(150),
    people: z.array(label).max(12),
    units: z.array(label).max(8),
  })
  .partial()
  .strict();
const confirmation = z
  .object({
    kind: z.literal('confirm'),
    proposalId: uuid,
    via: z.enum(['tap', 'keyboard', 'voice']),
    phrase: z.string().max(48),
  })
  .strict();
export const commandSchema = z.discriminatedUnion('kind', [
  dailyCommand,
  z
    .object({ kind: z.literal('hello'), regional: z.boolean().optional(), returning: z.boolean().optional() })
    .strict(),
  z
    .object({
      kind: z.literal('say'),
      text: z.string().trim().min(1).max(700),
      via: z.enum(['keyboard', 'voice']),
    })
    .strict(),
  z.object({ kind: z.literal('action'), action: actions, id: uuid.optional() }).strict(),
  z.object({ kind: z.literal('choose'), index: z.number().int().min(0).max(63) }).strict(),
  z.object({ kind: z.literal('edit'), fields: edit }).strict(),
  confirmation,
  z.object({ kind: z.literal('verify'), proposalId: uuid }).strict(),
  z.object({ kind: z.literal('cancel') }).strict(),
  z.object({ kind: z.literal('refresh') }).strict(),
  z.object({ kind: z.literal('check') }).strict(),
  z.object({ kind: z.literal('listen') }).strict(),
  z.object({ kind: z.literal('speak'), ticket: proof }).strict(),
]);
export const requestSchema = z
  .object({
    version: z.literal(1),
    turnId: uuid,
    orgId: uuid.nullable(),
    context: proof.optional(),
    command: commandSchema,
    screen: z
      .object({
        unit: slug.optional(),
        lot: uuid.optional(),
        logisticsYear: z.union([z.literal(2026), z.literal(2028)]).optional(),
        cycle: z.union([z.literal(2026), z.literal(2028)]).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const eventSchema = z
  .object({
    id: uuid,
    title: label,
    date: day.nullable(),
    endDate: day.nullable(),
    start: time.nullable(),
    end: time.nullable(),
    timeLabel: z.string().max(60).nullable(),
    place: z.string().max(150).nullable(),
    status: z.string().max(48),
    description: z.string().max(360).nullable(),
    subevents: z.array(z.string().max(300)).max(6),
    people: z.array(z.string().max(160)).max(500),
  })
  .strict();
const draft = z
  .object({
    title: z.string().max(160).optional(),
    date: day.optional(),
    start: time.optional(),
    end: time.optional(),
    place: label.optional(),
    people: z.array(label).max(12),
    units: z.array(label).max(8),
    effects: z.array(label).max(10),
    warnings: z.array(label).max(6),
    proposalId: uuid.optional(),
    expires: z.string().datetime({ offset: true }).optional(),
  })
  .strict();
const fields = z.array(z.object({ label, value: label }).strict()).max(28);
const section = z.object({
  title: label,
  detail: z.string().min(1).max(600),
  source: label,
  period: label,
  scope: label,
  action: label,
});
const count = total.int();
const dailySection = z
  .discriminatedUnion('kind', [
    section.extend({ kind: z.literal('agenda'), date: day, start: time.optional() }).strict(),
    section.extend({ kind: z.literal('change'), date: day, start: time.optional() }).strict(),
    section.extend({ kind: z.literal('checklist'), pending: count, total: count.positive() }).strict(),
    section.extend({ kind: z.literal('stock'), total: count }).strict(),
    section
      .extend({
        kind: z.literal('progress'),
        total: count.positive(),
        sold: count,
        open: count,
        available: count,
        negotiating: count,
        week: z
          .object({
            sales: count,
            spaces: count,
            opened: count,
            previous: count,
            contracts: count.optional(),
          })
          .strict()
          .optional(),
      })
      .strict(),
    section
      .extend({
        kind: z.literal('month'),
        total: count,
        leaders: z.array(z.object({ name: label, count: count.positive() }).strict()).max(100),
        ranking: z.enum(['principal', 'participations']),
      })
      .strict(),
    section.extend({ kind: z.literal('invite') }).strict(),
  ])
  .superRefine((s, c) => {
    if (
      (s.kind === 'checklist' && s.pending > s.total) ||
      (s.kind === 'progress' &&
        (s.sold + s.open + s.available + s.negotiating > s.total ||
          (s.week && s.week.sales > s.week.spaces))) ||
      (s.kind === 'month' && s.leaders.some((l) => l.count > s.total || l.count !== s.leaders[0].count))
    )
      c.addIssue({ code: z.ZodIssueCode.custom, message: 'Resumo inconsistente' });
  });
export type DailySection = z.infer<typeof dailySection>;
const cards = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('daily'),
      headline: label,
      body: label,
      spokenIntro: z.string().min(1).max(460),
      coffee: z.literal(true).optional(),
      voiceLabel: label,
      sections: z.array(dailySection).min(1).max(2),
    })
    .strict(),
  z
    .object({
      type: z.literal('agenda'),
      title: label,
      events: z.array(eventSchema).max(64),
      total: total.int(),
      next: uuid.nullable(),
      weekStart: z.string().date().optional(),
    })
    .strict(),
  z.object({ type: z.literal('draft'), draft, choices: z.array(label).max(64) }).strict(),
  z
    .object({
      type: z.literal('receipt'),
      eventId: uuid,
      version: total.int().positive(),
      draft,
      forwarded: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal('inventory'),
      title: label,
      status: z.enum(['SOLD', 'AVAILABLE']),
      total: total.int(),
      commercial: total.int().positive(),
      food: total.int(),
      modules: total.int(),
      groups: z
        .array(
          z
            .object({ label, count: total.int().positive(), names: z.array(label).max(5000).optional() })
            .strict(),
        )
        .max(512),
    })
    .strict(),
  z
    .object({
      type: z.literal('progress'),
      title: label,
      numerator: z.number().finite().safe().nonnegative(),
      denominator: z.number().finite().safe().positive(),
      unit: z.enum(['espaços', 'm²']),
      complete: z.literal(true),
      fields,
    })
    .strict(),
  z
    .object({
      type: z.literal('venue'),
      title: label,
      from: time,
      to: time,
      intervals: z
        .array(
          z.object({ from: time, to: time, free: z.boolean(), pending: z.boolean().optional() }).strict(),
        )
        .max(100),
    })
    .strict(),
  z
    .object({
      type: z.literal('lot'),
      title: label,
      id: uuid,
      status: z.enum([
        'SOLD',
        'SALE_OPEN',
        'BLOCKED',
        'IN_NEGOTIATION',
        'RESERVED',
        'AVAILABLE',
        'CEDED',
        'UNAVAILABLE',
      ]),
      fields,
    })
    .strict(),
  z.object({ type: z.literal('summary'), title: label, fields, private: z.boolean() }).strict(),
  z
    .object({
      type: z.literal('source'),
      title: label,
      citation: label,
      asOf: label,
      edition: z.number().int().nullable(),
    })
    .strict(),
  z.object({ type: z.literal('choice'), title: label, options: z.array(label).max(64) }).strict(),
]);
export const destinationSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('portal') }).strict(),
  z
    .object({
      kind: z.literal('agenda'),
      event: uuid.optional(),
      unit: slug.optional(),
      month: z
        .string()
        .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/)
        .optional(),
    })
    .strict(),
  z.object({ kind: z.literal('venue') }).strict(),
  z
    .object({
      kind: z.literal('module'),
      slug,
      menu: slug,
      pending: z.literal(true).optional(),
      year: z.union([z.literal(2026), z.literal(2028)]).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('map'),
      segment: slug.optional(),
      lot: uuid.optional(),
      dashboard: z.boolean(),
      president: z.boolean(),
    })
    .strict(),
  z.object({ kind: z.literal('finance'), year: z.number().int() }).strict(),
]);
export const responseSchema = z
  .object({
    version: z.literal(1),
    turnId: uuid,
    status: z.enum([
      'answered',
      'empty',
      'denied',
      'unavailable',
      'clarify',
      'review',
      'cancelled',
      'created',
      'expired',
      'error',
    ]),
    text: z.string().min(1).max(2400),
    spokenText: z.string().min(1).max(2400),
    localReading: z.string().max(2400).optional(),
    source: label,
    asOf: z.string().datetime(),
    context: proof.optional(),
    ticket: proof.optional(),
    actions: z.array(actions).max(12),
    card: cards.optional(),
    destination: destinationSchema.optional(),
    voice: z.boolean().optional(),
  })
  .strict()
  .superRefine((r, c) => {
    const bad = (message: string) => c.addIssue({ code: z.ZodIssueCode.custom, message });
    const card = r.card;
    if (
      card?.type === 'daily' &&
      (!r.context || r.spokenText !== card.spokenIntro || r.destination || !r.localReading)
    )
      bad('Recepção incompleta');
    if (card?.type === 'inventory') {
      if (
        card.total > card.commercial ||
        card.food + card.modules > card.total ||
        card.groups.reduce((a, g) => a + g.count, 0) !== card.total ||
        new Set(card.groups.map((g) => g.label)).size !== card.groups.length ||
        card.groups.some((g) =>
          card.status === 'SOLD' ? g.names?.length !== g.count : g.names !== undefined,
        )
      )
        bad('Inventário inconsistente');
    }
    if (card?.type === 'progress') {
      if (card.numerator > card.denominator) bad('Fração inválida');
      if (
        card.unit === 'espaços' &&
        (!Number.isSafeInteger(card.numerator) || !Number.isSafeInteger(card.denominator))
      )
        bad('Contagem fracionada');
    }
    if (
      card?.type === 'agenda' &&
      (card.events.length > card.total ||
        new Set(card.events.map((e) => e.id)).size !== card.events.length ||
        (card.next && !card.events.some((e) => e.id === card.next)))
    )
      bad('Agenda inconsistente');
    if ((r.status === 'review') !== !!(card?.type === 'draft' && card.draft.proposalId && card.draft.expires))
      bad('Revisão incompleta');
    if ((r.status === 'created') !== (card?.type === 'receipt')) bad('Comprovante inválido');
    if (['denied', 'expired', 'error'].includes(r.status) && (card || r.destination || r.localReading))
      bad('Resposta deve ser discreta');
  });
export const tokenResponse = z
  .object({
    token: z.string().min(8).max(5000),
    expiresIn: z.number().int().positive().max(300),
    turnId: uuid,
  })
  .strict();
export type RequestData = z.infer<typeof requestSchema>;
export type Command = z.infer<typeof commandSchema>;
export type Answer = z.infer<typeof responseSchema>;
export type Card = z.infer<typeof cards>;
export type Item = z.infer<typeof eventSchema>;
export type Draft = z.infer<typeof draft>;
export type Action = z.infer<typeof actions>;
export type Destination = z.infer<typeof destinationSchema>;

export function percent(numerator: number, denominator: number) {
  if (
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    denominator <= 0 ||
    numerator < 0 ||
    numerator > denominator
  )
    throw Error('Fração inválida');
  return (
    (Math.round((numerator / denominator) * 1000) / 10).toLocaleString('pt-BR', {
      maximumFractionDigits: 1,
    }) + '%'
  );
}
export function confirms(text: string) {
  return /^(pode criar|pode salvar|confirmo a cria[cç][aã]o|criar evento|sim,? pode criar|confirmo|sim)[.!]?$/iu.test(
    text.trim(),
  );
}
export const dateLabel = (date: string) =>
  new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' }).format(
    new Date(date + 'T12:00:00Z'),
  );
