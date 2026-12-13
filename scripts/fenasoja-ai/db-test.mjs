import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startDb } from './local-db.mjs';
import { seed, id, who, org, other, central, logistics } from './seed.mjs';
const { db, cleanup } = await startDb();
try {
  await seed(db);
  const [{ date }] = await db`select ((now() at time zone 'America/Sao_Paulo')::date+1)::text as date`;
  const actor = id(1);
  const payload = (request = randomUUID()) => ({
    request_id: request,
    source_key: 'fenasoja-ai-' + request,
    org_id: org,
    title: 'Alinhamento de infraestrutura',
    start_date: date,
    source_year: Number(date.slice(0, 4)),
    start_time: '15:30',
    end_time: '16:30',
    status: 'planejado',
    category: 'Reunião',
    event_type: 'reuniao',
    priority: 'media',
    location: 'CASA FENASOJA',
    location_code: 'casa_fenasoja',
    has_exact_date: true,
    notify_all_commission_members: false,
    commissions: [
      {
        commission_id: central,
        commission_slug: 'central',
        commission_name: 'Comissão Central',
        relation_role: 'principal',
      },
    ],
    responsibles: [
      { person_id: id(301), name: 'Fabiano Soltes', is_primary: true },
      { person_id: id(302), name: 'Jason Drey', is_primary: false, role: 'Corresponsável' },
    ],
  });
  const event = (p, mode, user = actor, sid = id(900)) =>
    who(
      db,
      user,
      async (tx) =>
        (await tx`select public.fenasoja_ai_event(${org},${p.request_id},1,${mode},${tx.json(p)}) result`)[0]
          .result,
      sid,
    );
  const agenda = (user, organization = org, filter = 'mine') =>
    who(
      db,
      user,
      async (tx) =>
        (
          await tx`select public.fenasoja_ai_agenda(${organization},${date},${date}::date+1,${filter}) result`
        )[0].result,
    );
  const p = payload();
  assert.equal((await event(p, 'prepare')).state, 'review');
  await assert.rejects(event({ ...p, title: 'Alterado' }, 'confirm'), /AI_CHANGED/);
  assert.equal((await event(p, 'confirm', id(7))).state, 'expired');
  assert.equal((await event(p, 'confirm', actor, id(901))).state, 'expired');
  const [a, b] = await Promise.all([event(p, 'confirm'), event(p, 'confirm')]);
  assert.deepEqual(a, b);
  assert.equal(a.state, 'created');
  assert.deepEqual(await event(p, 'verify'), a);
  assert.deepEqual(await event(p, 'cancel'), a);
  assert.equal((await agenda(actor)).rows[0].id, a.id);
  assert.equal((await agenda(id(7))).total, 0);
  await assert.rejects(agenda(actor, other), /AI_DENIED/);
  await assert.rejects(event(payload(), 'prepare', id(7)), /AI_DENIED/);
  await assert.rejects(event({ ...payload(), id: a.id }, 'prepare'), /AI_FIELDS/);
  assert.equal((await db`select * from cronograma_eventos`).length, 1);
  assert.equal((await db`select * from cronograma_evento_responsaveis`).length, 2);
  assert.equal((await db`select * from cronograma_evento_comissoes`).length, 1);
  assert.equal((await db`select * from cronograma_evento_logs`).length, 1);
  await db`insert into user_capabilities values (${org},${id(3)},'cronograma_eventos_access'),(${org},${id(3)},'cronograma_scoped_access')`;
  assert.equal((await agenda(id(2), org, 'responsible')).total, 1);
  assert.equal((await agenda(id(3), org, 'responsible')).total, 1);
  assert.equal((await agenda(id(3), org, 'invited')).total, 0);
  assert.deepEqual((await agenda(id(3), org)).rows[0].people, ['Fabiano Soltes', 'Jason Drey']);
  assert.equal((await agenda(id(3), org, 'created')).total, 0);
  assert.equal((await agenda(actor, org, 'created')).total, 1);
  assert.equal((await agenda(actor, org, 'responsible')).total, 0);
  // A non-primary link without the explicit co-responsible role remains an invitation.
  await db`update cronograma_evento_responsaveis set role=null where event_id=${a.id} and not is_primary`;
  assert.equal((await agenda(id(3), org, 'invited')).total, 1);
  assert.equal((await agenda(id(3), org, 'responsible')).total, 0);
  assert.deepEqual((await agenda(id(3), org)).rows[0].people, ['Fabiano Soltes']);
  const malformed = payload();
  malformed.responsibles[1].user_id = id(7);
  await assert.rejects(event(malformed, 'prepare'), /AI_FIELDS/);
  const dayChange = payload();
  await event(dayChange, 'prepare');
  await db`update fenasoja_ai_private.proposals set created_at=created_at-interval '1 day' where request_id=${dayChange.request_id}`;
  assert.equal((await event(dayChange, 'confirm')).state, 'changed');
  const expiring = payload();
  await event(expiring, 'prepare');
  await db`update fenasoja_ai_private.proposals set created_at=created_at-interval '6 minutes',expires_at=clock_timestamp()-interval '1 minute' where request_id=${expiring.request_id}`;
  assert.equal((await event(expiring, 'confirm')).state, 'expired');
  // Hold the normal insert inside the transaction. No late event or related effect may survive.
  await db
    .unsafe(
      `
    create function public.qa_wait() returns trigger language plpgsql as $$
    begin perform pg_advisory_xact_lock(531904);return new;end $$;
    create trigger qa_hold after insert on public.cronograma_eventos for each row execute function public.qa_wait();
  `,
    )
    .simple();
  const withWait = async (expire) => {
    const delayed = payload();
    await event(delayed, 'prepare');
    if (expire)
      await db`update fenasoja_ai_private.proposals set expires_at=clock_timestamp()+interval '550 milliseconds' where request_id=${delayed.request_id}`;
    let done;
    await db.begin(async (hold) => {
      await hold`select pg_advisory_xact_lock(531904)`;
      done = assert.rejects(event(delayed, 'confirm'), expire ? /AI_EXPIRED/ : /AI_DENIED|CRONOGRAMA_PERMISSION_DENIED/);
      const start = Date.now();
      while (
        !(
          await hold`select 1 from pg_locks where locktype='advisory' and not granted and objid=531904
        and database=(select oid from pg_database where datname=current_database())`
        ).length
      ) {
        assert.ok(Date.now() - start < 1900, 'A transação não chegou ao salvamento');
        await new Promise((resolve) => setTimeout(resolve, 12));
      }
      if (expire) await hold`select pg_sleep(0.65)`;
      else
        await hold`delete from user_capabilities where user_id=${actor} and capability='cronograma_eventos_write'`;
    });
    await done;
    if (!expire)
      await db`insert into public.user_capabilities values (${org},${actor},'cronograma_eventos_write')`;
    assert.equal(
      (await db`select * from cronograma_eventos where source_key=${delayed.source_key}`).length,
      0,
    );
    assert.equal((await db`select * from cronograma_evento_logs`).length, 1);
    assert.equal((await db`select * from cronograma_evento_responsaveis`).length, 2);
    assert.equal((await db`select * from cronograma_evento_comissoes`).length, 1);
  };
  await withWait(true);
  await withWait(false);
  await db
    .unsafe('drop trigger qa_hold on public.cronograma_eventos;drop function public.qa_wait()')
    .simple();
  const cancel = payload();
  assert.equal((await event(cancel, 'prepare')).conflict, true);
  await event(cancel, 'cancel');
  assert.equal((await event(cancel, 'confirm')).state, 'expired');
  const unit = {
    ...payload(),
    origin_commission_id: logistics,
    commission_slug: 'logistica-hotelaria-e-turismo',
    commissions: [
      {
        commission_id: logistics,
        commission_name: 'Logística, Hotelaria e Turismo',
        commission_slug: 'logistica-hotelaria-e-turismo',
        relation_role: 'principal',
      },
    ],
  };
  await assert.rejects(agenda(id(8)), /AI_DENIED/);
  const conflict = payload();
  await event(conflict, 'prepare');
  assert.equal((await event(unit, 'prepare', id(8))).state, 'review');
  assert.equal((await event(unit, 'confirm', id(8))).state, 'created');
  assert.equal((await event(conflict, 'confirm')).state, 'changed');
  assert.equal((await event(conflict, 'confirm')).state, 'expired');
  const restaurant = {
    ...payload(),
    location: 'CENTRO DE EVENTOS FENASOJA',
    location_code: 'centro_eventos_fenasoja',
  };
  const venue = (user) =>
    who(
      db,
      user,
      async (tx) =>
        (
          await tx.unsafe(
            "select public.fenasoja_ai_venue($1,'restaurante',$2,'15:30','16:30','availability') result",
            [org, date],
          )
        )[0].result,
    );
  await assert.rejects(venue(actor), /AI_DENIED/);
  assert.equal((await venue(id(3))).intervals[0].free, true);
  await event(restaurant, 'prepare');
  assert.equal((await event(restaurant, 'confirm')).forwarded, true);
  const occupied = await venue(id(3));
  assert.ok(!JSON.stringify(occupied).includes('Alinhamento'));
  assert.equal(occupied.intervals[0].free, true);
  assert.equal(occupied.intervals[0].pending, true);
  assert.equal((await db`select * from venue_events where approval_status='pendente'`).length, 1);
  const revoked = payload();
  await event(revoked, 'prepare');
  await db`delete from user_capabilities where user_id=${actor} and capability='cronograma_eventos_write'`;
  await assert.rejects(event(revoked, 'confirm'), /AI_DENIED/);
  assert.equal((await db`select * from cronograma_eventos`).length, 3);
  console.log(
    'OK • concorrência, autoria, reconciliação, isolamento, cancelamento, revogação, unidade e encaminhamento.',
  );
} catch (e) {
  console.error(e.message, e.where, e.detail, e.stack?.split('\n').slice(-4));
  process.exitCode = 1;
} finally {
  await cleanup();
}
