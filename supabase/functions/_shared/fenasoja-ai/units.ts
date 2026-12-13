import { z } from 'zod';
import {
  answer,
  accessible,
  choices,
  denied,
  findUnit,
  canonical,
  aliases,
  unavailable,
  type Result,
  type Runtime,
  type Unit,
  type UnitQuery,
  type View,
} from './domain.ts';
import { spokenCalendar, money, resolveDay, speak } from './language.ts';
import { dateLabel } from './contract.ts';

type UnitView = Extract<View, { kind: 'unit' }>;
type Field = { label: string; value: string };
const numeric = z.number().nonnegative().int();
const operation = z.object({
  total: numeric,
  items: z.array(z.object({ time: z.string().nullable(), state: z.string() })),
  names: z.array(z.string()).optional(),
});
const metrics = z
  .array(
    z.object({
      total: numeric,
      upcoming: numeric,
      completed: numeric,
      in_month: numeric,
      documents: numeric,
    }),
  )
  .length(1);
const position = z.object({
  total: numeric,
  items: z.array(
    z.object({
      product: z.string(),
      variant: z.string().nullable(),
      place: z.string(),
      available: z.string().regex(/^-?\d+(\.\d+)?$/),
      unit: z.string(),
    }),
  ),
});
const gastronomia = z.object({
  more: z.boolean(),
  items: z.array(
    z.object({
      label: z.string(),
      value: z.string().optional(),
      cents: z.number().int().safe().optional(),
      ready: z.boolean().optional(),
    }),
  ),
});
const operations: { slug: string; what: UnitQuery; title: string; menu: string; pattern: RegExp }[] = [
  {
    slug: 'soja-store',
    what: 'low',
    title: 'Estoque mínimo',
    menu: 'estoque',
    pattern: /abaixo.*(?:minim|limite)|repor|estoque baixo/,
  },
  {
    slug: 'soja-store',
    what: 'stock',
    title: 'Estoque disponível',
    menu: 'estoque',
    pattern: /estoque|saldos? (?:da loja|de produtos)/,
  },
  {
    slug: 'logistica',
    what: 'journeys',
    title: 'Deslocamentos',
    menu: 'transportes',
    pattern: /deslocamentos?|transportes?|viagens|viagem|motoristas?/,
  },
  {
    slug: 'logistica',
    what: 'guests',
    title: 'Próximos check-ins',
    menu: 'hospedes',
    pattern: /hospedes?|atendimentos?|check[- ]?ins?|hospedagens?|hotelaria/,
  },
  {
    slug: 'gastronomia',
    what: 'drinks',
    title: 'Bebidas por destino',
    menu: 'distribuicao-bebidas',
    pattern: /bebidas?|envasados?/,
  },
  { slug: 'gastronomia', what: 'energy', title: 'Energia cobrada', menu: 'energia', pattern: /energia|kwh/ },
  {
    slug: 'gastronomia',
    what: 'suppliers',
    title: 'Fornecedores',
    menu: 'fornecedores',
    pattern: /fornecedores?.*(?:gastronomia|alimentacao)|gastronomia.*fornecedores?/,
  },
  {
    slug: 'gastronomia',
    what: 'costs',
    title: 'Saldo aprovado por ponto',
    menu: 'gastos-por-ponto',
    pattern: /(?:gastos?|custos?).*(?:gastronomia|pontos?)|gastronomia.*(?:gastos?|custos?)/,
  },
  {
    slug: 'gastronomia',
    what: 'consumption',
    title: 'Crédito por consumo',
    menu: 'consumo',
    pattern: /consumo/,
  },
  {
    slug: 'gastronomia',
    what: 'points',
    title: 'Pontos de alimentação',
    menu: 'locais',
    pattern: /pontos? (?:da |de )?(?:gastronomia|alimentacao)|gastronomia.*pontos?/,
  },
];
function matchUnits(rt: Runtime, s: string) {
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
export function unitQuery(rt: Runtime, raw: string, open: boolean): View | Result | undefined {
  const s = spokenCalendar(raw),
    state = rt.previous.state;
  const old = state.view?.kind === 'unit' ? state.view : undefined;
  const names = matchUnits(rt, s);
  const op = operations.find((o) => o.pattern.test(s));
  const isMine = /minha (comissao|assessoria|unidade|frente)|meu (setor|time)/.test(s);
  const related =
    /equipe|membros?|integrantes?|pendencia|pendentes?|indicadores?|tarefas?|obrigacoes|(?:da|na) comissao/.test(
      s,
    );
  if (!op && !isMine && !related && !names.length && !(old && /^(e |amanha|hoje)/.test(s))) return;
  const year = s.includes('2026')
    ? 2026
    : s.includes('2028')
      ? 2028
      : (rt.input.screen?.cycle ?? old?.year ?? 2028);
  const day = resolveDay(s, rt.today);
  if (day === '') return answer('unit', 'Qual é a data da consulta?', { status: 'clarify' });
  let what: UnitQuery = /equipe|membros?|integrantes?/.test(s)
    ? 'team'
    : /pendencia|pendentes?/.test(s)
      ? 'pending'
      : (op?.what ??
        (/indicadores?|resumo|como (?:esta|anda|vai)|situacao/.test(s)
          ? 'metrics'
          : open
            ? 'menu'
            : old && day
              ? old.what
              : /tarefas?|obrigacoes|custos?|compras?|relatorio|fornecedor|contratos?|despesas?|orcamento|veiculos?|quant|checklist|venda|gastos?/.test(
                    s,
                  )
                ? 'other'
                : 'metrics'));
  const units = rt.scope?.units ?? [];
  const explicit = names.length ? names : op ? units.filter((u) => findUnit(u.slug)?.slug === op.slug) : [];
  if (op && names.length && what === op.what && !names.some((u) => findUnit(u.slug)?.slug === op.slug))
    what = 'other';
  if (op && !names.length && !explicit.length) return denied(rt);
  const mine = units.filter((u) => u.member && accessible(rt.scope, u));
  const prior = mine.find((u) => u.id === state.unit);
  const screen = units.find(
    (u) => findUnit(u.slug)?.slug === rt.input.screen?.unit && accessible(rt.scope, u),
  );
  const candidates = explicit.length
    ? explicit.filter((u) => accessible(rt.scope, u))
    : prior
      ? [prior]
      : screen && !isMine
        ? [screen]
        : mine;
  if (!candidates.length) return denied(rt);
  const toView = (u: Unit): UnitView => ({
    kind: 'unit',
    id: u.id,
    what,
    year,
    day: day ?? (what === old?.what ? old.day : undefined),
  });
  if (candidates.length > 1)
    return choices(
      'unit',
      'De qual unidade tu quer os dados?',
      candidates.map((u) => ({ label: u.name, view: toView(u) })),
    );
  return toView(candidates[0]);
}
export async function readUnit(rt: Runtime, view: UnitView, open: boolean): Promise<Result> {
  const { what, id, year } = view;
  const u = rt.scope?.units.find((u) => u.id === id);
  if (!rt.org || !u || !accessible(rt.scope, u)) return denied(rt);
  const module = findUnit(u.slug)!;
  const { slug } = module;
  const isStore = slug === 'soja-store';
  const op = operations.find((o) => o.what === what);
  if (op && op.slug !== slug) return denied(rt);
  if (isStore && ['stock', 'low'].includes(what)) {
    const access = z
      .object({ enabled: z.boolean(), capabilities: z.array(z.string()) })
      .parse(await rt.auth.rpc('soja_store_access', { _org_id: rt.org, _commission_id: id }));
    if (!access.enabled || !access.capabilities.includes('stock.view')) return denied(rt);
  }
  const state = { view, unit: id };
  if (open) {
    const menu =
      op?.menu ??
      (what === 'pending' && slug === 'logistica'
        ? 'transportes'
        : what === 'team' && slug !== 'gastronomia'
          ? 'equipe'
          : 'home');
    if (menu === 'home' && module.home.endsWith('/mapa-comercial'))
      return answer('unit', 'Abrindo a agenda da unidade.', {
        state,
        destination: { kind: 'agenda', unit: slug },
      });
    return answer('unit', 'Abrindo ' + u.name + '.', { state, destination: { kind: 'module', slug, menu } });
  }
  const fields: Field[] = [];
  const day = view.day ?? rt.today;
  let source = u.name,
    text = '',
    title = op?.title ?? u.name,
    privateData = false,
    empty = false;
  if (what === 'metrics' || what === 'menu') {
    const [data] = metrics.parse(await rt.auth.rpc('cronograma_unit_metrics', { _commission_id: id }));
    title = 'Agenda · ' + u.name;
    fields.push(
      { label: 'Eventos vinculados', value: String(data.total) },
      { label: 'A partir de hoje', value: String(data.upcoming) },
      { label: 'Concluídos', value: String(data.completed) },
      { label: 'No mês', value: String(data.in_month) },
      { label: 'Documentos', value: String(data.documents) },
    );
    text =
      'Na agenda de ' +
      u.name +
      ', há ' +
      (data.upcoming === 1 ? 'um evento' : data.upcoming + ' eventos') +
      ' a partir de hoje.';
    source = 'Indicadores da unidade';
  } else if (what === 'team' || what === 'pending' || what === 'journeys' || what === 'guests') {
    const data = operation.parse(
      await rt.auth.rpc('fenasoja_ai_operations', {
        _org: rt.org,
        _commission: id,
        _kind: what,
        _year: year,
        _day: view.day ?? null,
      }),
    );
    empty = data.total === 0;
    if (what === 'team') {
      title = 'Equipe · ' + u.name;
      fields.push(
        { label: 'Pessoas vinculadas', value: String(data.total) },
        ...(data.names ?? []).map((name, i) => ({ label: 'Integrante ' + (i + 1), value: name })),
      );
      text = 'A lista de ' + u.name + ' está na tela. Quer que eu leia os nomes?';
      privateData = true;
    } else {
      const logistic = slug === 'logistica';
      const category =
        what === 'guests'
          ? 'Check-ins'
          : what === 'journeys'
            ? 'Deslocamentos'
            : logistic
              ? 'Deslocamentos pendentes'
              : 'Eventos pendentes ou sem data';
      title = category;
      source = u.name + (logistic ? ' · Edição ' + year : ' · Agenda da unidade');
      fields.push(
        { label: category, value: String(data.total) },
        ...data.items.map((i) => ({
          label: i.time ?? 'Horário indefinido',
          value: i.state.replaceAll('_', ' '),
        })),
      );
      const singular =
        what === 'guests'
          ? 'check-in'
          : what === 'journeys'
            ? 'deslocamento'
            : logistic
              ? 'deslocamento pendente'
              : 'evento pendente ou sem data';
      const first = data.items[0];
      text =
        'Em ' +
        u.name +
        ', encontrei ' +
        (data.total === 1 ? 'um ' + singular : data.total + ' ' + category.toLowerCase()) +
        (view.day ? ' para ' + dateLabel(view.day) : '') +
        '.';
      if (first?.time) text += ' O primeiro horário é ' + first.time.replace(/ (\d\d:\d\d)$/, ' às $1') + '.';
      if (data.total > data.items.length && data.items.length)
        text += ' Mostro os próximos ' + data.items.length + '.';
    }
  } else if (what === 'low')
    return answer(
      'unit',
      'Não encontrei um limite oficial de reposição da Soja Store. Quer abrir as posições de estoque?',
      { source, state, status: 'unavailable', actions: ['open'] },
    );
  else if (what === 'stock') {
    const data = position.parse(await rt.auth.rpc('fenasoja_ai_store', { _org: rt.org, _commission: id }));
    if (data.total > 0 && data.items.length === 0) return unavailable('unit', ['open'], state);
    empty = data.total === 0;
    text =
      'A Soja Store tem ' +
      (data.total === 1 ? 'uma posição' : data.total + ' posições') +
      ' de estoque.' +
      (data.total > data.items.length ? ' Mostro as primeiras ' + data.items.length + '.' : '');
    fields.push(
      ...data.items.map((x) => ({
        label: [x.product, x.variant, x.place].filter(Boolean).join(' · '),
        value:
          x.available
            .replace(/(\.\d*?)0+$/, '$1')
            .replace(/\.$/, '')
            .replace('.', ',') +
          ' ' +
          x.unit,
      })),
    );
  } else if (op && op.slug === 'gastronomia') {
    const data = gastronomia.parse(
      await rt.auth.rpc('fenasoja_ai_gastro', { _org: rt.org, _commission: id, _kind: what, _day: day }),
    );
    source = u.name + ' · ' + dateLabel(day);
    empty = data.items.length === 0;
    for (const item of data.items) {
      if (item.value === undefined && item.cents === undefined) return unavailable('unit', ['open'], state);
      fields.push({
        label: item.label,
        value: item.value ?? (item.ready ? money(item.cents!) : 'Cobertura incompleta'),
      });
    }
    privateData = ['energy', 'costs', 'consumption', 'suppliers'].includes(what);
    text =
      title +
      ' em ' +
      u.name +
      ', ' +
      dateLabel(day) +
      '.' +
      (data.more ? ' Mostro os primeiros 12 registros.' : '');
  } else return unavailable('unit', ['open'], state);
  if (empty)
    return answer('unit', 'Não encontrei registros nessa consulta de ' + u.name + '.', {
      source,
      state,
      status: 'empty',
      actions: ['open'],
    });
  const localReading = privateData
    ? speak(
        title +
          '. ' +
          fields
            .slice(0, 8)
            .map((f) => f.label + ', ' + f.value)
            .join('. ') +
          '.',
      )
    : undefined;
  return answer('unit', text, {
    state,
    source,
    actions: privateData ? ['open', 'private'] : ['open'],
    localReading,
    spokenText: privateData ? 'O resumo de ' + u.name + ' está na tela. Quer que eu leia?' : speak(text),
    card: { type: 'summary', title, fields, private: privateData },
  });
}
