// Pre-render only synthetic lines spoken by the real handler on disposable fixtures.
import { setup } from './harness.mts';
import { seedModules } from './module-seed.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registry } from '../../supabase/functions/_shared/fenasoja-ai/registry.ts';
import {
  responseSchema,
  type Answer,
  type Command,
} from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';
import assert from 'node:assert/strict';
const qa = await setup(registry);
const voices: Record<string, string> = {};
const samples = JSON.parse(readFileSync('scripts/fenasoja-ai/falas.json', 'utf8'));
try {
  await seedModules(qa.db);
  for (const actor of [1, 4, 9, 7]) {
    let prior: Answer | undefined;
    for (const line of actor === 1
      ? ['hello', 'dia', 'amanha', 'marcar', 'titulo', 'fim', 'confirma', 'abrir']
      : ['hello', 'vendas']) {
      const key = actor + '-' + line;
      const text = line === 'hello' ? '' : samples.find((r: string[]) => r[0] === line)[1];
      const command: Command =
        line === 'hello'
          ? { kind: 'hello' }
          : line === 'confirma' && prior?.card?.type === 'draft' && prior.card.draft.proposalId
            ? { kind: 'confirm', proposalId: prior.card.draft.proposalId, phrase: text, via: 'voice' }
            : { kind: 'say', text, via: 'voice' };
      const reply = await qa.send(command, prior?.context, actor);
      prior = responseSchema.parse(await reply.json());
      assert.ok(!['expired', 'error', 'unavailable'].includes(prior.status));
      if (line === 'confirma') assert.equal(prior.status, 'created');
      if (text) voices['you-' + key] = text;
      if (!prior.destination) voices['ai-' + key] = prior.spokenText;
      console.log(key, prior.spokenText);
    }
  }
  writeFileSync(join(process.argv[2], 'dialogue.json'), JSON.stringify(voices, null, 2));
} finally {
  await qa.cleanup();
}
