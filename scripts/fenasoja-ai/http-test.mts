import { setup } from './harness.mts';
import { id, org, other } from './seed.mjs';
import assert from 'node:assert/strict';
import { responseSchema, type Command } from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';
const qa = await setup({
  match: async () => undefined,
  read: async () => {
    throw Error('unexpected');
  },
  menu: async () => [],
});
const { db, send } = qa;
const say = (text: string): Command => ({ kind: 'say', via: 'voice', text });
async function ask(
  c: Command | string,
  context?: string,
  actor = 1,
  organization: string | null = org,
  sid = 900,
) {
  const r = await send(typeof c === 'string' ? say(c) : c, context, actor, organization, undefined, sid);
  const data = await r.json();
  assert.equal(r.status, 200, JSON.stringify(data).slice(0, 130));
  assert.match(r.headers.get('cache-control')!, /no-store/);
  const item = responseSchema.parse(data);
  console.log(item.status, item.text.slice(0, 240));
  return item;
}
try {
  const hello = await ask({ kind: 'hello' });
  const today = await ask('O que eu tenho hoje?', hello.context);
  const tomorrow = await ask('E amanhã?', today.context);
  const draft = await ask(
    'Então marca uma amanhã, das três às quatro da tarde, ali mesmo, com o Fabiano Soltes e o Jason Drey como responsáveis. Vincula a Comissão Central.',
    tomorrow.context,
  );
  const title = await ask('Alinhamento de infraestrutura. Ah, começa às três e meia.', draft.context);
  const review = await ask('Até quatro e meia.', title.context);
  const kb = await ask('Quando foi a primeira Fenasoja?', undefined, 7);
  const president = await ask('Quem presidiu aquela edição?', kb.context, 7);
  assert.match(hello.text, /Leonardo!/);
  assert.equal(today.card?.type === 'agenda' && today.card.total, 2);
  assert.equal(tomorrow.card?.type === 'agenda' && tomorrow.card.total, 1);
  assert.match(draft.text, /título/);
  assert.match(title.text, /Mantém o fim/);
  assert.equal(review.status, 'review');
  assert.match(kb.text, /1966/);
  assert.match(president.text, /Willy Klaus/);

  assert.equal((await send({ kind: 'check' }, today.context)).status, 204);
  assert.equal((await send({ kind: 'check' }, tomorrow.context)).status, 204);
  assert.equal((await send({ kind: 'check' }, review.context)).status, 204);
  assert.equal((await send({ kind: 'check' }, today.context, 7)).status, 409);
  const view = review.card;
  assert.ok(view?.type === 'draft' && view.draft.proposalId);
  assert.equal(view.draft.start, '15:30');
  assert.equal(view.draft.end, '16:30');
  assert.equal(view.draft.date, qa.tomorrow);
  assert.deepEqual(view.draft.people, ['Fabiano Soltes', 'Jason Drey']);
  assert.deepEqual(view.draft.units, ['Comissão Central']);
  const confirm: Command = {
    kind: 'confirm',
    proposalId: view.draft.proposalId,
    via: 'voice',
    phrase: 'Pode criar.',
  };
  assert.equal((await ask(confirm, review.context, 1, other)).status, 'expired');
  assert.equal((await ask(confirm, review.context, 1, org, 901)).status, 'expired');
  assert.equal((await ask(confirm, review.context, 7)).status, 'expired');
  assert.equal((await ask('Pode criar.', review.context)).status, 'review');
  assert.equal(
    (await ask({ ...confirm, phrase: 'Sim, mas troca pra sexta' }, review.context)).status,
    'denied',
  );
  for (const invalid of [
    { kind: 'confirm', via: 'partial', phrase: 'Sim', proposalId: confirm.proposalId },
    { kind: 'confirm', via: 'voice', phrase: 'Sim', proposalId: confirm.proposalId, sql: 'invalid' },
    { kind: 'action', action: 'change_price' },
    { kind: 'say', text: 'oi', via: 'voice', userId: id(2) },
    { kind: 'run', rpc: 'confirm_sale_order_items' },
  ]) {
    assert.equal((await send(invalid, review.context)).status, 400);
  }
  const count = async () => Number((await db.unsafe('select count(*) n from cronograma_eventos'))[0].n);
  assert.equal(await count(), 3);
  const [a, b] = await Promise.all([
    ask(confirm, review.context),
    ask({ ...confirm, via: 'tap' }, review.context),
  ]);
  assert.ok(a.card?.type === 'receipt' && b.card?.type === 'receipt');
  assert.equal(a.card.eventId, b.card.eventId);
  const verified = await ask({ kind: 'verify', proposalId: confirm.proposalId }, review.context);
  assert.ok(verified.card?.type === 'receipt');
  assert.equal(verified.card.eventId, a.card.eventId);
  assert.equal(await count(), 4);
  const opened = await ask({ kind: 'action', action: 'open' }, a.context);
  assert.deepEqual(opened.destination, { kind: 'agenda', event: a.card.eventId });
  const editor = await ask('Marca uma reunião amanhã às 18h na Casa Fenasoja');
  const reviewed = await ask(
    { kind: 'edit', fields: { title: 'Teste de alteração', end: '18:45' } },
    editor.context,
  );
  assert.ok(reviewed.card?.type === 'draft' && reviewed.card.draft.proposalId);
  const correction = await ask('Sim, mas troca pra sexta.', reviewed.context);
  assert.ok(correction.card?.type === 'draft' && correction.card.draft.proposalId);
  assert.notEqual(correction.card.draft.proposalId, reviewed.card.draft.proposalId);
  assert.equal(
    (await ask({ ...confirm, proposalId: reviewed.card.draft.proposalId }, reviewed.context)).status,
    'expired',
  );
  assert.equal((await ask('Deixa pra lá.', correction.context)).status, 'cancelled');
  assert.equal(
    (await ask({ ...confirm, proposalId: correction.card.draft.proposalId }, correction.context)).status,
    'expired',
  );
  assert.equal(await count(), 4);
  const disallowed = await ask('Cria uma reunião amanhã', undefined, 7);
  assert.equal(disallowed.status, 'denied');
  assert.equal((await ask('Como tá meu dia?', undefined, 7)).status, 'empty');
  const unit = await ask('Qual é a próxima reunião da minha comissão?', undefined, 8);
  assert.equal(unit.card?.type, 'agenda');
  assert.match(unit.source, /Logística/);
  assert.equal((await ask('Quero criar uma reunião', undefined, 8)).status, 'clarify');
  const pending = await ask('Marca uma reunião amanhã às 20h', undefined, 1);
  const homonym = await ask(
    {
      kind: 'edit',
      fields: { title: 'Alinhamento', end: '21:00', place: 'Casa Fenasoja', people: ['Fabiano Soltez'] },
    },
    pending.context,
  );
  assert.ok(
    homonym.card?.type === 'draft' && homonym.card.choices.length === 1 && !homonym.card.draft.proposalId,
  );
  const resolved = await ask({ kind: 'choose', index: 0 }, homonym.context);
  assert.ok(resolved.card?.type === 'draft' && resolved.card.draft.proposalId);
  await db.unsafe(
    "delete from public.user_capabilities where user_id=$1 and capability='cronograma_eventos_write'",
    [id(1)],
  );
  assert.equal(
    (await ask({ ...confirm, proposalId: resolved.card.draft.proposalId }, resolved.context)).status,
    'expired',
  );
  assert.equal((await send({ kind: 'check' }, resolved.context)).status, 409);
  assert.equal(await count(), 4);
  console.log(
    'HTTP • referências, escopos, data, revisão, concorrência, confirmação e reconciliação conferidos.',
  );
} finally {
  await qa.cleanup();
}
