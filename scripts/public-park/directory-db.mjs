// Same isolated PostgreSQL runtime as public-map-sold-companies-db-qa.mjs.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.PGLITE_MODULE;
const { PGlite } = await import(pathToFileURL(modulePath));
const { pgcrypto } = await import(pathToFileURL(join(dirname(modulePath), 'contrib/pgcrypto.js')));
const db = new PGlite({ extensions: { pgcrypto } });
const migration = await readFile(new URL('../../drizzle/migrations/0059_public_map_directory.sql', import.meta.url), 'utf8');
const list = async () => (await db.query('SELECT * FROM public.public_map_directory() ORDER BY slug')).rows;
const project = '0538d132-34dd-4347-a33c-526edac7339c';
const token = () => randomUUID().replaceAll('-', '');
const data = [
  ['pavilhao-14', '154fa558-172a-49d8-862c-5987c7bc4830', 'PAVILION', 'B2'],
  ['exporural', '37765982-7e4b-449c-99a0-95e772b9dcf8', 'SEGMENT', 'exporural'],
  ['espaco-automovel', '29fc57e3-9a74-4ad1-bc5e-edf5f0a3fc3e', 'ENTITY_SET', null],
  ['pavilhao-7', randomUUID(), 'PAVILION', 'B10'],
];
try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE outsider;
    CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
    CREATE SCHEMA app_private;
    CREATE TABLE app_private.park_publication (project_id uuid, singleton boolean, active boolean);
    CREATE TABLE app_private.park_scopes (slug text PRIMARY KEY, link_id uuid UNIQUE, pavilion_id uuid,
      active boolean, approved_lots uuid[]);
    CREATE TABLE public.map_projects (id uuid, org_id uuid, is_archived boolean);
    CREATE TABLE public.map_segments (project_id uuid, slug text, is_active boolean);
    CREATE TABLE public.map_entities (id uuid, project_id uuid, classification text, public_identifier text, is_archived boolean);
    CREATE TABLE public.commercial_lots (id uuid, project_id uuid, entity_id uuid);
    CREATE TABLE public.public_map_links (id uuid PRIMARY KEY, project_id uuid, org_id uuid, slug text UNIQUE,
      token text, token_hash text, scope_kind text, scope_key text, scope_entity_ids uuid[], sort_order int,
      is_active boolean DEFAULT true, revoked_at timestamptz, expires_at timestamptz);
    INSERT INTO app_private.park_publication VALUES ('${project}',true,false);
    INSERT INTO public.map_projects VALUES ('${project}','${randomUUID()}',false);
    INSERT INTO public.map_segments VALUES ('${project}','exporural',true);
    INSERT INTO public.commercial_lots VALUES (gen_random_uuid(),'${project}',gen_random_uuid());
  `);
  for (const [slug, id, kind, key] of data) {
    await db.query(`INSERT INTO public_map_links
      SELECT $1, id, org_id, $2, $3, encode(extensions.digest($3::text,'sha256'),'hex'), $4, $5,
      ARRAY(SELECT entity_id FROM commercial_lots), 1 FROM map_projects`, [id, slug, token(), kind, key]);
    if (kind === 'PAVILION') await db.query(`INSERT INTO map_entities VALUES ($1,$2,'PAVILION',$3,false)`, [id, project, key]);
    await db.query(`INSERT INTO app_private.park_scopes
      VALUES ($1,$2,$3,true,ARRAY(SELECT id FROM commercial_lots))`, [slug, id, kind === 'PAVILION' ? id : null]);
  }
  await db.exec(migration);
  const expected = (await db.query("SELECT slug,token FROM public_map_links WHERE slug <> 'pavilhao-7' ORDER BY slug")).rows;
  for (const role of ['anon', 'authenticated']) {
    await db.exec('SET ROLE ' + role);
    assert.deepEqual(await list(), expected); // Includes dedicated links even with park paused.
    await assert.rejects(db.query('SELECT * FROM public_map_links'), { code: '42501' });
    await db.exec('RESET ROLE');
  }
  await db.exec('SET ROLE outsider');
  await assert.rejects(list(), { code: '42501' });
  await db.exec('RESET ROLE');
  for (const change of [
    "UPDATE public_map_links SET is_active=false WHERE slug='pavilhao-14'",
    "UPDATE public_map_links SET revoked_at=now() WHERE slug='pavilhao-14'",
    "UPDATE public_map_links SET expires_at=now() WHERE slug='pavilhao-14'",
    "UPDATE public_map_links SET token_hash=null WHERE slug='pavilhao-14'",
    "UPDATE public_map_links SET scope_key='B6' WHERE slug='pavilhao-14'",
    "UPDATE app_private.park_scopes SET active=false WHERE slug='pavilhao-14'",
    "UPDATE map_entities SET is_archived=true WHERE public_identifier='B2'",
    "UPDATE public_map_links SET org_id=gen_random_uuid() WHERE slug='pavilhao-14'",
    "UPDATE public_map_links SET id=gen_random_uuid() WHERE slug='pavilhao-14'; UPDATE app_private.park_scopes s SET link_id=l.id FROM public_map_links l WHERE l.slug=s.slug",
  ]) {
    await db.exec('BEGIN; ' + change);
    assert.deepEqual(await list(), expected.slice(0, 2), change);
    await db.exec('ROLLBACK');
  }
  const rotated = token();
  await db.query(`UPDATE public_map_links SET token=$1, token_hash=encode(extensions.digest($1::text,'sha256'),'hex')
    WHERE slug='pavilhao-14'`, [rotated]);
  await db.exec(`UPDATE map_segments SET is_active=false;
    UPDATE public_map_links SET scope_entity_ids=ARRAY[gen_random_uuid()] WHERE slug='espaco-automovel'`);
  assert.deepEqual(await list(), [{ slug: 'pavilhao-14', token: rotated }]);
  await db.exec('UPDATE app_private.park_publication SET project_id=gen_random_uuid()');
  assert.deepEqual(await list(), []);
  await db.exec('DROP FUNCTION public.public_map_directory()');
  assert.equal((await db.query('SELECT * FROM public_map_links')).rows.length, data.length);
  console.log('OK: directory permissions, identity, scope, suspension, expiry, rotation, park independence and rollback');
} finally {
  await db.close();
}
