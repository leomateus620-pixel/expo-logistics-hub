// Standalone loopback server for a disposable two-org test. Never imported by the app.
import { createServer } from 'vite';
import { setup, bearer } from './harness.mts';
import { id, org, other, who } from './seed.mjs';
import { seedModules, seedInventoryVolume } from './module-seed.mjs';
import { registry } from '../../supabase/functions/_shared/fenasoja-ai/registry.ts';
import { createHandler } from '../../supabase/functions/_shared/fenasoja-ai/handler.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
const qa = await setup(registry, true, true);
const { db } = qa;
const url = 'http://127.0.0.1:55137';
const local = (elapsed: { db: number; tool: number }) =>
  createHandler({
    ...qa.service,
    async authenticate(header) {
      const session = await qa.service.authenticate(header);
      return {
        ...session,
        async rpc(name, args) {
          const start = performance.now();
          try {
            return await session.rpc(name, args);
          } finally {
            const duration = performance.now() - start;
            elapsed.db += duration;
            if (!['fenasoja_ai_scope', 'fenasoja_ai_audit'].includes(name)) elapsed.tool += duration;
          }
        },
      };
    },
    now: () => new Date(),
    transcription: {
      async listen() {
        return 'synthetic-audio-disabled-outside-qa';
      },
    },
  });
await seedModules(db);
if (process.env.AI_QA_DAILY === '1') {
  await db`insert into fenasoja_ai_private.daily_bindings(actor,org,persona,external) values
    (${id(1)},${org},'fernanda',true),(${id(4)},${org},'fabiano',true)`;
  await db`update org_members set nome_exibicao='Fernanda Exemplo' where user_id=${id(1)}`;
}
if (process.env.AI_QA_VOLUME === '1') await seedInventoryVolume(db);
const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url');
const sessions = new Map<string, { actor: number; sid: number; user: Record<string, unknown> }>();
function session(actor: number, sid: number) {
  const expires_at = Math.floor(Date.now() / 1000) + 3700;
  const user = {
    id: id(actor),
    aud: 'authenticated',
    role: 'authenticated',
    is_anonymous: false,
    email: 'demo' + actor + '@example.invalid',
    user_metadata: {},
    app_metadata: { provider: 'email' },
  };
  const token =
    encode({ typ: 'JWT', alg: 'none' }) +
    '.' +
    encode({ sub: id(actor), session_id: id(sid), exp: expires_at, role: user.role }) +
    '.' +
    encode('qa-session-only');
  sessions.set('Bearer ' + token, { actor, sid, user });
  return {
    access_token: token,
    refresh_token: 'qa-test-only',
    expires_at,
    expires_in: 3700,
    token_type: 'bearer',
    user,
  };
}
const seen = new Set<string>();
async function mock(req: IncomingMessage, res: ServerResponse) {
  const key = new URL(req.url!, url);
  const send = (data: unknown, code = 200) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  if (req.headers.host !== '127.0.0.1:55137' || (req.headers.origin && req.headers.origin !== url))
    return send(null, 403);
  // Only the local browser lab may advance a synthetic presentation history.
  if (process.env.AI_QA_DAILY === '1' && key.pathname === '/qa/next' && req.method === 'POST') {
    await db.begin(async (tx) => {
      // Move older rows first to keep the primary key unique during a sequence of simulated days.
      const days =
        await tx`select civil_day::text as day from fenasoja_ai_private.daily_deliveries where actor=${id(1)} and presented_at is not null order by civil_day`;
      for (const { day } of days)
        await tx`update fenasoja_ai_private.daily_deliveries set civil_day=civil_day-1 where actor=${id(1)} and civil_day=${day}::date`;
      await tx`update fenasoja_ai_private.daily_debut set first_day=first_day-1 where actor=${id(1)}`;
      await tx`update public.cronograma_eventos set title='Visita técnica ao parque',start_time='16:30',end_time='17:15' where title='Reunião de planejamento'`;
    });
    return send(true);
  }
  if (key.pathname === '/qa/profile') {
    const actor = Number(key.searchParams.get('actor') ?? 1),
      sid = Number(key.searchParams.get('sid') ?? 900);
    if (
      !Number.isInteger(actor) ||
      actor < 1 ||
      actor > 16 ||
      !Number.isInteger(sid) ||
      sid < 900 ||
      sid > 900000
    )
      return send(null, 400);
    return send(session(actor, sid));
  }
  const entry = sessions.get(req.headers.authorization ?? '');
  if (!entry) return send(null, 401);
  const { actor, user, sid } = entry;
  const orgId = actor === 6 ? other : org;
  const name = key.pathname.split('/').at(-1) ?? '';
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1000000) return send(null, 413);
  }
  if (name === 'fenasoja-ai') {
    const req2 = new Request(url + '/functions/v1/fenasoja-ai', {
      method: 'POST',
      body,
      headers: { Authorization: bearer(actor, sid), 'content-type': 'application/json' },
    });
    const elapsed = { db: 0, tool: 0 };
    const start = performance.now();
    const result = await local(elapsed)(req2);
    const total = performance.now() - start;
    res.setHeader(
      'Server-Timing',
      'db;dur=' +
        elapsed.db.toFixed(2) +
        ', tool;dur=' +
        elapsed.tool.toFixed(2) +
        ', logic;dur=' +
        (total - elapsed.db).toFixed(2),
    );
    res.writeHead(result.status, Object.fromEntries(result.headers));
    return res.end(Buffer.from(await result.arrayBuffer()));
  }
  if (name === 'user') return send(user);
  if (name === 'logout') return send({});
  if (name === 'fenasoja_session_status') return send({ remaining_ms: 3600000 });
  if (name === 'user_roles') return send(actor === 4 ? [{ role: 'admin' }] : []);
  if (name === 'user_capabilities')
    return send(await db`select capability from user_capabilities where user_id=${id(actor)}`);
  if (name === 'org_members') {
    const rows = await db`select * from org_members where org_id=${orgId} and is_active`;
    return send(
      rows
        .filter((r) => !key.searchParams.get('user_id')?.startsWith('eq.') || r.user_id === id(actor))
        .map((r) => ({ ...r, id: r.user_id, organizations: { id: orgId, nome: 'Fenasoja' } })),
    );
  }
  if (name === 'commissions') return send(await db`select * from commissions where org_id=${orgId}`);
  if (name === 'commission_responsibles')
    return send(await db`select * from commission_responsibles where org_id=${orgId}`);
  if (name === 'commission_people')
    return send(await db`select * from commission_people where org_id=${orgId}`);
  if (name === 'president_map_scopes')
    return send(await qa.session(actor, sid).rpc(name, { p_org_id: orgId }));
  if (name === 'cronograma_agenda_permissions')
    return send(
      await who(
        db,
        id(actor),
        async (tx) => (await tx`select cronograma_agenda_permissions(${orgId}) p`)[0].p,
      ),
    );
  if (name === 'venue_get_permissions')
    return send(
      await who(db, id(actor), async (tx) => (await tx`select venue_get_permissions(${orgId}) p`)[0].p),
    );
  if (name === 'financial_can')
    return send(
      await qa.session(actor, sid).rpc(name, { _org_id: orgId, _capability: JSON.parse(body)?._capability }),
    );
  if (name === 'financial_editions' && actor === 11)
    return send(await db`select * from financial_editions where org_id=${orgId}`);
  // Only the header is exercised here. Other financial RPCs have no implementation in this UI fixture.
  if (name.startsWith('financial_')) return send({ code: 'PGRST202', message: 'QA' }, 404);
  if (name === 'gastro_context') {
    const gastro = await qa.session(actor, sid).rpc(name, { p_org: orgId });
    return send(gastro ? { ...gastro, edition: 2028 } : null);
  }
  if (name === 'cronograma_eventos_full') {
    const events = await who(
      db,
      id(actor),
      async (tx) => tx`select to_jsonb(e)||jsonb_build_object(
       'responsibles_rel',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'user_id',r.org_member_user_id,
          'person_id',r.person_id,'name',coalesce(p.display_name,m.nome_exibicao,r.name_snapshot),
          'role',r.role,'is_primary',r.is_primary,'responsible_type',r.responsible_type)
          order by r.is_primary desc,r.created_at),'[]'::jsonb) from cronograma_evento_responsaveis r
          left join commission_people p on p.id=r.person_id and p.org_id=r.org_id
          left join org_members m on m.user_id=r.org_member_user_id and m.org_id=r.org_id where r.event_id=e.id),
       'commissions_rel',(select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('commission_name',
          coalesce(co.nome,c.commission_name_snapshot)) order by c.relation_role='principal' desc,c.created_at),'[]'::jsonb)
          from cronograma_evento_comissoes c left join commissions co on co.id=c.commission_id where c.event_id=e.id)
       ) as event from cronograma_eventos e where e.org_id=${orgId} order by e.id`,
    );
    return send(
      events
        .map((row) => row.event)
        .filter((e) => !key.searchParams.has('id') || key.searchParams.get('id') === 'eq.' + e.id),
    );
  }
  if (name === 'agenda_meeting_event_permissions') return send({ can_operate: false, can_read: false });
  if (name === 'ai_workers_can_access')
    return send(process.env.AI_QA_WORKERS === '1' && [4, 11, 13].includes(actor));
  if (!seen.has(name)) {
    seen.add(name);
    console.log('QA • outside journey', name);
  }
  return send(req.headers.accept?.includes('vnd.pgrst.object') ? null : []);
}
process.env.VITE_SUPABASE_URL = url;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_offline_qa_only';
const server = await createServer({
  envDir: false,
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    ),
  },
  server: { port: 55137, strictPort: true, host: '127.0.0.1', hmr: false },
  plugins: [
    {
      name: 'local-only',
      enforce: 'pre',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (!/^\/(?:qa|rest|auth|functions|storage)\//.test(req.url ?? '')) return next();
          void mock(req, res).catch((e) => {
            console.warn(e.message);
            res.statusCode = 500;
            res.end();
          });
        });
      },
    },
  ],
});
async function done() {
  await server.close();
  await qa.cleanup();
  process.exit(0);
}
process.once('SIGTERM', done);
process.once('SIGINT', done);
await server.listen();
console.log('QA ready', url);
