// Flatten only known, non-content fields of the synthetic test reports.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const phrases = new Map(
  JSON.parse(readFileSync(new URL('consultas.json', import.meta.url), 'utf8')).map(([key, , , expected]) => [
    key,
    expected,
  ]),
);
const files = process.argv.slice(2);
assert.equal(files.length, 1, 'Informe o JSON do ensaio por texto.');
const rows = ['consulta,esperado,observado,acerto,pessoas,dia_hora_local,gravou,servico_ms'];
for (const file of files) {
  const { results } = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(
    results.map((r) => r.key),
    [...phrases.keys()],
  );
  for (const r of results) {
    assert.equal(r.expected, phrases.get(r.key));
    const values = [r.key, r.expected, r.observed, r.intent, r.people, r.date, r.created, r.elapsed];
    assert.ok(values.every((v) => v == null || /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(String(v))));
    rows.push(values.join(','));
  }
}
console.log(rows.join('\n'));
