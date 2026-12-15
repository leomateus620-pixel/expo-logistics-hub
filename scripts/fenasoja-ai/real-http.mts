// This test owns its database and binds only loopback. No production URLs or keys.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { startDb } from './local-db.mjs';
import { measureDailyEdge, verifyDelivery, verifyDailyEdge } from './daily-db-http.mts';
import { seedModules } from './module-seed.mjs';
import { weekStart } from '../../supabase/functions/_shared/fenasoja-ai/week.ts';
import { id, org, other, seed } from './seed.mjs';
import { responseSchema, type Command } from '../../supabase/functions/_shared/fenasoja-ai/contract.ts';

const bin = resolve(process.env.AI_QA_BIN ?? '');
if (!process.env.AI_QA_BIN) throw Error('Informe o diretório local dos binários de teste.');
const host = '127.0.0.1';
const loop = (port: number) => 'http://' + host + ':' + port;
const socket = process.env.AI_QA_SOCKET;
const base = { PATH: process.env.PATH, HOME: process.env.HOME };
const secret = randomBytes(40).toString('hex');
const authEnv = (db: string) => ({
  ...base,
  API_EXTERNAL_URL: loop(55311),
  PORT: '55311',
  GOTRUE_API_PORT: '55311',
  GOTRUE_API_HOST: host,
  GOTRUE_SITE_URL: loop(55313),
  GOTRUE_DB_DRIVER: 'postgres',
  DB_NAMESPACE: 'auth',
  GOTRUE_DB_NAMESPACE: 'auth',
  DATABASE_URL: db + '&search_path=auth',
  GOTRUE_DB_DATABASE_URL: db + '&search_path=auth',
  GOTRUE_JWT_SECRET: secret,
  GOTRUE_JWT_EXP: '1800',
  GOTRUE_JWT_AUD: 'authenticated',
  GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated',
  GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true',
  GOTRUE_MAILER_AUTOCONFIRM: 'true',
  GOTRUE_DISABLE_SIGNUP: 'false',
  GOTRUE_SMTP_HOST: host,
  GOTRUE_SMTP_PORT: '1',
  GOTRUE_LOG_LEVEL: 'error',
});
const uri = (name: string) =>
  'postgresql://postgres@' +
  (socket ? '' : host) +
  '/' +
  name +
  '?port=55493&sslmode=disable' +
  (socket ? '&host=' + encodeURIComponent(socket) : '');
const { db, cleanup, database } = await startDb({
  installDaily: true,
  installAuth: async (name: string) => {
    const result = spawnSync(bin + '/auth', ['migrate'], {
      cwd: bin,
      env: authEnv(uri(name)),
      encoding: 'utf8',
      timeout: 60000,
    });
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw Error(
        'Migração Auth local: ' + (result.stdout + result.stderr).replaceAll(secret, '[omitido]').slice(-600),
      );
  },
});
console.log('GoTrue • schema auth, sessão e funções carregadas');
const children: ChildProcess[] = [];
let checked = 0,
  calls = 0;
const observed: string[] = [];
const gateway = createServer(async (req, res) => {
  try {
    const auth = req.url === '/auth/v1/user';
    const calendar = req.method === 'GET' && req.url?.startsWith('/rest/v1/cronograma_eventos?');
    if (!auth && !calendar && !/^\/rest\/v1\/rpc\/[a-z_]+$/.test(req.url ?? '')) throw Error();
    if (!req.headers.authorization || !req.headers.apikey?.startsWith('sb_publishable_')) throw Error();
    if (auth) checked++;
    else calls++;
    const body = [];
    for await (const data of req) body.push(data);
    const path = auth ? '/user' : req.url!.slice('/rest/v1'.length);
    const payload = await fetch(loop(auth ? 55311 : 55312) + path, {
      method: req.method,
      redirect: 'error',
      headers: {
        Authorization: req.headers.authorization,
        'Content-Type': 'application/json',
        ...(calendar ? { Prefer: 'count=exact' } : {}),
      },
      body: auth || calendar ? undefined : Buffer.concat(body),
    });
    const text = await payload.text();
    if (!payload.ok) {
      let code = '';
      try {
        code = JSON.parse(text).code;
      } catch {}
      observed.push(path + ' ' + payload.status + ' ' + code);
    }
    if (calendar && payload.headers.has('content-range'))
      res.setHeader('Content-Range', payload.headers.get('content-range')!);
    res.writeHead(payload.status, { 'Content-Type': 'application/json' }).end(text);
  } catch {
    res.writeHead(502).end();
  }
});
async function start(
  file: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  port: number,
  check = '/',
  cwd?: string,
) {
  const proc = spawn(file, args, { env, cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout!.resume();
  proc.stderr!.resume();
  children.push(proc);
  let failed = false;
  proc.on('error', () => (failed = true));
  for (let i = 0; i < 240; i++) {
    if (failed || proc.exitCode !== null) break;
    try {
      const r = await fetch(loop(port) + check, {
        method: port === 55314 ? 'OPTIONS' : 'GET',
        signal: AbortSignal.timeout(800),
      });
      await r.body?.cancel();
      if (r.ok) return;
    } catch {}
    await delay(100);
  }
  throw Error('Serviço local indisponível na porta ' + port);
}
async function login(actor: number) {
  const creds = { email: 'conta-' + actor + '@example.invalid', password: randomBytes(30).toString('hex') };
  const sign = async (path: string) => {
    const r = await fetch(loop(55311) + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds),
    });
    assert.equal(r.ok, true, 'Cadastro de teste ' + r.status);
    return r.json();
  };
  await sign('/signup');
  const session = await sign('/token?grant_type=password');
  const user = session.user.id;
  assert.equal(session.user.role, 'authenticated');
  await db`update org_members set user_id=${user} where user_id=${id(actor)}`;
  await db`update user_capabilities set user_id=${user} where user_id=${id(actor)}`;
  await db`update commission_people set user_id=${user} where user_id=${id(actor)}`;
  await db`update commission_responsibles set user_id=${user} where user_id=${id(actor)}`;
  await db`update app_private.president_map_assignments set user_id=${user} where user_id=${id(actor)}`;
  await db`update financial_access_roster set user_id=${user} where user_id=${id(actor)}`;
  await db`update qa_gastro set user_id=${user} where user_id=${id(actor)}`;
  const second = actor === 1 || actor === 7 ? await sign('/token?grant_type=password') : undefined;
  return {
    user,
    token: session.access_token as string,
    otherLogin: second?.access_token as string | undefined,
  };
}
try {
  await seed(db);
  await seedModules(db);
  const config = authEnv(uri(database));
  await start(bin + '/auth', ['serve'], config, 55311, '/health', bin);
  console.log('Auth em loopback');
  const one = await login(1),
    two = await login(6),
    volunteer = await login(7);
  const admin = await login(4),
    president = await login(9),
    finance = await login(11),
    logistics = await login(8),
    shop = await login(10),
    gastro = await login(13),
    map = await login(12);
  console.log('Dez contas locais autenticadas');
  await new Promise<void>((ok, fail) => gateway.once('error', fail).listen(55313, host, ok));
  await start(
    bin + '/postgrest',
    [],
    {
      ...base,
      DYLD_LIBRARY_PATH: process.env.AI_QA_LIBPQ,
      PGRST_DB_URI: uri(database),
      PGRST_SERVER_HOST: host,
      PGRST_SERVER_PORT: '55312',
      PGRST_DB_SCHEMAS: 'public',
      PGRST_DB_ANON_ROLE: 'anon',
      PGRST_DB_PRE_REQUEST: 'public.fenasoja_session_gate',
      PGRST_JWT_SECRET: secret,
      PGRST_JWT_AUD: 'authenticated',
      PGRST_DB_POOL: '5',
    },
    55312,
  );
  console.log('PostgREST em loopback');
  const deno = spawnSync('deno', ['eval', 'console.log(Deno.execPath())'], {
    env: base,
    encoding: 'utf8',
  }).stdout.trim();
  assert.ok(deno);
  await start(
    deno,
    [
      'run',
      '--no-prompt',
      '--allow-env',
      '--allow-net=127.0.0.1:55313,127.0.0.1:55314',
      '--config',
      'supabase/functions/fenasoja-ai/deno.json',
      'scripts/fenasoja-ai/serve-local.ts',
    ],
    {
      ...base,
      SUPABASE_URL: loop(55313),
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_qa_local_only',
      FENASOJA_AI_DAILY: 'true',
      FENASOJA_AI_SIGNING_KEY: randomBytes(40).toString('hex'),
    },
    55314,
  );
  console.log('Deno em loopback');
  const send = async (token: string, command: Command | string, context?: string, orgId = org) => {
    const r = await fetch(loop(55314) + '/functions/v1/fenasoja-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({
        version: 2,
        orgId,
        turnId: randomUUID(),
        context,
        command: typeof command === 'string' ? { kind: 'say', via: 'keyboard', text: command } : command,
      }),
    });
    assert.match(r.headers.get('cache-control') ?? '', /no-store/);
    const text = await r.text();
    // Ciphertext is base64url. A five-character run such as PG902 inside it is
    // not a diagnostic. Reject actual codes, markers and credentials in the full body.
    const forbidden =
      /access_token|refresh_token|auth\.|(?<![a-zA-Z0-9_-])PG(?:RST)?[0-9]{3}(?![a-zA-Z0-9_-])|postgresql:|example\.invalid|sb_publishable_|DADO-PROIBIDO/;
    assert.ok(
      !forbidden.test(text) && !(token && text.includes(token)) && !text.includes(secret),
      'A resposta não deve expor credenciais, dados privados ou diagnósticos.',
    );

    return { status: r.status, text };
  };
  const ask = async (token: string, c: Command | string, context?: string, orgId = org) => {
    const r = await send(token, c, context, orgId);
    assert.equal(r.status, 200);
    const result = responseSchema.parse(JSON.parse(r.text));
    console.log(result.status, result.text.slice(0, 78));
    return result;
  };
  const hello = await ask(one.token, { kind: 'hello' });
  assert.ok(!('voice' in hello));
  assert.equal(hello.text, 'Como posso ajudar?');
  assert.ok(!hello.card);
  assert.equal((await db`SELECT 1 FROM fenasoja_ai_private.daily_deliveries`).length, 0);
  assert.ok(volunteer.otherLogin);
  await verifyDelivery(volunteer.token, volunteer.otherLogin, one.token);
  assert.equal((await send('', { kind: 'hello' })).status, 401);
  assert.equal((await send(one.token.slice(0, -6) + 'XXXXXX', { kind: 'hello' })).status, 401);
  const [{ today, tomorrow }] =
    await db`select (now() at time zone 'America/Sao_Paulo')::date::text today,((now() at time zone 'America/Sao_Paulo')::date+1)::text tomorrow`;
  const monday = weekStart('próxima semana', today)!;
  for (const [date, at] of [
    ...(monday === tomorrow ? [] : [[monday, 11] as const]),
    [today, 15],
    [today, 18],
    [tomorrow, 19],
  ]) {
    const request = randomUUID();
    const payload = {
      request_id: request,
      source_key: 'qa-' + request,
      org_id: org,
      title: 'Compromisso QA ' + at,
      start_date: date,
      source_year: Number(date.slice(0, 4)),
      start_time: at + ':00',
      end_time: at + 1 + ':00',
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
    const r = await fetch(loop(55312) + '/rpc/cronograma_save_event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + one.token },
      body: JSON.stringify({ payload, expected_lock_version: null }),
    });
    assert.ok(r.ok, 'Cadastro oficial ' + r.status);
    await r.body?.cancel();
  }
  assert.ok(one.otherLogin);
  await db`INSERT INTO fenasoja_ai_private.daily_bindings(actor,org,persona) VALUES (${one.user},${org},'fernanda')`;
  const daily = await verifyDailyEdge(send, one.token, one.otherLogin);
  const [event] = await db`SELECT id FROM cronograma_eventos WHERE title=${daily.title} AND org_id=${org}`;
  assert.equal(event.id, daily.event);
  await db`DELETE FROM fenasoja_ai_private.daily_bindings WHERE actor=${one.user}`;
  assert.equal((await send(daily.token, { kind: 'check' }, daily.context)).status, 409);
  const day = await ask(one.token, 'O que eu tenho hoje?', hello.context);
  assert.ok(day.card?.type === 'agenda' && day.card.total === 2);
  assert.equal((await send(volunteer.token, { kind: 'check' }, day.context)).status, 409);
  const alien = await send(two.token, 'O que eu tenho hoje?', day.context, other);
  assert.doesNotMatch(alien.text, /Leonardo|Compromisso QA/);
  const empty = await ask(two.token, 'O que eu tenho hoje?', undefined, other);
  assert.equal(empty.status, 'empty');
  const noScope = await send(two.token, 'O que eu tenho hoje?', undefined, org);
  assert.doesNotMatch(noScope.text, /Leonardo|Compromisso QA/);
  assert.equal((await ask(volunteer.token, 'Quanto já vendemos?')).status, 'denied');
  assert.match((await ask(volunteer.token, 'Quando foi a primeira Fenasoja?')).text, /1966/);
  const next = await ask(one.token, 'E amanhã?', day.context);
  assert.ok(next.card?.type === 'agenda' && next.card.total === 1);
  const qWeek = 'Quais são os eventos na próxima semana?';
  const week = await ask(admin.token, qWeek);
  assert.ok(week.card?.type === 'agenda' && week.card.weekStart === monday && week.card.total === 1);
  assert.equal(week.card.events[0].date, monday);
  const otherWeek = await ask(two.token, qWeek, undefined, other);
  assert.doesNotMatch(JSON.stringify(otherWeek), /Compromisso QA|Leonardo/);
  const weekPersonal = await ask(admin.token, 'Quais são os meus eventos na próxima semana?');
  assert.equal(weekPersonal.status, 'empty');
  const soldInventory = await ask(admin.token, 'Quais os lotes que estão comercializados?', week.context);
  assert.ok(soldInventory.card?.type === 'inventory' && soldInventory.card.status === 'SOLD');
  assert.equal(soldInventory.card.total, 4);
  const availableInventory = await ask(
    admin.token,
    'Quantos lotes estão disponíveis?',
    soldInventory.context,
  );
  assert.ok(availableInventory.card?.type === 'inventory' && availableInventory.card.status === 'AVAILABLE');
  assert.equal(availableInventory.card.total, 9);
  const draft = await ask(
    one.token,
    'Então marca uma amanhã, das três às quatro da tarde, ali mesmo, com o Fabiano Soltes e o Jason Drey como responsáveis. Vincula a Comissão Central.',
    next.context,
  );
  const title = await ask(
    one.token,
    'Alinhamento de infraestrutura. Ah, começa às três e meia.',
    draft.context,
  );
  const review = await ask(one.token, 'Até quatro e meia.', title.context);
  assert.ok(review.status === 'review' && review.card?.type === 'draft' && review.card.draft.proposalId);
  const proposalId = review.card.draft.proposalId;
  const confirm: Command = { kind: 'confirm', proposalId, via: 'keyboard', phrase: 'Pode criar.' };
  assert.equal((await ask(volunteer.token, confirm, review.context)).status, 'expired');
  const [a, b] = await Promise.all([
    ask(one.token, confirm, review.context),
    ask(one.token, { ...confirm, via: 'tap' }, review.context),
  ]);
  assert.ok(a.card?.type === 'receipt' && b.card?.type === 'receipt' && a.card.eventId === b.card.eventId);
  const receipt = await ask(one.token, { kind: 'verify', proposalId }, review.context);
  assert.ok(receipt.card?.type === 'receipt' && receipt.card.eventId === a.card.eventId);
  const eventId = a.card.eventId;
  const open = await ask(one.token, { kind: 'action', action: 'open' }, receipt.context);
  assert.deepEqual(open.destination, { kind: 'agenda', event: eventId });
  const saved =
    await db`select id,created_by_user_id as creator,start_date::text as day,start_time::text as start,end_time::text as finish from cronograma_eventos where title='Alinhamento de infraestrutura'`;
  assert.deepEqual(
    [...saved],
    [{ id: eventId, creator: one.user, day: tomorrow, start: '15:30:00', finish: '16:30:00' }],
  );
  assert.equal(
    (await db`select count(*)::int as total from cronograma_evento_comissoes where event_id=${eventId}`)[0]
      .total,
    1,
  );
  assert.equal(
    (await db`select count(*)::int as total from cronograma_evento_responsaveis where event_id=${eventId}`)[0]
      .total,
    2,
  );
  const full = await ask(admin.token, 'Quanto já vendemos?'),
    scoped = await ask(president.token, 'Quanto já vendemos?');
  assert.match(full.text, /interna.*4 de 15/);
  assert.match(scoped.text, /presidência.*Expo Rural.*4 de 10/);
  assert.doesNotMatch(JSON.stringify(scoped), /R\$|reais/);
  assert.equal((await ask(president.token, 'Valor em reais das vendas')).status, 'denied');
  assert.equal((await ask(map.token, 'Quanto já vendemos?')).status, 'denied');
  assert.equal((await ask(map.token, 'Lote 72 da quadra R')).card?.type, 'lot');
  const money = 'Qual o saldo do Financeiro de 2028?';
  assert.equal((await ask(admin.token, money)).status, 'denied');
  const authorized = await ask(finance.token, money);
  assert.match(JSON.stringify(authorized.card), /395,25/);
  assert.doesNotMatch(authorized.text, /395|reais|centavos/);
  await db`update financial_access_roster set active=false where user_id=${finance.user}`;
  assert.equal((await send(finance.token, { kind: 'check' }, authorized.context)).status, 409);
  const logisticsQuestion = 'Próximos deslocamentos da Logística',
    stockQuestion = 'Estoque da Soja Store';
  assert.equal((await ask(logistics.token, stockQuestion)).status, 'denied');
  assert.equal((await ask(shop.token, logisticsQuestion)).status, 'denied');
  assert.equal((await ask(shop.token, stockQuestion)).card?.type, 'summary');
  assert.equal((await ask(logistics.token, logisticsQuestion)).card?.type, 'summary');
  assert.equal((await ask(gastro.token, 'Bebidas da Gastronomia')).card?.type, 'summary');
  if (process.argv.includes('--measure-daily')) {
    await measureDailyEdge(
      send,
      async (n) => {
        const { user, token } = await login(5000 + n);
        await db`INSERT INTO org_members(org_id,user_id,role,nome_exibicao) VALUES (${org},${user},'leitura','Ana Exemplo')`;
        await db`INSERT INTO user_capabilities VALUES (${org},${user},'cronograma_eventos_access')`;
        await db`INSERT INTO cronograma_location_watchers VALUES (${org},${user},'casa_fenasoja')`;
        return token;
      },
      () => calls,
    );
  }
  await db`update auth.sessions set created_at=now()-interval '721 hours' where user_id=${one.user}`;
  const expired = await send(one.token, { kind: 'check' }, receipt.context);
  assert.equal(expired.status, 401);
  assert.doesNotMatch(expired.text, /Leonardo|infraestrutura/);
  assert.ok(observed.some((s) => s.endsWith(' 401 PT401')));
  console.log('OK • login, RLS, contexto, múltiplas organizações, criação e expiração');
} finally {
  console.log('Validações de identidade', checked, 'Chamadas ao banco', calls, observed.slice(-5));
  if (gateway.listening) gateway.close();
  gateway.closeAllConnections();
  for (const child of children.reverse()) {
    if (child.exitCode !== null || child.signalCode !== null || !child.pid) continue;
    const stopped = new Promise<void>((resolve) => child.once('close', () => resolve()));
    child.kill('SIGTERM');
    const abort = setTimeout(() => child.kill('SIGKILL'), 2000);
    await stopped;
    clearTimeout(abort);
  }
  await cleanup();
}
