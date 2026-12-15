// Loopback-only, disposable QA. Create a fresh database on every run.
import postgres from 'postgres';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export const migrations = 'supabase/migrations/';
export function readSql(path) {
  return readFileSync(path, 'utf8').replace(/^\\ir (.+)$/gm, (_, file) =>
    readSql(resolve(dirname(path), file)),
  );
}
export function migration(prefix) {
  const files = readdirSync(migrations).filter((file) => file.startsWith(prefix));
  if (files.length !== 1) throw Error(prefix);
  return readSql(migrations + files[0]);
}
export async function startDb({ installAssistant = true, installDaily = false, installAuth } = {}) {
  const database = 'ai_qa_' + randomUUID().replaceAll('-', '');
  const host = process.env.AI_QA_SOCKET || '127.0.0.1';
  if (!['127.0.0.1', '/tmp/fena-ai'].includes(host)) throw Error('QA local apenas');
  const options = { host, port: 55493, user: 'postgres', database: 'postgres', onnotice: () => {}, max: 6 };
  const base = postgres(options);
  const db = postgres({ ...options, database });
  const cleanup = async () => {
    await db.end();
    await base.unsafe('DROP DATABASE IF EXISTS ' + database);
    await base.end();
  };
  try {
    await base.unsafe('CREATE DATABASE ' + database);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      if (!(await base`select 1 from pg_roles where rolname=${role}`).length)
        await base.unsafe('CREATE ROLE ' + role + ' NOLOGIN');
    }
    if (installAuth) {
      await db.unsafe('CREATE SCHEMA auth');
      await installAuth(database);
    }
    function installedFunction(prefix, name, end = '$$;') {
      const src = migration(prefix);
      const signature = 'FUNCTION ' + (name.includes('.') ? name : 'public.' + name) + '(';
      const start = Math.max(
        src.indexOf('CREATE OR REPLACE ' + signature),
        src.indexOf('CREATE ' + signature),
      );
      const stop = src.indexOf(end, start);
      if (start < 0 || stop < 0) throw Error(name);
      return src.slice(start, stop + end.length);
    }
    const kb = migration('20261017070000');
    const bot = migration('20261016120000');
    const publicHistory =
      'CREATE SCHEMA workers_private;\n' +
      bot.slice(
        bot.indexOf('CREATE FUNCTION public.ai_workers_redact_text('),
        bot.indexOf('REVOKE ALL ON FUNCTION public.ai_workers_redact_text'),
      ) +
      kb.slice(0, kb.indexOf('CREATE TABLE public.kb_answer_events')) +
      kb
        .slice(
          kb.indexOf('CREATE TABLE workers_private.kb_seed_publications'),
          kb.indexOf('CREATE FUNCTION public.workers_log_kb_answer'),
        )
        .replace(/^(ALTER TABLE public.kb_answer_events|CREATE POLICY kb_events_owner_read).*$/gm, '')
        .replaceAll(',public.kb_answer_events', '') +
      '\nCOMMIT;';
    const files = [
      [
        'Agenda e Arena',
        readSql('scripts/agenda-restaurant/db-fixture.sql')
          .replaceAll('_event uuid,_user uuid', '_event_id uuid,_user_id uuid')
          .replace('event_id=_event AND user_id=_user', 'event_id=_event_id AND user_id=_user_id')
          .replace(/^CREATE ROLE .*$/gm, ''),
      ],
      ['Ponte', migration('20261006120000')],
      ['Esquema comercial', readSql('scripts/commercial-analytics/schema-fixture.sql')],
      ['Suporte local', readSql('scripts/fenasoja-ai/fixture.sql')],
      ['Institucional', migration('20261117120000')],
      ['Operador', migration('20261117124500')],
      ['Unidade', installedFunction('20261106091000', 'cronograma_unit_agenda', '$function$;')],
      ['Indicadores', installedFunction('20260911132853', 'cronograma_unit_metrics', '$$;')],
      ['Base institucional', publicHistory],
      ['Publicação', migration('20261017080000')],
      ['Suporte comercial', readSql('scripts/fenasoja-ai/commercial.sql')],
      [
        'Projeção de assinaturas',
        migration('20261021223000')
          .replace(
            /^[\s\S]*?CREATE TABLE public.commercial_signature_completions/,
            'CREATE TABLE public.commercial_signature_completions',
          )
          .split('CREATE OR REPLACE FUNCTION public.confirm_sale_order_items')[0],
      ],
      [
        'Parcelas atuais',
        migration('20261202220000')
          .split('CREATE OR REPLACE FUNCTION public._financial_scenario_commercial')[0]
          .slice(
            migration('20261202220000').indexOf(
              'CREATE OR REPLACE FUNCTION public._commercial_sales_projection',
            ),
          ),
      ],
      ['Presidência', migration('20261204050000').split('DO $seed$')[0]],
      ['Recortes', migration('20261204051500')],
      ['Inventário', migration('20261204053000')],
      ['Suporte às unidades', readSql('scripts/fenasoja-ai/specialties.sql')],
      ['Permissões financeiras', installedFunction('20261021205900', 'financial_can')],
      ['Restrição financeira', installedFunction('20261006200356', 'financial_require')],
      ['Edição financeira', installedFunction('20261006200356', 'financial_edition_summary')],
      ...['operational_capabilities', 'scope_enabled', 'capabilities'].map((name) => [
        name,
        installedFunction('20261112120500', 'soja_store_private.' + name),
      ]),
      ['Loja', installedFunction('20261112120000', 'soja_store_private.require_capability')],
      ['Loja', installedFunction('20261112120200', 'soja_store_private.assert_purchase_page')],
      ['Loja', installedFunction('20261112120000', 'soja_store_access')],
      ['Estoque', installedFunction('20261112120600', 'soja_store_stock')],
      ...(installAssistant ? [['Fenasoja AI', migration('20261213063000')]] : []),
      ...(installDaily
        ? [
            ['Fontes da recepção', readSql('scripts/fenasoja-ai/daily-sources-fixture.sql')],
            ['Recepção diária', migration('20261215070000')],
          ]
        : []),
    ];
    for (const [label, fixture] of files) {
      let sql = fixture;
      if (installAuth && label === 'Agenda e Arena')
        sql = sql
          .replace('CREATE SCHEMA auth;', '')
          .replace(/^CREATE FUNCTION auth\.(uid|role)\(\).*$/gm, '');
      if (installAuth && label === 'Suporte local')
        sql =
          migration('20261202203000') +
          '\n' +
          migration('20261206023500').split('DO $hook$')[0] +
          '\n' +
          sql.slice(sql.indexOf('CREATE TABLE public.cronograma_planning_viewers'));
      const conn = await db.reserve();
      try {
        await conn.unsafe(sql).simple();
      } catch (e) {
        const pos = Number(e.position);
        console.error(label, e.message, e.where || sql.slice(Math.max(0, pos - 90), pos + 110));
        throw e;
      } finally {
        conn.release();
      }
    }
    return { db, cleanup, database };
  } catch (e) {
    await cleanup();
    throw e;
  }
}
if (process.argv[1]?.endsWith('local-db.mjs')) {
  const { cleanup } = await startDb();
  console.log('Instalação OK');
  await cleanup();
}
