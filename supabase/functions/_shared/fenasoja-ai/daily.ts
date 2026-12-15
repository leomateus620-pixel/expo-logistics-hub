import { z } from 'zod';
import { answer, expired, Failure, type DailyState, type Runtime, type Result } from './domain.ts';
import { digest } from './envelope.ts';
import { civil, fold } from './language.ts';
import { dailyIntro, isPersona } from './daily-language.ts';
import { dailySources, type Candidate } from './daily-sources.ts';
import { history, historyQuery } from './history.ts';

const delivery = z.object({
  ok: z.literal(true),
  date: z.string().date(),
  lease: z.string().uuid().nullable(),
  first: z.boolean(),
  persona: z.string().refine(isPersona).nullable(),
  external: z.boolean(),
  lastPresented: z.string().datetime({ offset: true }).nullable(),
  recent: z.array(z.object({ theme: z.string(), variant: z.number().int().min(0).max(15) })).max(7),
});
const receipt = z.object({ ok: z.boolean() });
const invitation: Candidate = {
  priority: 11,
  theme: 'invite',
  section: {
    kind: 'invite',
    title: 'A primeira Fenasoja',
    detail: 'Conheça a história da feira.',
    period: 'Acervo',
    source: 'Memória Fenasoja',
    scope: 'História da feira',
    action: 'Conhecer a história',
  },
  reading: 'Conheça a história da primeira Fenasoja.',
};
type Mark = 'presented' | 'audio' | 'interrupted' | 'abandon';
export async function markDaily(rt: Runtime, step: Mark) {
  const d = rt.previous.state.daily;
  if (!d?.attempt || !d.lease || !!d.prepared !== (step === 'abandon')) throw new Failure('expired');
  const r = await rt.auth.rpc('fenasoja_ai_daily', {
    _org: rt.org,
    _mode: step,
    _attempt: d.attempt,
    _lease: d.lease,
  });
  if (!receipt.parse(r).ok) throw new Failure('expired');
}

function select(candidates: Candidate[], executive: boolean, manual: boolean) {
  const reports = candidates.filter((x) => x.section.kind === 'progress' || x.section.kind === 'month');
  const first = candidates[0] ?? invitation;
  if (executive && reports.length && (manual || reports.includes(first))) return reports.slice(0, 2);
  return [first];
}

const unavailable = () =>
  answer('help', 'O resumo de hoje não está disponível. Posso ajudar por aqui.', {
    status: 'unavailable',
    actions: ['menu', 'history'],
  });
export async function dailyTurn(rt: Runtime): Promise<Result | undefined> {
  const c = rt.input.command;
  const step = c.kind === 'daily' ? c.step : undefined;
  const prior = rt.previous.state.daily;
  const start = step === 'prepare' || step === 'summary';
  const checking =
    c.kind === 'check' || c.kind === 'refresh' || (c.kind === 'action' && c.action === 'private');
  const question = c.kind === 'say' ? fold(c.text) : '';
  const follow =
    !!prior &&
    ((c.kind === 'action' && c.action === 'open') ||
      /^(?:e )?(?:(?:de |da )?qual (?:a )?comissao|quais(?: itens)? (?:estao |ficaram )?pendentes|me explica(?: isso)?|(?:abre|abrir)(?: (?:o |esse |este )?(?:evento|compromisso|isso))?)[?!. ]*$/.test(
        question,
      ));
  if (!step && !(prior && (checking || follow))) return;
  if (rt.flags.daily === false) return step === 'summary' ? unavailable() : expired();
  if (rt.input.orgId && !rt.scope) return expired();
  if (!start && (!prior || !!prior.prepared !== (step === 'consume'))) return expired();
  if (rt.previous.state.wizard && start) return expired();
  const d: DailyState = start
    ? {
        attempt: step === 'prepare' ? rt.input.turnId : undefined,
        at: rt.now.toISOString(),
        neutral: c.kind === 'daily' && !!c.neutral,
        regional: c.kind === 'daily' && !!c.regional,
        fingerprint: '',
      }
    : prior!;
  const manual = !d.attempt;
  const mode = manual ? 'manual' : step === 'prepare' || step === 'consume' ? 'reserve' : 'check';
  const value = await rt.auth.rpc('fenasoja_ai_daily', {
    _org: rt.org,
    _mode: mode,
    ...(manual ? {} : { _attempt: d.attempt }),
    ...(mode === 'check' || step === 'consume' ? { _lease: d.lease } : {}),
  });
  if (!receipt.parse(value).ok)
    return step === 'prepare'
      ? answer('help', 'A assistente está disponível.', { status: 'empty' })
      : expired();
  const p = delivery.parse(value);
  const original = civil(new Date(d.at));
  if (
    p.date !== rt.today ||
    original.date !== rt.today ||
    (!manual && (!p.lease || (!start && p.lease !== d.lease)))
  )
    return expired();
  const items = select(await dailySources(rt, p), p.persona === 'fabiano', manual);
  const { variant, ...intro } = dailyIntro(
    {
      ...p,
      name: rt.scope?.name ?? null,
      time: original.time,
      regional: d.regional,
      neutral: d.neutral,
      soltis: !!rt.flags.soltis && p.external,
    },
    items,
  );
  // Only a pre-approved template can receive a provider ticket. Operational values
  // are added separately, never by stripping a prefix from the full answer.
  const permitted = !p.persona || p.external;
  const fingerprint = await digest([p.persona, p.external, items, intro]);
  if (!start && fingerprint !== d.fingerprint) return expired();
  const daily = { ...d, lease: p.lease ?? undefined, fingerprint, prepared: step === 'prepare' };
  if (step === 'prepare') {
    // Only the sealed reservation crosses the wire before the conditional consume.
    return answer('help', 'Resumo preparado.', { state: { daily } });
  }
  const index = c.kind === 'daily' ? (c.index ?? 0) : (d.selected ?? 0);
  const item = items[index];
  if (!item) return expired();
  if (step === 'open' || (follow && (c.kind === 'action' || question.startsWith('abr')))) {
    if (item.destination) return answer('menu', 'Abrindo.', { destination: item.destination });
    return history(rt, historyQuery('Primeira Fenasoja'));
  }
  if (step === 'explain' || follow || (!start && d.selected !== undefined)) {
    const explanation = [
      item.reading,
      item.explanation,
      item.section.source + ' · ' + item.section.scope + '.',
    ]
      .filter(Boolean)
      .join(' ');
    return answer('help', explanation, {
      source: item.section.source,
      spokenText: 'A explicação está na tela.',
      state: { daily: { ...daily, selected: index }, view: item.view, unit: item.unit },
      actions: item.destination ? ['open'] : ['history'],
    });
  }
  const sections = items.map((i) => i.section);
  const result = answer('help', intro.headline + ' ' + intro.body, {
    source: sections.map((s) => s.source).join(' · '),
    state: { daily, view: item.view, unit: item.unit },
    actions: ['private'],
    card: {
      type: 'daily',
      ...intro,
      sections,
      voiceLabel: rt.flags.soltis && permitted ? 'Voz sintética Soltis' : 'Fenasoja AI · voz sintética',
    },
    spokenText: intro.spokenIntro,
    localReading: items.map((i) => i.reading).join(' '),
    approvedIntro: permitted ? intro.spokenIntro : undefined,
  });
  if (step === 'consume') {
    const ok = await rt.auth.rpc('fenasoja_ai_daily', {
      _org: rt.org,
      _mode: 'consume',
      _attempt: d.attempt,
      _lease: p.lease,
      _theme: item.theme,
      _variant: variant,
    });
    if (!receipt.parse(ok).ok) return expired();
  }
  return result;
}
