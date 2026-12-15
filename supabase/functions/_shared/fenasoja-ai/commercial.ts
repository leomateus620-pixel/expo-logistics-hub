import { z } from 'zod';
import { aggregateDashboardRecords, resolveDashboardLotValue } from './dashboard.js';
import {
  answer,
  catalog,
  choices,
  denied,
  discrete,
  expired,
  unavailable,
  type Commercial,
  type Result,
  type Runtime,
  type State,
} from './domain.ts';
import { dateLabel, percent, type Action } from './contract.ts';
import { segmentName } from './commercial-language.ts';
import { fold, money, speak } from './language.ts';

const uuid = z.string().uuid();
const count = z.number().int().nonnegative().safe();
const label = z.string().nullable();
const price = z.number().finite().nonnegative().nullable().optional();
const status = z.enum([
  'AVAILABLE',
  'SOLD',
  'SALE_OPEN',
  'BLOCKED',
  'UNAVAILABLE',
  'IN_NEGOTIATION',
  'RESERVED',
  'CEDED',
]);
const unit = z.enum(['FOOD_POINT', 'FIXED_PACKAGE', 'SQUARE_METER']);
const basic = z.object({
  id: uuid,
  number: label,
  label,
  block: label,
  area: z.number().nullable(),
  status,
  unit,
});
const row = basic.extend({
  entity: uuid,
  segment: label,
  hall: label,
  structure: label,
  sale: price,
  renewal: price,
  second: price,
});
const detail = z.object({ id: uuid, status, area: z.number().nullable(), renewal: price, second: price });
const snapshot = z.object({ project: uuid, rows: z.array(row) });
const inventory = z.object({
  contexts: z.array(
    z.object({
      id: uuid,
      identifier: z.string(),
      label: z.string(),
      kind: z.enum(['pavilion', 'block', 'structure']),
    }),
  ),
  lots: z.array(basic.extend({ entity_id: uuid, group_id: uuid.nullable() })),
  revision: z.string().min(1),
});
type Row = z.infer<typeof row>;
const labels: Record<Row['status'], string> = {
  SOLD: 'Vendido',
  SALE_OPEN: 'Venda em aberto',
  AVAILABLE: 'Disponível',
  BLOCKED: 'Bloqueado',
  IN_NEGOTIATION: 'Em negociação',
  RESERVED: 'Reservado',
  UNAVAILABLE: 'Indisponível',
  CEDED: 'Espaço cedido',
};
const decimal = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const toCents = (n: number) => Math.round((n + Number.EPSILON) * 100);
const hallFor = (n?: number) => catalog.pavilions.find((p) => p.number === n)?.identifier;
const hallNumber = (identifier: string | null) =>
  catalog.pavilions.find((p) => p.identifier === identifier)?.number;
const localName = (r: Row) => {
  const hall = hallNumber(r.hall);
  const number = r.number?.trim();
  const title =
    r.unit === 'FOOD_POINT' || r.unit === 'FIXED_PACKAGE'
      ? (r.label ?? 'Ponto de alimentação')
      : number
        ? (hall ? 'Módulo ' : 'Lote ') + number
        : (r.label ?? 'Espaço sem número');
  return [
    title,
    hall
      ? 'Pavilhão ' + hall
      : (r.structure ?? (r.block && !/^P[0-9]+$/.test(r.block) ? 'Quadra ' + r.block : null)),
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 200);
};
function scopeName(q: Commercial) {
  return (
    [
      q.segment ? segmentName(q.segment) : null,
      q.hall ? 'Pavilhão ' + q.hall : null,
      q.block ? 'Quadra ' + q.block : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'Mapa Comercial'
  );
}
type Pre = NonNullable<Runtime['scope']>['president'][number];
export async function rows(
  rt: Runtime,
  q: Commercial,
  mode: 'find' | 'price' | 'available' | 'inventory' | 'value' | 'map',
  president?: Pre,
): Promise<Row[]> {
  const hall = hallFor(q.hall);
  if (q.hall && !hall) return [];
  if (president) {
    const args = { p_org_id: rt.org, p_project_id: president.project_id, p_slug: president.slug };
    const result = inventory.parse(
      await rt.auth.rpc('president_map_inventory', { ...args, p_known_revision: null }),
    );
    const groups = new Map(result.contexts.map((g) => [g.id, g]));
    const matches: Row[] = result.lots.flatMap((l) => {
      const group = l.group_id ? groups.get(l.group_id) : undefined;
      const pavilion = group?.kind === 'pavilion' ? group.identifier : null;
      if (
        (hall && pavilion !== hall) ||
        (q.lot && l.id !== q.lot) ||
        (q.block && l.block?.toUpperCase() !== q.block) ||
        (q.number && q.number.replace(/^0+/, '') !== l.number?.toUpperCase().replace(/^0+/, '')) ||
        (q.name && !fold(l.label ?? '').includes(fold(q.name))) ||
        (mode === 'available' && l.status !== 'AVAILABLE')
      )
        return [];
      return [
        {
          ...l,
          entity: l.entity_id,
          segment: president.slug,
          hall: pavilion,
          structure: group?.kind === 'structure' ? group.label : null,
        },
      ];
    });
    if (mode === 'price' && matches.length === 1 && q.lot) {
      const single = detail.parse(await rt.auth.rpc('president_map_detail', { ...args, p_lot_id: q.lot }));
      if (single.id !== q.lot || single.status !== matches[0].status) return [];
      return [{ ...matches[0], ...single }];
    }
    return matches;
  }
  const filters = Object.fromEntries(
    Object.entries({ hall, block: q.block, number: q.number, name: q.name }).filter(([, v]) => !!v),
  );
  const result = snapshot.parse(
    await rt.auth.rpc('fenasoja_ai_map', {
      _org: rt.org,
      _segment: q.segment ?? null,
      _mode: mode,
      _lot: q.lot ?? null,
      _filters: filters,
    }),
  );
  if (result.project !== rt.scope?.project) return [];
  return result.rows;
}
export function aggregate(data: Row[], second = false) {
  const seen = new Set<string>();
  const records = data.map((r) => {
    if (seen.has(r.id)) throw Error('Espaço repetido na projeção');
    seen.add(r.id);
    const lot = {
      id: r.id,
      entityId: r.entity,
      status: r.status,
      commercialUnit: r.unit,
      sales:
        r.sale == null
          ? []
          : [
              {
                lotId: r.id,
                status: r.status === 'SALE_OPEN' ? 'OPEN' : 'CONFIRMED',
                negotiatedValue: r.sale,
              },
            ],
      officialPricing2028: {
        lotId: r.id,
        entityId: r.entity,
        resolutionStatus: 'VERIFICADO',
        renovacaoTotal: r.renewal ?? null,
        segundaTotal: r.second ?? null,
      },
    };
    return {
      lot,
      officialAreaSqm: r.unit === 'SQUARE_METER' && r.area != null && r.area > 0 ? r.area : null,
      value: resolveDashboardLotValue(lot, second ? 'SEGUNDA' : 'RENOVACAO'),
    };
  });
  return aggregateDashboardRecords(records);
}
function withView(q: Commercial): State {
  return { view: { kind: 'commercial', query: q } };
}
const sourceFor = (president?: Pre) =>
  president ? 'Presidência · ' + segmentName(president.slug) : 'Dashboard Comercial · Visão interna';
async function daily(rt: Runtime, q: Commercial): Promise<Result> {
  const state = withView(q);
  if (q.segment || q.hall || q.block || !q.day) return unavailable('commercial', ['open'], state);
  const raw = await rt.auth.rpc('fenasoja_ai_commercial', { _org: rt.org, _kind: q.metric, _day: q.day });
  if (!raw) return unavailable('commercial', ['open'], state);
  const date = dateLabel(q.day);
  const source = sourceFor();
  if (q.metric === 'installments') {
    const d = z.object({ paid: count, installments: count, incomplete: z.boolean() }).parse(raw);
    if (d.incomplete)
      return answer(
        'commercial',
        'Há parcelas sem data ou sem conciliação. Não consegui confirmar o total do dia.',
        { source, state, status: 'unavailable', actions: ['open'] },
      );
    return answer('commercial', discrete, {
      external: true,
      localReading: speak('Baixas de parcelas em ' + date + ', ' + money(d.paid) + ', com taxas cobertas.'),
      source,
      state,
      actions: ['open', 'private'],
      card: {
        type: 'summary',
        title: 'Parcelas baixadas · ' + date,
        private: true,
        fields: [
          { label: 'Parcelas', value: String(d.installments) },
          { label: 'Cobrança baixada', value: money(d.paid) },
        ],
      },
    });
  }
  const data = z.object({ registered: count, completed: count, unknown: count }).parse(raw);
  const note = data.unknown ? ' Há pedidos sem evidência suficiente de conclusão no histórico.' : '';
  const registered =
    data.registered === 1 ? 'um pedido ativo cadastrado' : data.registered + ' pedidos ativos cadastrados';
  const completed =
    data.completed === 1
      ? 'um pedido com assinatura concluída'
      : data.completed + ' pedidos com assinatura concluída';
  const text =
    (q.day === rt.today ? 'Hoje' : 'No dia ' + date) +
    ', houve ' +
    registered +
    ' e ' +
    completed +
    '.' +
    note;
  return answer('commercial', text, {
    source,
    state,
    actions: ['open'],
    card: {
      type: 'summary',
      title: 'Pedidos · ' + date,
      private: false,
      fields: [
        { label: 'Cadastrados no dia', value: String(data.registered) },
        { label: 'Assinatura concluída no dia', value: String(data.completed) },
        { label: 'Histórico sem comprovação', value: String(data.unknown) },
      ],
    },
  });
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
function inventoryAnswer(
  q: Commercial,
  data: Row[],
  stats: ReturnType<typeof aggregate>,
  president?: Pre,
): Result {
  // Quantities always use Dashboard's complete eligible snapshot, never the 65-row map lookup.
  const sold = q.metric === 'soldList';
  const status = sold ? ('SOLD' as const) : ('AVAILABLE' as const);
  const total = sold ? stats.soldLots : stats.availableLots;
  const title = scopeName(q),
    source = sourceFor(president),
    state = withView(q);
  if (!stats.commercialLots)
    return answer('commercial', 'Não há espaços comercializáveis nesse recorte.', {
      source,
      state,
      status: 'empty',
      actions: ['open'],
    });
  const groups = new Map<string, string[]>();
  let food = 0,
    modules = 0;
  for (const r of data) {
    if (r.status !== status) continue;
    const point = r.unit !== 'SQUARE_METER';
    if (point) food++;
    const hall = hallNumber(r.hall);
    if (!point && r.hall) modules++;
    const segment = r.segment ? segmentName(r.segment) : null;
    const zone = r.hall
      ? hall
        ? 'Pavilhão ' + hall
        : 'Pavilhão sem identificação'
      : point
        ? r.structure?.trim()
        : r.block?.trim()
          ? 'Quadra ' + r.block.trim()
          : null;
    const label = (
      (!sold && segment && !q.segment
        ? segment
        : [segment && !q.segment && !hall ? segment : null, zone].filter(Boolean).join(' · ')) ||
      segment ||
      (point ? 'Pontos de alimentação' : 'Outros espaços')
    ).slice(0, 220);
    const name = point
      ? r.label?.trim() || 'Ponto sem nome'
      : r.number?.trim()
        ? (r.hall ? 'Módulo ' : 'Lote ') + r.number.trim()
        : r.label?.trim() || (r.area ? 'Espaço de ' + decimal(r.area) + ' m²' : 'Espaço sem número');
    const items = groups.get(label) ?? [];
    items.push(name.slice(0, 220));
    groups.set(label, items);
  }
  const sections = [...groups]
    .map(([label, names]) => ({
      label,
      count: names.length,
      ...(sold ? { names: names.sort(collator.compare) } : {}),
    }))
    .sort((a, b) => b.count - a.count || collator.compare(a.label, b.label));
  const scope = president
    ? 'Na visão da presidência de ' + title
    : title === 'Mapa Comercial'
      ? 'Na visão interna do Mapa Comercial'
      : 'Na visão interna de ' + title;
  const noun = (amount: number, one: string, many: string) => amount + ' ' + (amount === 1 ? one : many);
  const property = (count: number) =>
    sold ? (count === 1 ? 'vendido' : 'vendidos') : count === 1 ? 'disponível' : 'disponíveis';
  const lots = total - food - modules;
  const parts = [
    lots && noun(lots, 'lote', 'lotes'),
    modules && noun(modules, 'módulo', 'módulos'),
    food && noun(food, 'ponto de alimentação', 'pontos de alimentação'),
  ].filter((x): x is string => !!x);
  let text = scope + ', ';
  if (!total) text += 'não há espaços ' + property(0) + '.';
  else if (parts.length === 1) text += 'há ' + parts[0] + ' ' + property(total) + '.';
  else {
    const breakdown = parts.slice(0, -1).join(', ') + ' e ' + parts.at(-1);
    text += 'há ' + breakdown + ' ' + property(total) + '. São ' + total + ' espaços ao todo.';
  }
  if (sold && total) {
    if (total <= 3 && !food)
      text +=
        ' ' + sections.map((section) => section.label + ', ' + section.names!.join(', ')).join('. ') + '.';
    else text += ' A lista está organizada por localização.';
  }
  return answer('commercial', text, {
    state,
    source,
    actions: [sold ? 'availableCount' : 'soldList', 'open'],
    card: {
      type: 'inventory',
      title,
      status,
      total,
      food,
      modules,
      commercial: stats.commercialLots,
      groups: sections,
    },
  });
}

function summarize(q: Commercial, data: Row[], president?: Pre): Result {
  const state = withView(q),
    source = sourceFor(president),
    title = scopeName(q);
  const stats = aggregate(data, q.second);
  if (q.metric === 'soldList' || q.metric === 'availableCount')
    return inventoryAnswer(q, data, stats, president);
  const amount = q.metric === 'confirmed' || q.metric === 'potential';
  if (amount) {
    if (
      (q.metric === 'confirmed' ? stats.byStatus.SOLD.pricePendingCount : stats.lotsWithoutPrice) > 0 ||
      !stats.commercialLots
    )
      return answer(
        'commercial',
        'Faltam valores oficiais para conferir esse total. Quer abrir a Dashboard?',
        { source, status: 'unavailable', actions: ['open'], state },
      );
    const label =
      q.metric === 'confirmed'
        ? 'Valor dos espaços vendidos'
        : q.second
          ? 'Potencial na segunda etapa'
          : 'Potencial na renovação';
    const value = money(toCents(q.metric === 'confirmed' ? stats.soldValue : stats.totalKnownValue));
    return answer('commercial', discrete, {
      localReading: speak(title + '. ' + label + ', ' + value + ', sem taxas adicionais de pedido.'),
      external: true,
      state,
      source,
      actions: ['private', 'open', 'count'],
      card: {
        type: 'summary',
        title,
        private: true,
        fields: [
          { label, value },
          { label: 'Base', value: 'Espaços, sem taxas adicionais do pedido. Não representa caixa.' },
        ],
      },
    });
  }
  const byArea = q.metric === 'area';
  const unit = byArea ? 'm²' : 'espaços';
  const numerator = byArea ? stats.soldAreaSqm : stats.soldLots;
  const denominator = byArea ? stats.totalAreaSqm : stats.commercialLots;
  const hasGap = byArea && stats.lotsWithoutOfficialArea > 0;
  const coverage =
    stats.commercialAreaLots - stats.lotsWithoutOfficialArea + ' de ' + stats.commercialAreaLots;
  const actions: Action[] = [byArea ? 'count' : 'area', 'open'];
  if (!denominator || hasGap) {
    return answer(
      'commercial',
      title +
        '. ' +
        (hasGap
          ? 'Há metragens ausentes. A cobertura é de ' + coverage + ' espaços com área.'
          : 'Não há base para calcular esse percentual.'),
      {
        state,
        source,
        status: 'unavailable',
        actions,
        card: {
          type: 'summary',
          title,
          private: false,
          fields: [
            { label: 'Espaços comercializáveis', value: String(stats.commercialLots) },
            { label: 'Cobertura de metragem', value: coverage },
          ],
        },
      },
    );
  }
  const share = percent(numerator, denominator);
  const scope = president
    ? 'Na visão da presidência de ' + title
    : title === 'Mapa Comercial'
      ? 'Na visão interna do Mapa Comercial'
      : 'Na visão interna de ' + title;
  const text =
    scope +
    ', ' +
    decimal(numerator) +
    ' de ' +
    decimal(denominator) +
    ' ' +
    unit +
    (numerator === 1 ? ' está vendido.' : ' estão vendidos.') +
    ' Isso dá ' +
    share +
    '.';
  const fields = [
    { label: 'Em aberto', value: String(stats.saleOpenLots) },
    { label: 'Bloqueados', value: String(stats.blockedLots) },
    { label: 'Cessões excluídas', value: String(stats.byStatus.CEDED.lotCount) },
  ];
  if (byArea) fields.push({ label: 'Cobertura de metragem', value: coverage });
  if (q.metric === 'overview' && !president && stats.byStatus.SOLD.pricePendingCount === 0)
    actions.unshift('confirmed');
  return answer('commercial', text, {
    state,
    source,
    actions,
    card: { type: 'progress', title, numerator, denominator, unit, fields, complete: true },
  });
}
function individual(q: Commercial, item: Row, pre?: Pre): Result {
  const title = localName(item),
    status = labels[item.status];
  const source = pre ? sourceFor(pre) : 'Mapa Comercial · Cadastro vigente';
  const fields: { label: string; value: string }[] = [];
  const sector = item.segment && segmentName(item.segment);
  if (sector) fields.push({ label: 'Setor', value: sector });
  const area = item.area && item.area > 0 ? decimal(item.area) + ' m²' : null;
  if (area) fields.push({ label: 'Área oficial', value: area });
  if (item.structure) fields.push({ label: 'Estrutura', value: item.structure });
  if (item.status === 'CEDED') fields.push({ label: 'Valor da operação', value: money(0) });
  const hasPrice = item.renewal != null || item.second != null;
  const original = item.status === 'CEDED' ? ' original' : '';
  if (item.renewal != null)
    fields.push({ label: 'Renovação' + original, value: money(toCents(item.renewal)) });
  if (item.second != null)
    fields.push({ label: 'Segunda etapa' + original, value: money(toCents(item.second)) });
  const text =
    title +
    '. ' +
    status +
    (area ? ', ' + area : '') +
    '.' +
    (q.metric === 'price' && !hasPrice
      ? ' O preço não está disponível nessa consulta.'
      : hasPrice
        ? ' O preço está na tela. Quer que eu leia?'
        : '');
  const state = withView({ ...q, lot: item.id, metric: q.metric === 'price' ? 'price' : 'lot' });
  return answer('commercial', text, {
    source,
    state,
    resource: item.id,
    actions: hasPrice ? ['open', 'private'] : ['open'],
    localReading: hasPrice
      ? speak(title + '. ' + fields.map((f) => f.label + ', ' + f.value).join('. '))
      : undefined,
    card: { type: 'lot', title, id: item.id, status: item.status, fields },
  });
}

export async function readCommercial(rt: Runtime, query: Commercial, open = false): Promise<Result> {
  const scope = rt.scope;
  if (!scope || !rt.org) return denied(rt);
  const q = { ...query };
  const single = ['map', 'lot', 'available', 'price'].includes(q.metric);
  const analysis = !single || !!q.dashboard;
  const moneyTotal = ['orders', 'installments', 'potential', 'confirmed', 'ambiguous'].includes(q.metric);
  const internal = scope.map && scope.analytics;
  const managers = internal && scope.sales;
  if (moneyTotal && !managers) return denied(rt);
  if (q.hall && (!scope.map || q.president || (analysis && !internal))) {
    if (q.segment && q.segment !== 'industria-comercio-servicos') return denied(rt);
    q.segment = 'industria-comercio-servicos';
  }
  const usePresident =
    !moneyTotal &&
    (q.president ||
      (analysis && !internal) ||
      (!analysis &&
        !scope.map &&
        (!q.segment || !scope.segments.includes(q.segment)) &&
        scope.president.some((s) => !q.segment || s.slug === q.segment)));
  let pre: Pre | undefined;
  if (usePresident) {
    const grants = scope.president.filter((p) => segmentName(p.slug) && (!q.segment || q.segment === p.slug));
    if (!grants.length) return denied(rt);
    if (grants.length !== 1) {
      if (new Set(grants.map((p) => p.slug)).size !== grants.length) return unavailable('commercial');
      return choices(
        'commercial',
        'Qual visão de presidência tu quer consultar?',
        grants.map((p) => ({
          label: segmentName(p.slug)!,
          view: { kind: 'commercial', query: { ...q, segment: p.slug, president: true } },
        })),
      );
    }
    pre = grants[0];
    q.president = true;
    q.segment = pre.slug;
  } else if (analysis && !internal) return denied(rt);
  else if (!scope.map) {
    const segments = scope.segments.filter((s) => !!segmentName(s));
    if (!segments.length || (q.segment && !segments.includes(q.segment))) return denied(rt);
    if (!q.segment && segments.length > 1)
      return choices(
        'commercial',
        'Em qual setor?',
        segments.map((s) => ({
          label: segmentName(s)!,
          view: { kind: 'commercial', query: { ...q, segment: s } },
        })),
      );
    q.segment = q.segment ?? segments[0];
  }
  if (!pre && !scope.project) return unavailable('commercial');
  const state = withView(q);
  if (q.hall && !hallFor(q.hall))
    return answer('commercial', 'Não consegui confirmar esse pavilhão nesta edição.', {
      status: 'unavailable',
      source: 'Mapa Comercial',
    });
  if (open && q.metric !== 'lot' && q.metric !== 'price') {
    if (!pre) await rows(rt, q, 'map');
    const dashboard = analysis && q.metric !== 'available';
    return answer('commercial', dashboard ? 'Abrindo a Dashboard autorizada.' : 'Abrindo o mapa.', {
      state,
      destination: { kind: 'map', segment: q.segment, dashboard, president: !!pre },
    });
  }
  if (q.metric === 'ambiguous')
    return choices(
      'commercial',
      'Tu quer o total já confirmado ou o valor comercial de todos os espaços?',
      [
        { label: 'Total confirmado', view: { kind: 'commercial', query: { ...q, metric: 'confirmed' } } },
        { label: 'Todos os espaços', view: { kind: 'commercial', query: { ...q, metric: 'potential' } } },
      ],
      state,
    );
  if (q.metric === 'installments' || q.metric === 'orders') return daily(rt, q);
  if (q.metric === 'map')
    return answer('commercial', 'Quer abrir o mapa de ' + scopeName(q) + '?', {
      status: 'clarify',
      state,
      actions: ['open'],
    });
  if (!single) {
    const values = moneyTotal || (q.metric === 'overview' && managers && !pre);
    const data = await rows(rt, q, values ? 'value' : 'inventory', pre);
    if (!data.length) return unavailable('commercial', ['open'], state);
    return summarize(q, data, pre);
  }
  if (!q.lot && !q.number && !q.name && q.metric !== 'available')
    return answer('commercial', 'Qual é o número e a quadra ou o pavilhão?', { status: 'clarify', state });
  const candidates = await rows(rt, q, q.metric === 'available' ? 'available' : 'find', pre);
  if (!candidates.length)
    return q.lot
      ? expired()
      : answer('commercial', 'Não encontrei esse espaço no recorte autorizado.', {
          source: 'Mapa Comercial',
          status: 'empty',
          state,
          actions: ['open'],
        });
  if (candidates.length > 1 || q.metric === 'available') {
    if (candidates.length > 64)
      return answer('commercial', 'Tem várias opções. Qual a quadra ou o pavilhão?', {
        status: 'clarify',
        state,
      });
    return choices(
      'commercial',
      q.metric === 'available'
        ? 'Disponíveis em ' + scopeName(q) + '. Qual espaço tu quer consultar?'
        : 'Encontrei mais de um espaço. Qual deles?',
      candidates.map((c) => ({
        label: localName(c),
        view: {
          kind: 'commercial',
          query: { ...q, lot: c.id, metric: q.metric === 'price' ? 'price' : 'lot' },
        },
      })),
      state,
    );
  }
  const item = candidates[0];
  if (open)
    return answer('commercial', 'Abrindo ' + localName(item) + '.', {
      resource: item.id,
      state: withView({ ...q, lot: item.id }),
      destination: { kind: 'map', segment: q.segment, lot: item.id, dashboard: false, president: !!pre },
    });
  if (q.metric === 'price') {
    const withPrice = await rows(rt, { ...q, lot: item.id }, 'price', pre);
    if (withPrice.length !== 1 || withPrice[0].id !== item.id || withPrice[0].status !== item.status)
      return expired();
    return individual(q, withPrice[0], pre);
  }
  return individual(q, item, pre);
}
