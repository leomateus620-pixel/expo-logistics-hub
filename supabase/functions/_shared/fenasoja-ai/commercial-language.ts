import { fold, resolveDay, normalizeLot } from './language.ts';
import { catalog, type Runtime, type Commercial } from './domain.ts';
const segments = [
  ['exporural', /\bexpo\s*rural\b/],
  ['industria-comercio-servicos', /\b(?:industria|ics)\b/],
  ['espaco-automovel', /\b(?:automoveis|automovel|carros)\b/],
  ['gastronomia', /\b(?:gastronomia|alimentacao|ponto sanduiche)\b/],
] as const;
export const segmentName = (id: string) =>
  id === 'exporural' ? 'Expo Rural' : catalog.units.find((u) => u.map === id)?.name;
export const segmentFor = (text: string) => segments.find(([, pattern]) => pattern.test(fold(text)))?.[0];
// Multiple references must never resolve to the first price or detail.
// “70 e 2” may be one misformatted number or two distinct lots.
export function multipleReferences(raw: string) {
  const s = normalizeLot(raw);
  const spaces =
    /\b(?:lotes?|modulos?|estandes?|stands?|boxes?|box|espacos?|parcelas?)\s+(?:numero\s+|n[º.o°]?\s*)?\d+[a-z]?\b/g;
  const halls = /\b(?:pavilh(?:ao|oes) *|p)\d{1,2}\b/g;
  for (const field of [spaces, halls]) {
    const refs = [...s.matchAll(field)];
    if (refs.length > 1) return true;
    const first = refs[0];
    if (
      first &&
      /^(?:\s*[,/+-]\s*|\s+(?:e|ao|a|ou|ate|mais)\s+(?:o\s+)?)(?:\d|um\b|dois\b|tres\b|quatro\b|cinco\b|seis\b|sete\b|oito\b|nove\b|dez\b|vinte\b|trinta\b|quarenta\b|cinquenta\b|sessenta\b|setenta\b|oitenta\b|noventa\b|cento\b)/.test(
        s.slice(first.index! + first[0].length),
      )
    )
      return true;
  }
  return /\bquadras? [a-z]{1,2} (?:e|ou) (?:a |quadra )?[a-z]\b/.test(s);
}
export function commercialQuery(rt: Runtime, raw: string, open: boolean): Commercial | undefined {
  const s = normalizeLot(raw),
    previous = rt.previous.state.view;
  const old = previous?.kind === 'commercial' ? previous.query : undefined;
  const direct = segmentFor(raw);
  const hallMatch = s.match(/\b(?:pavilhao *|p)(\d{1,2})\b/);
  const block = s.match(/\bquadra\s+([a-z]{1,2})\b/)?.[1]?.toUpperCase();
  const number = s
    .match(
      /\b(?:lote|modulo|estande|stand|box|espaco|parcela) *(?:n[º.o°]? *|numero )?(\d{1,5}[a-z]?)\b/,
    )?.[1]
    ?.toUpperCase();
  const pointer = /\b(?:ess[ae]|est[ae]|daquel[ae]|dess[ea]|dest[ae]|dele|dela|mesmo)\b/.test(s);
  const byArea = /\bpor area\b|\bem m(?:2|²)|metros quadrados/.test(s);
  const follow = old && (/^(e |mas |agora |por |em |qual (?:a|o) |mostra )/.test(s) || byArea || pointer);
  if (
    !/\b(?:lotes?|quadra|pavilhao|modulos?|estandes?|stands?|vend[ai]|vendas|vendemos|vendid[oa]s?|comercializad[oa]s?|vendeu|comercial|mapa|dashboard|precos?|metragem|disponiveis|disponivel|espacos?|ponto sanduiche|p\d{1,2})\b/.test(
      s,
    ) &&
    !direct &&
    !(
      follow &&
      (byArea || /\b(quantidade|percentual|confirmad|todos|fra[cç]ao|porcentagem|setor|hoje|ontem)\b/.test(s))
    )
  )
    return;
  if (
    /\b(soja store|logistica|bebidas|energia|consumo|fornecedores|custos|gastos|deslocamentos|transportes|equipe)\b/.test(
      s,
    ) &&
    !/\b(mapa|lote|dashboard comercial)\b/.test(s)
  )
    return;
  const q: Commercial = { metric: 'count' };
  const hall = hallMatch ? +hallMatch[1] : undefined;
  const requestedSingle = !!number || pointer || /\b(metragem|localiza|localizacao|onde fica)\b/.test(s);
  const bulk =
    /\b(?:soma[r]?|some|total|todos?|lista[r]?|liste|exporta[r]?|compare|comparar|ranking|media|relatorio|arrecadado|faturamento|receita|agrega|somando|adiciona|vendas|montante|quanto|quantos|quantas|vendid[oa]s)\b/.test(
      s,
    );
  const prices =
    /\b(precos?|valor(?:es)?|reais|financeiro|dinheiro|monetari[oa]s?|faturamento|receita|arrecadado|soma|somar|some|monetario)\b|r\$/.test(
      s,
    );
  const available = /\b(disponiveis|livres|disponivel|livre|a venda|pra vender|para vender)\b/.test(s);
  const countAvailable =
    available && /\b(quantos|quantas|quanto|quantidade|total|numero de|restam|sobraram|saldo)\b/.test(s);
  const soldList =
    /\b(comercializad[oa]s|vendid[oa]s|vendemos)\b/.test(s) &&
    /\b(quais|que (?:lotes|modulos|espacos)|lista|listar|liste|mostra|mostrar|mostre|relacao|identifica|numeros dos)\b/.test(
      s,
    ) &&
    !/\b(percentual|porcentagem|quantos|quantas|pedidos|vendas|area)\b/.test(s);

  q.segment = direct ?? (!hall && !block && follow ? old?.segment : undefined);
  q.hall = hall ?? (!direct && !block && follow ? old?.hall : undefined);
  q.block = block ?? (!direct && !hall && follow ? old?.block : undefined);
  q.dashboard = /\b(dashboard|painel)\b/.test(s);
  q.second =
    /segunda etapa|2ª etapa|segunda tabela/.test(s) || (!s.includes('renovacao') && !!follow && old?.second);
  q.president =
    /visao (?:da )?presidencia|como presidente|meu setor|setorial/.test(s) ||
    (!direct && !hall && !!follow && old?.president);
  if (pointer && !direct && !hall && !number && !block) q.lot = old?.lot ?? rt.input.screen?.lot;
  if (
    (/\b(?:vendas?|pedidos?)\b/.test(s) &&
      /\b(?:hoje|ontem|assinad[oa]s?|realizad[ao]s?|cadastrad[ao]s?)\b/.test(s) &&
      !prices) ||
    (old?.metric === 'orders' && follow && resolveDay(s, rt.today))
  ) {
    q.metric = 'orders';
    q.day = resolveDay(s, rt.today) ?? rt.today;
  } else if (countAvailable && !prices && !byArea) q.metric = 'availableCount';
  else if (soldList && !prices && !byArea) q.metric = 'soldList';
  else if (available && !bulk && !prices) {
    q.metric = 'available';
    q.number = number;
  } else if (
    (requestedSingle && !bulk) ||
    (number && s.includes('quanto custa')) ||
    (pointer && s.includes('quanto custa')) ||
    (/\bponto sanduiche\b/.test(s) && !bulk)
  ) {
    q.metric = prices || /quanto custa|quanto vale/.test(s) ? 'price' : 'lot';
    q.number = number;
    if (s.includes('ponto sanduiche')) q.name = 'sanduíche';
    else if (s.includes('onde fica o ponto '))
      q.name = s.split('onde fica o ponto ')[1].replace(/[?!.]/g, '').slice(0, 90);
  } else if (prices || /valor comercial|ja confirmado|todos os espacos|total confirmado/.test(s)) {
    q.metric = /potencial|todos os espacos|tabela|comercializaveis/.test(s)
      ? 'potential'
      : /total comercial|comercial das vendas|total das vendas/.test(s) && !s.includes('confirmad')
        ? 'ambiguous'
        : 'confirmed';
  } else if ((open && !q.dashboard) || (s.includes('mapa') && !bulk && !q.dashboard)) q.metric = 'map';
  else if (byArea) q.metric = 'area';
  else if (/quanto (?:ja )?vendemos|quanto (?:ja )?vendeu/.test(s)) q.metric = 'overview';
  else if (
    !/quantidade|quantos|quantas|percentual|por cento|porcentagem/.test(s) &&
    follow &&
    old &&
    ['count', 'area', 'confirmed', 'potential', 'overview', 'availableCount', 'soldList'].includes(old.metric)
  )
    q.metric = old.metric;
  return q;
}
