// Local PostgreSQL adapter. Never imported by the client or any Edge Function.
import { randomUUID } from 'node:crypto';
import { startDb } from './local-db.mjs';
import { seed, id, who, org } from './seed.mjs';
import { createHandler, databaseFailure } from '../../supabase/functions/_shared/fenasoja-ai/handler.ts';
import {
  Failure,
  type Session,
  type Parameters,
} from '../../supabase/functions/_shared/fenasoja-ai/domain.ts';
import type { Modules } from '../../supabase/functions/_shared/fenasoja-ai/router.ts';
import { add } from '../../supabase/functions/_shared/fenasoja-ai/language.ts';

export const bearer = (actor: number, session = 900) => 'Bearer synthetic-only-user-' + actor + '-' + session;
export async function setup(modules: Modules, withEvents = true, installDaily = false) {
  const { db, cleanup } = await startDb({installDaily});
  try {
    await seed(db);
    const [{ today }] = await db.unsafe("select (now() at time zone 'America/Sao_Paulo')::date::text today");
    const tomorrow = add(today, 1);
    let clock = new Date(today + 'T10:00:00-03:00');
    const calls: string[] = [];
    const session = (number: number, sid = 900): Session => ({
      actor: id(number),
      sessionId: id(sid),
      async visibleWeek(org, from, until) {
        calls.push('visibleWeek');
        const results = await who(
          db,
          id(number),
          (
            tx,
          ) => tx`select id,title,status,location,start_date::text,end_date::text,start_time::text,end_time::text,event_time
        from public.cronograma_eventos where org_id=${org} and has_exact_date and start_date<${until}::date
        and (start_date>=${add(from, -1)}::date or end_date>=${from}::date) order by start_date,start_time nulls first,id`,
          id(sid),
        );
        return { count: results.length, rows: results };
      },
      async rpc(name, args) {
        calls.push(name);
        if (![name, ...Object.keys(args)].every((key) => /^[a-z_0-9]+$/i.test(key)))
          throw Error('Identificador inesperado');
        const set = ['cronograma_unit_metrics'].includes(name);
        const values = Object.values(args);
        const keys = Object.keys(args)
          .map((k, i) => k + ' => $' + (i + 1))
          .join(',');
        try {
          return await who(
            db,
            id(number),
            async (tx) => {
              const stmt = 'public.' + name + '(' + keys + ')';
              const rows = await tx.unsafe(
                set ? 'select * from ' + stmt : 'select ' + stmt + ' as result',
                values,
              );
              return set ? Array.from(rows) : rows[0].result;
            },
            id(sid),
          );
        } catch (e) {
          const err = e as { code: string; message: string; where?: string };
          if (process.env.AI_QA_DEBUG)
            console.error('QA', name, err.code, err.message, err.where?.slice(-240));
          throw databaseFailure(err.code, err.message);
        }
      },
    });
    const service = {
      secret: randomUUID(),
      flags: { enabled: true, voice: true, create: true, interpret: false },
      modules,
      now: () => clock,
      async authenticate(header: string) {
        const parts = header.match(/^Bearer synthetic-only-user-(\d+)-(\d+)$/);
        if (!parts) throw new Failure('auth');
        return session(+parts[1], +parts[2]);
      },
    };
    const handle = createHandler(service);
    const send = (
      command: Parameters,
      context?: string,
      actor = 1,
      organization: string | null = org,
      turnId = randomUUID(),
      sid = 900,
    ) =>
      handle(
        new Request('http://localhost/functions/v1/fenasoja-ai', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            Authorization: bearer(actor, sid),
          },
          body: JSON.stringify({ version: 1, turnId, orgId: organization, command, context }),
        }),
      );
    const event = async (title: string, date: string, start: string, end: string, actor = 1, orgId = org) => {
      const request = randomUUID();
      const input = {
        request_id: request,
        source_key: 'qa-' + request,
        org_id: orgId,
        title,
        start_date: date,
        source_year: Number(date.slice(0, 4)),
        start_time: start,
        end_time: end,
        status: 'planejado',
        category: 'Reunião',
        event_type: 'reuniao',
        priority: 'media',
        location: 'CASA FENASOJA',
        location_code: 'casa_fenasoja',
        has_exact_date: true,
        notify_all_commission_members: false,
        commissions: [],
        responsibles: [],
      };
      return who(
        db,
        id(actor),
        async (tx) =>
          (await tx.unsafe('select public.cronograma_save_event($1::jsonb,null) as event', [input]))[0].event,
      );
    };
    if (withEvents) {
      await event('Reunião de planejamento', today, '15:00', '16:00');
      await event('Encontro com as comissões', today, '18:00', '18:30');
      await event('Reunião de coordenação', tomorrow, '19:00', '20:00');
    }
    return {
      today,
      tomorrow,
      db,
      handle,
      cleanup,
      session,
      service,
      send,
      calls,
      event,
      clock: (t: Date) => {
        clock = t;
      },
    };
  } catch (e) {
    await cleanup();
    throw e;
  }
}
