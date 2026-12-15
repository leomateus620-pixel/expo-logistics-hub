import { setup } from './harness.mts';
import { id, org, other } from './seed.mjs';
import assert from 'node:assert/strict';
import { responseSchema, type Command } from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';
import { registry } from '../../supabase/functions/_shared/fenasoja-ai/registry.ts';
const qa = await setup(registry);
const { db, send } = qa;
const say = (text: string): Command => ({ kind: 'say', via: 'keyboard', text });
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
  const weekText = 'Quais são os eventos na próxima semana?';
  const week = await ask(weekText, hello.context);
  assert.ok(week.card?.type === 'agenda' && week.card.weekStart);
  assert.equal(new Date(week.card.weekStart + 'T12:00Z').getUTCDay(), 1);
  assert.ok(!('ticket' in week));
  assert.equal((await send({ kind: 'check' }, week.context)).status, 204);
  assert.equal((await send({ kind: 'check' }, week.context, 2, other)).status, 409);
  const weekAgain = await ask('E na semana que vem?', week.context);
  assert.deepEqual(weekAgain.card, week.card);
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
  assert.ok(!('voice' in hello));
  assert.equal(hello.text, 'Como posso ajudar?');
  assert.ok(!hello.card);
  assert.equal(today.card?.type === 'agenda' && today.card.total, 2);
  assert.equal(tomorrow.card?.type === 'agenda' && tomorrow.card.total, 1);
  assert.equal((await ask('Diz amanhãs.', today.context)).text, tomorrow.text);
  assert.match(draft.text, /título/);
  assert.match(title.text, /Mantém o fim/);
  assert.equal(review.status, 'review');
  assert.match(review.text, /sem aviso geral.*acompanhantes do local.*Google Agenda/);
  assert.ok(review.card?.type === 'draft');
  for (const effect of ['acompanhantes do local', 'integração ativa'])
    assert.ok(review.card.draft.effects.some((line) => line.includes(effect)));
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
    via: 'keyboard',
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
    { kind: 'confirm', via: 'keyboard', phrase: 'Sim', proposalId: confirm.proposalId, sql: 'invalid' },
    { kind: 'action', action: 'change_price' },
    { kind: 'say', text: 'oi', via: 'keyboard', userId: id(2) },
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
  const ambiguous = await ask(
    'Então marca uma manhã, das 3 às 4 da tarde, ali mesmo, com o Fabiano Soltz e o Jason Andrei como responsáveis. Vincula a Comissão Central.',
    tomorrow.context,
  );
  assert.match(ambiguous.text, /Fabiano Soltes.*grafia/);
  assert.ok(ambiguous.card?.type === 'draft' && !ambiguous.card.draft.proposalId);
  const otherPerson = await ask('Correto.', ambiguous.context);
  assert.match(otherPerson.text, /Jason Drey.*grafia/);
  assert.ok(otherPerson.card?.type === 'draft' && !otherPerson.card.draft.proposalId);
  const datePrompt = await ask('Correto.', otherPerson.context);
  assert.match(datePrompt.text, /qual dia/);
  assert.ok(
    datePrompt.card?.type === 'draft' && !datePrompt.card.draft.proposalId && !datePrompt.card.draft.date,
  );
  const clarified = await ask('Amanhã.', datePrompt.context);
  assert.match(clarified.text, /título/);
  const corrected = await ask('Alinhamento de Infraestrutura, ah, começa às 3h30.', clarified.context);
  assert.match(corrected.text, /uma hora inteira/);
  const fixed = await ask('Até quatro e meia.', corrected.context);
  assert.ok(fixed.card?.type === 'draft' && fixed.status === 'review');
  assert.deepEqual(
    [fixed.card.draft.date, fixed.card.draft.start, fixed.card.draft.end],
    [qa.tomorrow, '15:30', '16:30'],
  );
  assert.deepEqual(fixed.card.draft.people, ['Fabiano Soltes', 'Jason Drey']);
  assert.equal((await ask({ kind: 'cancel' }, fixed.context)).status, 'cancelled');
  assert.equal(await count(), 4);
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
  // Two unresolved questions must not cancel each other. Only the corrected person changes.
  const multi = await ask(
    'Marca uma reunião amanhã das três às quatro na Casa Fenasoja, com o Fabiano Saltis e o Jason Drey como responsáveis.',
  );
  assert.ok(multi.card?.type === 'draft' && multi.card.choices.length === 1 && !multi.card.draft.proposalId);
  const period = await ask('É esse mesmo.', multi.context);
  assert.match(period.text, /de manhã, de tarde ou de noite/);
  const named = await ask('De tarde.', period.context);
  assert.match(named.text, /título/);
  const chosen = await ask('Ensaio de horários', named.context);
  assert.ok(chosen.card?.type === 'draft' && chosen.status === 'review');
  assert.deepEqual(chosen.card.draft.people, ['Fabiano Soltes', 'Jason Drey']);
  assert.deepEqual([chosen.card.draft.start, chosen.card.draft.end], ['15:00', '16:00']);
  const repair = await ask(
    { kind: 'edit', fields: { people: ['Nome Não Localizado', 'Jason Drey'] } },
    chosen.context,
  );
  assert.ok(repair.card?.type === 'draft' && !repair.card.draft.proposalId);
  const repaired = await ask('Fabiano Soltes', repair.context);
  assert.ok(repaired.card?.type === 'draft' && repaired.status === 'review');
  assert.deepEqual(repaired.card.draft.people, ['Fabiano Soltes', 'Jason Drey']);
  assert.equal((await ask('Deixa pra lá.', repaired.context)).status, 'cancelled');
  // Two identical legal names in different units. Picking an ordinal is necessary.
  await db`insert into public.commission_people values (${id(305)},${org},'Fabiano Soltes',${id(7)})`;
  await db`insert into public.commission_responsibles(org_id,commission_id,person_id,user_id)
       values(${org},${id(202)},${id(305)},${id(7)})`;
  const startNew = await ask(
    'Marca uma reunião amanhã das 17h às 18h na Casa Fenasoja, com o Fabiano Soltes e o Jason Drey como responsáveis.',
  );
  assert.ok(
    startNew.card?.type === 'draft' && startNew.card.choices.length === 2 && !startNew.card.draft.proposalId,
  );
  assert.ok(startNew.card.choices.every((s) => s.startsWith('Fabiano Soltes · ')));
  const again = await ask('Fabiano Soltes', startNew.context);
  assert.ok(again.card?.type === 'draft' && again.card.choices.length === 2);
  const first = await ask('O primeiro', again.context);
  const secondReview = await ask('Revisão de nomes', first.context);
  assert.ok(secondReview.card?.type === 'draft' && secondReview.status === 'review');
  assert.deepEqual(secondReview.card.draft.people, ['Fabiano Soltes', 'Jason Drey']);
  assert.equal((await ask('Cancela.', secondReview.context)).status, 'cancelled');
  await db`update public.commission_responsibles set active=false where person_id=${id(305)}`;
  assert.equal(await count(), 4);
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
