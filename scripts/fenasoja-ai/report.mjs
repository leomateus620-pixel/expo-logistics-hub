// Flatten only known, non-content fields of the synthetic test reports.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const phrases = new Map(
  JSON.parse(readFileSync(new URL('falas.json', import.meta.url), 'utf8')).map(([key, , , expected]) => [
    key,
    expected,
  ]),
);
const reports = ['texto', 'kokoro-small', 'kokoro-turbo', 'piper-turbo'];
const files = process.argv.slice(2);
assert.equal(
  files.length,
  reports.length,
  'Informe os JSON de texto, Kokoro small, Kokoro turbo e Piper turbo.',
);
const rows = [
  'ensaio,fala,voz,ruido,esperado,observado,acerto,pessoas,dia_hora_local,gravou,stt_ms,servico_ms',
];
for (const [index, file] of files.entries()) {
  const { results } = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(
    results.map((r) => r.key),
    [...phrases.keys()],
  );
  for (const r of results) {
    assert.equal(r.expected, phrases.get(r.key));
    const values = [
      reports[index],
      r.key,
      r.voice,
      r.noise,
      r.expected,
      r.observed,
      r.intent,
      r.people,
      r.date,
      r.created,
      r.asrMs,
      r.elapsed,
    ];
    assert.ok(values.every((v) => v == null || /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(String(v))));
    rows.push(values.join(','));
  }
}
console.log(rows.join('\n'));
