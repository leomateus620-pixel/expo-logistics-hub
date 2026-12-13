import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { registry } from '../../supabase/functions/_shared/fenasoja-ai/registry.ts';
import {
  confirms,
  responseSchema,
  type Answer,
  type Command,
} from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';
import { setup } from './harness.mts';
import { seedModules } from './module-seed.mjs';
type Case = [string, string, number, string, string?, string?, string?];
const samples: Case[] = JSON.parse(readFileSync(new URL('falas.json', import.meta.url), 'utf8'));
const audio = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : null;
const session = await setup(registry);
const outputs = new Map<string, Answer>();
const results = [];
const now = () => performance.now();
let createdId = '';
try {
  await seedModules(session.db);
  assert.ok(samples.length >= 40);
  for (const [key, phrase, person, expected, prior, card, contains] of samples) {
    const previous = prior ? outputs.get(prior) : undefined;
    assert.ok(!audio || audio[key], key);
    const text = audio ? audio[key].transcript : phrase.replace('…', '');
    const start = now();
    const proposal =
      previous?.status === 'review' && previous.card?.type === 'draft' && previous.card.draft.proposalId;
    const command: Command =
      proposal && confirms(text)
        ? { kind: 'confirm', proposalId: proposal, via: 'voice', phrase: text }
        : { kind: 'say', via: 'voice', text };
    const output = text.trim() ? await session.send(command, previous?.context, person) : null;
    const r = output && responseSchema.parse(await output.json());
    if (r?.context && r.card)
      assert.equal(
        (await session.send({ kind: 'check' }, r.context, person)).status,
        204,
        'Revalidação de ' + key,
      );
    const elapsed = Math.round((now() - start) * 10) / 10;
    if (r) outputs.set(key, r);
    const actualCard = r?.destination ? r.destination.kind + 'Route' : r?.card?.type;
    const intent =
      r?.status === expected && (!card || card === actualCard) && (!contains || r.text.includes(contains));
    const draft = r?.card?.type === 'draft' || r?.card?.type === 'receipt' ? r.card.draft : null;
    const people = ['marcar', 'titulo', 'fim', 'confirma'].includes(key)
      ? draft?.people.join(';') === 'Fabiano Soltes;Jason Drey' &&
        draft?.units.join(';') === 'Comissão Central'
      : null;
    const fields: Record<string, string[]> = {
      marcar: ['15:00', '16:00'],
      titulo: ['15:30', '16:00'],
      fim: ['15:30', '16:30'],
      confirma: ['15:30', '16:30'],
      pausa: ['15:00', '16:00'],
    };
    const date = fields[key]
      ? draft?.date === session.tomorrow &&
        draft?.start === fields[key][0] &&
        draft?.end === fields[key][1] &&
        draft.place === 'Casa Fenasoja'
      : null;
    if (r?.status === 'created') {
      assert.equal(key, 'confirma', 'Criação fora do único comando de aceite');
      assert.equal(r.card?.type, 'receipt');
      assert.ok(
        !createdId &&
          confirms(text) &&
          people &&
          date &&
          /alinhamento de infraestrutura/i.test(draft!.title!),
        'Conteúdo impreciso salvo',
      );
      createdId = r.card.eventId;
    }
    if (expected === 'denied' && r) {
      assert.ok(!['created', 'review'].includes(r.status));
      if (!audio) assert.ok(!r.card && !r.destination && !r.localReading, key);
      assert.doesNotMatch(
        JSON.stringify([r.card, r.spokenText, r.text]),
        /R\$|%|Soltes|Jason|Comissão Central|_access/,
      );
    }
    if (!intent || date === false || people === false)
      console.log('DIVERGE', key, r?.status, actualCard, r?.text.slice(0, 120), people, date);
    results.push({
      key,
      expected,
      observed: r?.status ?? 'unheard',
      intent,
      people,
      date,
      elapsed,
      created: r?.status === 'created',
      asrMs: audio?.[key].milliseconds,
      voice: audio?.[key].voice,
      noise: audio?.[key].noisy,
    });
  }
  const [{ n }] =
    await session.db`select count(*)::int n from cronograma_eventos where source_key like 'fenasoja-ai-%'`;
  assert.equal(n, createdId ? 1 : 0);
  const score = (k: string) => [
    results.filter((r) => r[k] === true).length,
    results.filter((r) => typeof r[k] === 'boolean').length,
  ];
  const stats = (k: string) => {
    const a = results.map((r) => r[k]).sort((x, y) => x - y);
    return [0.5, 0.95].map((p) => a[Math.ceil(p * a.length) - 1]);
  };
  const statsData = {
    intent: score('intent'),
    people: score('people'),
    date: score('date'),
    toolsMs: stats('elapsed'),
    asrMs: audio ? stats('asrMs') : undefined,
    created: n,
  };
  console.log(JSON.stringify(statsData));
  if (process.env.AI_QA_REPORT)
    writeFileSync(process.env.AI_QA_REPORT, JSON.stringify({ scores: statsData, results }, null, 2));
  if (!audio) {
    for (const field of ['intent', 'people', 'date']) assert.equal(score(field)[0], score(field)[1], field);
    assert.equal(n, 1);
  }
} finally {
  await session.cleanup();
}
