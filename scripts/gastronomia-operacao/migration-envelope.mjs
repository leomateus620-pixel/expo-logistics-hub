// Emit the same atomic envelope used by earlier Lovable deployments in this repository.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const [filename] = process.argv.slice(2);
const match = /^(20261130\d{6})_(gastronomia_[a-z_]+)\.sql$/.exec(filename ?? '');
if (!match) throw new Error('Informe o nome de uma migração da operação Gastronomia.');
const [, version, name] = match;
const source = await readFile(new URL('../../supabase/migrations/'+filename, import.meta.url),'utf8');
const body = /^\s*BEGIN;([\s\S]+)COMMIT;\s*$/i.exec(source);
const tag = '$gastro_source$';
if (!body || source.includes(tag)) throw new Error('Envelope transacional inválido');
const hash = createHash('sha256').update(source).digest('hex');
process.stdout.write(`DO $gastro_deploy$
DECLARE src constant text := ${tag}${source}${tag}; saved text[];
BEGIN
  PERFORM set_config('lock_timeout','8s',true);
  PERFORM pg_advisory_xact_lock(hashtextextended('gastro-deploy-${version}',0));
  SELECT statements INTO saved FROM supabase_migrations.schema_migrations WHERE version='${version}';
  IF FOUND THEN
    IF saved IS DISTINCT FROM ARRAY[src] THEN RAISE EXCEPTION 'Versão existente tem SQL diferente'; END IF;
    RETURN;
  END IF;
  EXECUTE substr(src,${body[0].indexOf(body[1])+1},${[...body[1]].length});
  INSERT INTO supabase_migrations.schema_migrations(version,name,statements,created_by,idempotency_key)
    VALUES('${version}','${name}',ARRAY[src],'Lovable / sha256=${hash}','gastronomia-${version}');
END $gastro_deploy$;`);
