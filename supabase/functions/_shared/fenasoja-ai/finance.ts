import { z } from 'zod';
import {
  answer,
  choices,
  denied,
  discrete,
  unavailable,
  type Result,
  type Runtime,
  type View,
} from './domain.ts';
import { money, resolveDay, speak } from './language.ts';
import { dateLabel } from './contract.ts';

type Finance = Extract<View, { kind: 'finance' }>;
const cents = z.number().safe().int();
const base = z.object({
  year: z.number().int(),
  start: z.string(),
  end: z.string(),
  values: z.record(cents),
});
const labels = {
  planned: 'Despesa prevista',
  committed: 'Despesa comprometida',
  paid: 'Despesa paga',
  projected: 'Receita prevista',
  confirmed: 'Receita confirmada',
  received: 'Receita recebida',
  inflow: 'Entradas de caixa',
  outflow: 'Saídas de caixa',
  balance: 'Saldo dos movimentos',
  cash: 'Entradas de caixa',
};
export function financeQuery(rt: Runtime, s: string): Finance {
  const old = rt.previous.state.view;
  const context = old?.kind === 'finance' ? old : undefined;
  const match = s.match(/\b(20\d{2})\b/);
  const year = match
    ? Number(match[0])
    : s.includes('historico')
      ? 2026
      : s.includes('operacional')
        ? 2028
        : (context?.year ?? rt.input.screen?.cycle);
  const what =
    /hoje|ontem/.test(s) && /caixa|entrada|entrou/.test(s)
      ? 'cash'
      : /\b(recebid|receita|recebe|recebeu|arrecad)/.test(s)
        ? 'revenues'
        : /despes|previst|comprometid|pag[oa]/.test(s)
          ? 'expenses'
          : /saldo|caixa/.test(s)
            ? 'balance'
            : (context?.what ?? 'summary');
  return {
    kind: 'finance',
    year,
    what,
    day: what === 'cash' ? (resolveDay(s, rt.today) ?? rt.today) : undefined,
  };
}
export async function readFinance(rt: Runtime, view: Finance, open: boolean): Promise<Result> {
  if (!rt.scope?.finance || !rt.org) return denied(rt);
  if ((await rt.auth.rpc('financial_can', { _org_id: rt.org, _capability: 'financial_access' })) !== true)
    return denied(rt);
  if (view.year === undefined && view.what === 'cash') view = { ...view, year: 2028 };
  if (!view.year && !open)
    return choices(
      'finance',
      'Qual edição do Financeiro tu quer consultar?',
      [
        { label: '2028 · Operacional', view: { ...view, year: 2028 } },
        { label: '2026 · Histórica', view: { ...view, year: 2026 } },
      ],
      { view },
    );
  const year = view.year ?? 2028;
  if (year !== 2026 && year !== 2028) return unavailable('finance');
  if (open)
    return answer('finance', 'Abrindo o Financeiro de ' + year + '.', {
      destination: { kind: 'finance', year },
    });
  const state = { view };
  const result = await rt.auth.rpc('fenasoja_ai_finance', {
    _org: rt.org,
    _year: year,
    _day: view.day ?? null,
  });
  if (!result) return unavailable('finance', ['open'], state);
  const data = base.parse(result);
  if (data.year !== year) return denied(rt);
  const values = { ...data.values, balance: data.values.inflow - data.values.outflow } as Record<
    string,
    number
  >;
  const fields: { label: string; value: string }[] = [];
  for (const [key, label] of Object.entries(labels)) {
    if (view.what === 'cash' ? key !== 'cash' : key === 'cash') continue;
    if (view.what === 'expenses' && !['planned', 'committed', 'paid'].includes(key)) continue;
    if (view.what === 'revenues' && !['projected', 'confirmed', 'received'].includes(key)) continue;
    if (view.what === 'balance' && !['inflow', 'outflow', 'balance'].includes(key)) continue;
    if (!Number.isSafeInteger(values[key])) return unavailable('finance', ['open'], state);
    fields.push({ label, value: money(values[key]) });
  }
  const title = 'Financeiro ' + year + (year === 2026 ? ' · Histórico' : ' · Operacional');
  const period = view.day ? dateLabel(view.day) : dateLabel(data.start) + ' a ' + dateLabel(data.end);
  return answer('finance', discrete, {
    source: 'Financeiro Gerencial · ' + period,
    actions: ['open', 'private'],
    external: true,
    state,
    localReading: speak(title + '. ' + fields.map((f) => f.label + ', ' + f.value).join('. ') + '.'),
    card: { type: 'summary', title, fields, private: true },
  });
}
