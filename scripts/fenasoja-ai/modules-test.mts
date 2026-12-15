import { setup } from './harness.mts';
import { id, org, other } from './seed.mjs';
import { seedModules, seedInventoryVolume, project } from './module-seed.mjs';
import assert from 'node:assert/strict';
import { responseSchema, type Command } from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';
import { registry } from '../../supabase/functions/_shared/fenasoja-ai/registry.ts';
const qa = await setup(registry);
const { db, send, calls } = qa;
async function ask(actor: number, c: Command | string, context?: string) {
  const r = await send(typeof c === 'string' ? { kind: 'say', via: 'keyboard', text: c } : c, context, actor);
  const raw = await r.text();
  assert.doesNotMatch(raw, /DADO-PROIBIDO/);
  const item = responseSchema.parse(JSON.parse(raw));
  if (process.env.AI_QA_DEBUG)
    console.log(
      actor,
      typeof c === 'string' ? c : c.kind,
      item.status,
      item.text,
      JSON.stringify(item.card)?.slice(0, 350),
    );
  return item;
}
try {
  await seedModules(db);
  const check = (context: string | undefined, actor: number) =>
    send({ kind: 'check' }, context, actor).then((r) => r.status);
  const sales = 'Quanto já vendemos?';
  const internal = await ask(4, sales),
    president = await ask(9, sales);
  assert.match(internal.text, /interna.*4 de 15/);
  assert.match(president.text, /presidência.*Expo Rural.*4 de 10/);
  assert.equal(internal.card?.type, 'progress');
  assert.equal(president.card?.type, 'progress');
  assert.deepEqual(
    president.card.fields.map((x) => x.value),
    ['1', '1', '1'],
  );
  assert.equal(await check(president.context, 9), 204);
  assert.doesNotMatch(JSON.stringify(president), /R\$|1\.050|real\b|reais/);
  assert.equal((await ask(9, 'Qual o total em reais das vendas?', president.context)).status, 'denied');
  const soldQuestion = 'Quais os lotes que estão comercializados?';
  const availableQuestion = 'Quantos lotes estão disponíveis?';
  const fullList = await ask(4, soldQuestion);
  assert.ok(fullList.card?.type === 'inventory' && fullList.card.status === 'SOLD');
  assert.equal(fullList.card.total, 4);
  assert.equal(fullList.card.commercial, 15);
  assert.deepEqual(
    fullList.card.groups.flatMap((g) => g.names),
    ['Lote 72', 'Lote 73', 'Lote 74', 'Lote 75'],
  );
  const sectorList = await ask(9, 'Quais são os lotes vendidos?', president.context);
  assert.ok(sectorList.card?.type === 'inventory');
  assert.match(sectorList.text, /presidência.*Expo Rural.*4 lotes/);
  assert.equal(sectorList.card.commercial, 10);
  assert.doesNotMatch(JSON.stringify(sectorList.card), /R\$|1\.050|Lote 76|Lote 77|Lote 82/);
  const sectorFree = await ask(9, { kind: 'action', action: 'availableCount' }, sectorList.context);
  assert.ok(sectorFree.card?.type === 'inventory' && sectorFree.card.status === 'AVAILABLE');
  assert.equal(sectorFree.card.total, 4);
  assert.equal(sectorFree.card.food, 0);
  assert.equal(await check(sectorFree.context, 9), 204);
  const free = await ask(4, availableQuestion, fullList.context);
  assert.ok(free.card?.type === 'inventory' && free.card.status === 'AVAILABLE');
  assert.equal(free.card.total, 9);
  assert.equal(free.card.food, 1);
  assert.equal(free.card.modules, 4);
  assert.match(free.text, /4 lotes, 4 módulos e 1 ponto de alimentação disponíveis.*9 espaços/);
  const hallFree = await ask(4, 'Quantos módulos estão disponíveis no Pavilhão 8?');
  assert.ok(hallFree.card?.type === 'inventory' && hallFree.card.modules === 4 && hallFree.card.food === 0);
  assert.match(hallFree.text, /4 módulos disponíveis/);
  assert.ok(free.card.groups.every((g) => !g.names));
  assert.deepEqual((await ask(4, { kind: 'action', action: 'soldList' }, free.context)).card, fullList.card);
  const current = calls.length;
  for (const actor of [7, 12, 15]) {
    const denied = await ask(actor, sales);
    assert.equal(denied.status, 'denied');
    assert.equal(denied.card, undefined);
    assert.equal(denied.actions.includes('today'), actor === 7);
    for (const q of [
      soldQuestion,
      availableQuestion,
      'Lista os preços dos lotes',
      'Soma os lotes vendidos',
      'Exporta as vendas',
      'Compara os valores dos lotes',
    ])
      assert.equal((await ask(actor, q)).status, 'denied');
  }
  assert.equal(
    calls.slice(current).some((x) => /ai_map|ai_commercial|inventory/.test(x)),
    false,
  );
  const noPartialLookup = calls.length;
  for (const q of [
    'Lote 70 e 2 da quadra R',
    'Lotes 70 e 72 da quadra R',
    'Lote 70 ou lote 72 da quadra R',
    'Me mostra os pavilhões 1 e 3',
  ]) {
    const unclear = await ask(12, q);
    assert.equal(unclear.status, 'clarify');
    assert.ok(!unclear.card && !unclear.destination);
  }
  assert.equal((await ask(12, 'Quanto custa o lote 72 e o lote 73?')).status, 'denied');
  assert.equal(
    calls.slice(noPartialLookup).some((x) => /ai_map|ai_commercial|inventory/.test(x)),
    false,
  );
  const lot = 'Me mostra o lote 72 da quadra R';
  for (const actor of [4, 12, 15, 9]) {
    const l = await ask(actor, lot);
    assert.equal(l.card?.type, 'lot');
    assert.equal(l.card.id, id(701));
    assert.equal(l.destination, undefined);
    assert.equal((await ask(actor, 'Mostra esse lote', l.context)).destination?.kind, 'map');
    assert.match(JSON.stringify((await ask(actor, 'Qual a metragem desse lote?', l.context)).card), /200 m²/);
    const price = await ask(actor, 'Qual o preço do lote 72 da quadra R?');
    assert.match(JSON.stringify(price.card), /950,00/);
    assert.doesNotMatch(price.text, /950|novecentos/);
  }
  assert.equal((await ask(15, 'Quais espaços estão disponíveis no Pavilhão 8?')).status, 'denied');
  const sold = await ask(4, 'Quantos por cento dos lotes foram vendidos na Expo Rural?');
  assert.match(sold.text, /4 de 10.*40%/);
  for (const [actor, c] of [
    [4, sold.context],
    [9, president.context],
  ] as const) {
    const area = await ask(actor, 'E por área?', c);
    assert.equal(area.card?.type, 'progress');
    assert.equal(area.card.numerator, 500);
    assert.equal(area.card.denominator, 1100);
    assert.match(area.text, /45,5%/);
  }
  assert.equal((await ask(9, 'E no Pavilhão 3?', president.context)).status, 'denied');
  assert.equal((await ask(4, 'Abre o mapa da Expo Rural')).destination?.kind, 'map');
  assert.match((await ask(4, 'Como anda a Expo Rural?')).text, /4 de 10/);
  const available = await ask(4, 'Quais espaços estão disponíveis no Pavilhão 8?');
  assert.equal(available.card?.type, 'choice');
  assert.equal(available.card.options.length, 4);
  assert.match((await ask(4, 'Onde fica o Ponto Sanduíche?')).text, /Praça de Alimentação/);
  const cession = await ask(4, 'Preço do lote 82 da quadra R');
  assert.match(cession.text, /Espaço cedido/);
  assert.match(JSON.stringify(cession.card), /0,00.*950,00/);
  assert.doesNotMatch(JSON.stringify((await ask(12, 'Preço do lote 82 da quadra R')).card), /950,00/);
  const orders = await ask(4, 'Quantas vendas foram realizadas hoje?');
  assert.equal(orders.card?.type, 'summary');
  assert.deepEqual(
    orders.card.fields.map((x) => x.value),
    ['3', '1', '1'],
  );
  const commercial = await ask(4, 'Qual o valor total comercial das vendas?');
  assert.equal(commercial.card?.type, 'choice');
  const confirmed = await ask(4, { kind: 'choose', index: 0 }, commercial.context);
  assert.match(JSON.stringify(confirmed.card), /3\.800,00/);
  assert.equal((await ask(16, 'Qual o valor total das vendas?')).status, 'denied');
  assert.equal((await ask(4, 'Quanto entrou hoje?')).status, 'clarify');
  assert.match(JSON.stringify((await ask(4, 'Parcelas baixadas hoje')).card), /1\.900,00/);
  const money = 'Qual o saldo do Financeiro de 2028?';
  const bank = await ask(11, money);
  assert.match(JSON.stringify(bank.card), /395,25/);
  assert.ok(bank.card?.type === 'summary' && bank.card.private);
  assert.match(JSON.stringify(bank.card.fields), /R\$/);
  assert.ok(!('localReading' in bank));
  assert.doesNotMatch(bank.text, /[0-9]|reais/);
  assert.equal((await ask(4, money)).status, 'denied');
  assert.equal((await ask(11, 'E em 2026?', bank.context)).status, 'answered');
  assert.equal((await ask(11, 'E o Financeiro?')).status, 'clarify');
  const stock = 'Como tá o estoque da Soja Store?',
    travel = 'Próximos deslocamentos da logística';
  const product = await ask(10, stock);
  assert.match(JSON.stringify(product.card), /Camiseta.*17 un/);
  assert.equal((await ask(8, stock)).status, 'denied');
  assert.match(JSON.stringify((await ask(8, travel)).card), /pendente/);
  assert.equal((await ask(10, travel)).status, 'denied');
  for (const [q, menu] of [
    ['Veículos disponíveis na Logística', 'veiculos'],
    ['Quantos carrinhos elétricos estão disponíveis?', 'carrinhos-eletricos'],
    ['Tarefas pendentes do checklist', 'checklist'],
    ['Agenda operacional da Logística', 'agenda-operacional'],
  ]) {
    assert.equal((await ask(10, q)).status, 'denied');
    const ops = await ask(8, q);
    assert.equal(ops.card?.type, 'summary');
    assert.equal(ops.card.fields[0].value, '1');
    const nav = await ask(8, { kind: 'action', action: 'open' }, ops.context);
    assert.deepEqual(nav.destination, { kind: 'module', slug: 'logistica', menu, year: 2028 });
    if (menu === 'veiculos' || menu === 'carrinhos-eletricos') {
      assert.equal(ops.card.fields[1].value, '1');
      const past = await ask(8, 'E em 2026?', ops.context);
      assert.equal(past.card?.type, 'summary');
      assert.equal(past.card.fields[1].value, '0');
      assert.equal(past.card.fields[2].value, '1');
      assert.equal((await ask(8, q + ' amanhã')).status, 'unavailable');
    }
  }
  assert.equal((await ask(12, 'Indicadores de vendas da Expo Rural')).status, 'denied');
  assert.equal((await ask(8, { kind: 'action', action: 'open' }, product.context)).status, 'expired');
  assert.equal((await ask(10, 'Produtos abaixo do mínimo da Soja Store')).status, 'unavailable');
  const meeting = await ask(14, 'Próxima reunião da minha comissão');
  assert.equal(meeting.card?.type, 'choice');
  assert.equal(meeting.card.options.length, 2);
  assert.match((await ask(14, 'Soja Store', meeting.context)).text, /Soja Store/);
  for (const topic of ['Gastos por ponto', 'Consumo', 'Energia', 'Bebidas', 'Fornecedores']) {
    assert.equal((await ask(13, topic + ' da gastronomia')).status, 'answered');
    assert.equal((await ask(12, topic + ' da gastronomia')).status, 'denied');
  }
  const v = 'O Restaurante tá livre quinta das sete às nove da noite?';
  assert.equal((await ask(3, v)).card?.type, 'venue');
  assert.equal((await ask(7, v)).status, 'denied');
  assert.equal((await ask(3, 'Tem montagem na Arena antes do almoço?')).status, 'empty');
  assert.equal((await ask(3, 'Qual é a próxima reserva confirmada?')).status, 'clarify');
  await db`update commercial_lots set official_area_sqm=568.78 where id=${id(709)}`;
  const fractional = await ask(4, { kind: 'action', action: 'area' }, sold.context);
  assert.equal(fractional.card?.type, 'progress');
  assert.equal(fractional.card.denominator, 1568.78);
  assert.match(fractional.text, /1\.568,78 m²/);
  await db`update commercial_lots set official_area_sqm=null where id=${id(709)}`;
  const gap = await ask(4, { kind: 'action', action: 'area' }, sold.context);
  assert.equal(gap.status, 'unavailable');
  assert.match(gap.text, /9 de 10/);
  await seedInventoryVolume(db);
  const large = await ask(4, soldQuestion);
  assert.ok(large.card?.type === 'inventory');
  assert.equal(large.card.total, 84);
  assert.equal(large.card.commercial, 95);
  assert.equal(large.card.modules, 80);
  assert.equal(large.card.groups[0].names?.at(-1), 'Módulo 179');
  const stillScoped = await ask(9, soldQuestion);
  assert.deepEqual(stillScoped.card, sectorList.card);
  await db`update financial_access_roster set active=false`;
  await db`update commission_responsibles set active=false where user_id=${id(10)}`;
  await db`select app_private.president_map_revoke(${project},'exporural','Teste')`;
  for (const [actor, item] of [
    [9, president],
    [9, sectorList],
    [9, sectorFree],
    [11, bank],
    [10, product],
  ] as const) {
    assert.notEqual(await check(item.context, actor), 204);
    assert.equal((await ask(actor, { kind: 'action', action: 'open' }, item.context)).status, 'expired');
  }
  assert.equal((await ask(9, sales)).status, 'denied');
  console.log('OK • perfis do mapa, cessões, vendas, financeiro, unidades, disponibilidade e revogação.');
} finally {
  await qa.cleanup();
}
