// Run against the disposable, local-only Postgres harness. Every unit gets a different principal.
import assert from 'node:assert/strict';
import { setup } from './harness.mts';
import { id, org } from './seed.mjs';
import { registry } from '../../supabase/functions/_shared/fenasoja-ai/registry.ts';
import { catalog } from '../../supabase/functions/_shared/fenasoja-ai/domain.ts';
import { responseSchema, type Command } from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';
import { destinationPath } from '../../src/features/fenasoja-ai/routes.ts';

const { db, send, cleanup, today, event } = await setup(registry, false);
const { units } = catalog;
const pathFor = (reply: ReturnType<typeof responseSchema.parse>) =>
  reply.destination && destinationPath(reply.destination);
try {
  const memberships = [];
  for (const [i, u] of units.entries()) {
    const actor = 1000 + i,
      person = id(2000 + i);
    const [unit] = await db`select id from commissions where org_id=${org} and slug=${u.id}`;
    const uid = unit?.id ?? id(3000 + i);
    if (!unit)
      await db`insert into commissions(id,org_id,slug,nome,unit_type) values(${uid},${org},${u.id},${u.name},${u.kind})`;
    await db`insert into org_members(org_id,user_id,role,nome_exibicao) values(${org},${id(actor)},'leitura','Integrante')`;
    await db`insert into commission_people values(${person},${org},${'Pessoa QA ' + i},${id(actor)})`;
    await db`insert into commission_responsibles(org_id,commission_id,person_id,user_id) values(${org},${uid},${person},${id(actor)})`;
    if (u.slug === 'gastronomia') await db`insert into qa_gastro values(${org},${id(actor)},${id(401)})`;
    const title = 'Encontro QA ' + i;
    await event(title, today, '15:00', '16:00');
    const [{ id: eid }] = await db`select id from cronograma_eventos where title=${title} and org_id=${org}`;
    await db`insert into cronograma_evento_comissoes(event_id,commission_id,commission_name_snapshot,commission_slug,relation_role) values(${eid},${uid},${u.name},${u.id},'participante')`;
    memberships.push({ actor, person, uid, u, eid, title });
  }
  for (const [i, { actor, u, eid, title, person }] of memberships.entries()) {
    const other = memberships[(i + 1) % memberships.length];
    async function ask(command: string | Command, context?: string, user = actor) {
      const r = await send(
        typeof command === 'string' ? { kind: 'say', text: command, via: 'keyboard' } : command,
        context,
        user,
      );
      const body = await r.json();
      if (process.env.AI_QA_DEBUG)
        console.log(
          u.id,
          typeof command === 'string' ? command : command.kind,
          r.status,
          body.status,
          body.text,
        );
      return responseSchema.parse(body);
    }
    const day = await ask('Agenda de ' + u.name + ' hoje');
    assert.equal(day.card?.type, 'agenda', u.id);
    assert.equal(day.card.total, 1);
    assert.equal(day.card.events[0].title, title);
    assert.equal(
      pathFor(await ask({ kind: 'action', action: 'open', id: eid }, day.context)),
      u.agenda + '?event=' + eid,
    );
    const metrics = await ask('Indicadores de ' + u.name);
    assert.equal(metrics.card?.type, 'summary');
    assert.equal(metrics.card.fields[0].value, '1');
    const team = await ask('Equipe de ' + u.name);
    assert.equal(team.card?.type, 'summary');
    assert.ok(team.card.fields.some((f) => f.value === 'Pessoa QA ' + i));
    assert.doesNotMatch(team.spokenText, /Pessoa QA/);
    const teamRoute = pathFor(await ask({ kind: 'action', action: 'open' }, team.context));
    assert.ok(
      u.workspace || u.slug === 'logistica'
        ? teamRoute?.endsWith('/equipe')
        : teamRoute === u.agenda || teamRoute === u.home,
    );
    const docs = await ask('Documentos de ' + u.name);
    assert.equal(docs.card?.type, 'summary');
    assert.equal(docs.card.fields[0].label, 'Documentos');
    if (u.workspace) {
      const link = pathFor(await ask({ kind: 'action', action: 'open' }, docs.context));
      assert.equal(link, '/comissoes/' + u.slug + '/documentos');
      assert.equal((await ask('Tarefas de ' + u.name)).status, 'unavailable');
    }
    if (u.slug === 'soy-summit')
      assert.equal(
        pathFor(await ask('Abre a visita do Soy Summit')),
        '/comissoes/soy-summit/centro-civico-3d',
      );
    if (u.slug === 'infraestrutura')
      assert.equal((await ask('Como estão as obras de infraestrutura?')).status, 'unavailable');
    const menus = await ask({ kind: 'action', action: 'menu' });
    assert.equal(menus.card?.type, 'choice');
    const index = menus.card.options.indexOf(u.name);
    assert.ok(index >= 0);
    assert.ok(!menus.card.options.includes(other.u.name));
    const route = pathFor(await ask({ kind: 'choose', index }, menus.context));
    assert.ok(route === u.home || route === u.agenda, String(route));
    assert.equal((await ask('Agenda de ' + other.u.name + ' hoje')).status, 'denied');
    assert.equal((await ask('Equipe de ' + other.u.name)).status, 'denied');
    assert.equal((await send({ kind: 'check' }, day.context, other.actor)).status, 409);
    await db`update commission_responsibles set active=false where person_id=${person}`;
    await db`delete from qa_gastro where user_id=${id(actor)}`;
    assert.equal((await send({ kind: 'check' }, day.context, actor)).status, 409);
  }
  console.log(
    'OK • ' +
      units.length +
      ' comissões e assessorias • vínculos, indicadores, equipe, menus, rota direta, isolamento e revogação',
  );
} finally {
  await cleanup();
}
