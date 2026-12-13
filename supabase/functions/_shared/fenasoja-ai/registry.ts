import { accessible, answer, catalog, denied, findUnit, type Runtime, type View } from './domain.ts';
import type { Modules } from './router.ts';
import { commercialQuery, multipleReferences, segmentName } from './commercial-language.ts';
import { readCommercial } from './commercial.ts';
import { readFinance, financeQuery } from './finance.ts';
import { readVenue, venueQuery } from './venue.ts';
import { readUnit, unitQuery } from './units.ts';
import { spokenCalendar } from './language.ts';

const finance =
  /\b(financeiro|financeira|fluxo de caixa|entrada de caixa|orcamento|previsto|comprometido|receitas?|recebido|despesas?|despesa paga|saldo de caixa)\b/;
const venue = /\b(restaurante|arena|reserva confirmada|proxima reserva)\b/;
function isFollow(s: string) {
  return /^(?:e |mas |agora )?(?:em |no |na )?(?:amanha|hoje|ontem|das|ate|as|quinta|segunda|terca|quarta|sexta|sabado|domingo|depois|de tarde|de noite|de manha|a tarde|2026|2028|na edicao|historico|operacional|e o saldo|o saldo)\b/.test(
    s,
  );
}
export const registry: Modules = {
  async match(rt, raw, open) {
    const s = spokenCalendar(raw),
      previous = rt.previous.state.view;
    const follow = isFollow(s);
    if (venue.test(s) || (previous?.kind === 'venue' && follow))
      return { kind: 'venue', query: venueQuery(rt, s) };
    if (
      (finance.test(s) &&
        !/\b(vendas|lotes|gastronomia|gastronomico|soja store|logistica|comercial)\b/.test(s)) ||
      (previous?.kind === 'finance' && follow)
    )
      return financeQuery(rt, s);
    if (/(parcelas baixadas?|baixado em parcelas)/.test(s))
      return { kind: 'commercial', query: { metric: 'installments', day: rt.today } };
    if (
      /exporta|soma|some |lista.*precos|precos.*(?:lote|espaco)|compare|comparacao/.test(s) &&
      /preco|venda|lote|espaco|valor|total|exporta/.test(s)
    ) {
      if (!rt.scope?.map || !rt.scope.analytics || !rt.scope.sales) return denied(rt);
      return answer(
        'commercial',
        'Posso consultar o total confirmado ou o potencial dos espaços. Qual deles?',
        {
          status: 'clarify',
          actions: ['confirmed', 'potential'],
          state: { view: { kind: 'commercial', query: { metric: 'ambiguous' } } },
        },
      );
    }
    // Evita interpretar nomes como "Espaço do Automóvel" como consulta de vendas.
    if (
      /\b(equipe|integrantes?|membros?|documentos?|tarefas?|indicadores?|pendencias?|pendentes?)\b/.test(s) &&
      !/\b(vend\w*|comercia\w*|mapa|painel|dashboard|lotes?|precos?|area|valor\w*|pavilhao|estoque)\b/.test(s)
    ) {
      const unit = unitQuery(rt, raw, open);
      if (unit) return unit;
    }
    if (
      /\b(veiculos?|frota|carrinhos?|checklist|agenda operacional|transporte|deslocamentos?)\b/.test(s) &&
      !/\b(lote|mapa|venda|dashboard comercial)\b/.test(s)
    )
      return unitQuery(rt, raw, open);
    if (multipleReferences(raw)) {
      const scope = rt.scope;
      if (!scope || !(scope.map || scope.segments.length || scope.president.length)) return denied(rt);
      if (
        /preco|valor|somar?|quanto custa|quanto vale|exporta/.test(s) &&
        !(scope.map && scope.analytics && scope.sales)
      )
        return denied(rt);
      return answer(
        'commercial',
        'Ouvi mais de um número. Qual espaço tu quer ver? Diz um número e a quadra ou o pavilhão.',
        {
          status: 'clarify',
        },
      );
    }
    const query = commercialQuery(rt, raw, open);
    if (query) return { kind: 'commercial', query };
    return unitQuery(rt, raw, open);
  },
  async read(rt, v, open) {
    switch (v.kind) {
      case 'finance':
        return readFinance(rt, v, open);
      case 'unit':
        return readUnit(rt, v, open);
      case 'venue':
        return readVenue(rt, v.query, open);
      case 'commercial':
        return readCommercial(rt, v.query, open);
    }
  },
  async menu(rt: Runtime) {
    const scope = rt.scope;
    const options: { label: string; view: View }[] = [];
    if (!scope) return options;
    if (scope.venue)
      options.push({
        label: 'Restaurante e Arena',
        view: { kind: 'venue', query: { kind: 'availability' } },
      });
    if (scope.finance)
      options.push({
        label: 'Financeiro Gerencial',
        view: { kind: 'finance', what: 'summary', year: rt.input.screen?.cycle ?? 2028 },
      });
    if (scope.map && scope.project)
      options.push({ label: 'Mapa Comercial', view: { kind: 'commercial', query: { metric: 'map' } } });
    if (scope.analytics && scope.map && scope.project)
      options.push({
        label: 'Dashboard Comercial',
        view: { kind: 'commercial', query: { metric: 'count', dashboard: true } },
      });
    for (const p of scope.president)
      if (segmentName(p.slug))
        options.push({
          label: 'Presidência · ' + segmentName(p.slug),
          view: {
            kind: 'commercial',
            query: { metric: 'count', president: true, segment: p.slug, dashboard: true },
          },
        });
    for (const u of scope.units) {
      if (!accessible(scope, u)) continue;
      const entry = findUnit(u.slug)!;
      if (
        entry.home.endsWith('/mapa-comercial') &&
        entry.map &&
        (scope.map || scope.segments.includes(entry.map))
      ) {
        options.push({
          label: u.name,
          view: { kind: 'commercial', query: { metric: 'map', segment: entry.map } },
        });
        continue;
      }
      options.push({
        label: u.name,
        view: { kind: 'unit', id: u.id, what: 'menu', year: rt.input.screen?.cycle ?? 2028 },
      });
    }
    return options;
  },
};
