// HTTP through the Edge handler and authenticated RPCs on disposable PostgreSQL.
// No microphone, external provider or production bindings are used.
import assert from "node:assert/strict";
import { setup } from "./harness.mts";
import { central, id, logistics, org, other } from "./seed.mjs";
import { seedModules } from "./module-seed.mjs";
import { registry } from "../../supabase/functions/_shared/fenasoja-ai/registry.ts";
import type { Services } from "../../supabase/functions/_shared/fenasoja-ai/handler.ts";
import {
  responseSchema,
  type Command,
} from "../../supabase/functions/_shared/fenasoja-ai/contract.ts";

const qa = await setup(registry, true, true);
const { db, send, today, tomorrow } = qa;
const service: Services = qa.service;
service.flags.daily = true;
service.voiceRevision = "synthetic-default";
const phrases: string[] = [];
service.synthesis = {
  async speak(phrase) {
    phrases.push(phrase);
    return new Response(new Uint8Array(4)).body!;
  },
};
const at = (time: string) =>
  qa.clock(new Date(today + "T" + time + ":00-03:00"));
const personas = [
  [7, "zelia", "Zélia", /maravilhos/],
  [2, "cleo", "Cléo", /Tamo junto/],
  [11, "leonardo", "Léo", /Tem alguma novidade no sistema\?/],
  [1, "fernanda", "Fer", /café pro Léo/],
  [4, "fabiano", "Fabiano", /Aqui é a FenaSoja AI/],
  [13, "djeison", "Djeison", /meu grande amigo/],
  [3, "roque", "Lugoch", /Restaurante e Arena/],
  [14, "cassio", "Cássio", /Soy Summit/],
  [8, "eduardo", "Eduardo", /Logística/],
  [10, "tina", "Tina", /Soja Store/],
] as const;
const prepare = { kind: "daily", step: "prepare" } as const;
const consume = { kind: "daily", step: "consume" } as const;
const summary = { kind: "daily", step: "summary" } as const;
const open = { kind: "daily", step: "open" } as const;
const say = (text: string): Command => ({ kind: "say", via: "keyboard", text });
async function ask(
  actor: number,
  command: Command,
  context?: string,
  sid = 900,
) {
  const r = await send(command, context, actor, org, undefined, sid);
  assert.equal(r.status, 200, JSON.stringify([actor, command.kind, r.status]));
  assert.match(r.headers.get("cache-control")!, /no-store/);
  return responseSchema.parse(await r.json());
}
type Answer = Awaited<ReturnType<typeof ask>>;
async function ack(
  actor: number,
  step: "presented" | "audio" | "interrupted" | "abandon",
  reply: Answer,
  sid = 900,
) {
  const r = await send(
    { kind: "daily", step },
    reply.context,
    actor,
    org,
    undefined,
    sid,
  );
  assert.equal(r.status, 204);
}
function content(r: Answer) {
  assert.ok(r.card?.type === "daily" && r.context && r.localReading, r.status);
  assert.equal(r.spokenText, r.card.spokenIntro);
  assert.ok(
    r.card.sections.every((s) => s.source && s.scope && s.action && s.period),
  );
  assert.doesNotMatch(r.card.spokenIntro, /\d|R\$|DADO-PROIBIDO|sigiloso/i);
  return r.card;
}
function audio(actor: number, reply: Answer) {
  assert.ok(reply.ticket && reply.context);
  return send(
    { kind: "speak", ticket: reply.ticket },
    reply.context,
    actor,
    org,
    reply.turnId,
  );
}
async function launch(actor: number, neutral = false) {
  const lease = await ask(actor, { ...prepare, neutral });
  assert.ok(
    lease.context && !lease.localReading && !lease.ticket && !lease.card,
  );
  const reply = await ask(actor, consume, lease.context);
  content(reply);
  await ack(actor, "presented", reply);
  return reply;
}
async function cohort() {
  // Exercise independent sessions concurrently while bounding queueing on the six QA connections.
  const replies = new Map<number, Answer>();
  for (let offset = 0; offset < personas.length; offset += 3) {
    await Promise.all(
      personas.slice(offset, offset + 3).map(async ([actor]) => {
        replies.set(actor, await launch(actor));
      }),
    );
  }
  return replies;
}
// Start an independent fixture, preserving all real RPCs, grants and quotas.
async function restart() {
  await db`TRUNCATE fenasoja_ai_private.daily_deliveries, fenasoja_ai_private.daily_debut`;
  await db`UPDATE fenasoja_ai_private.audit SET created_at=created_at-interval '1 day'`;
}
// Age only synthetic receipts and activity. Production code takes no test date.
async function age() {
  await db.begin(async (tx) => {
    // Two disjoint ranges avoid transient key collisions on adjacent days.
    await tx`UPDATE fenasoja_ai_private.daily_deliveries SET civil_day=civil_day-10`;
    await tx`UPDATE fenasoja_ai_private.daily_deliveries SET civil_day=civil_day+9,
      presented_at=presented_at-interval '1 day', authorized_at=authorized_at-interval '1 day'`;
    await tx`UPDATE fenasoja_ai_private.daily_debut SET first_day=first_day-1`;
    await tx`UPDATE cronograma_evento_logs SET created_at=created_at-interval '1 day'`;
    await tx`UPDATE fenasoja_ai_private.audit SET created_at=created_at-interval '1 day'`;
  });
}

try {
  await seedModules(db);
  for (const [actor, persona] of personas) {
    await db`INSERT INTO fenasoja_ai_private.daily_bindings(actor,org,persona,external)
      VALUES(${id(actor)},${org},${persona},true)`;
  }
  await db`UPDATE org_members SET nome_exibicao='Fernanda Teste' WHERE user_id IN (${id(1)},${id(12)})`;
  const summit = id(207);
  await db`INSERT INTO commissions(id,org_id,nome,slug) VALUES (${summit},${org},'Soy Summit','soy-summit')`;
  await db`INSERT INTO commission_responsibles(org_id,commission_id,person_id,user_id)
    VALUES (${org},${summit},${id(334)},${id(14)})`;
  // Keep the first event independent of the time at which PostgreSQL runs the suite.
  await db`UPDATE cronograma_eventos SET start_date=start_date+3,end_date=end_date+3 WHERE start_date=${today}`;
  const [event] =
    await db`UPDATE cronograma_eventos SET title='Compromisso sigiloso'
    WHERE start_date=${tomorrow} RETURNING id`;
  await db`INSERT INTO cronograma_evento_comissoes(event_id,org_id,commission_id,commission_slug,relation_role)
    VALUES(${event.id},${org},${central},'central','principal'),
          (${event.id},${org},${summit},'soy-summit','participante')`;
  const total = async () =>
    Number((await db`SELECT count(*) n FROM cronograma_eventos`)[0].n);
  const initial = await total();
  const hello = await ask(1, { kind: "hello" });
  assert.ok(!hello.ticket && !hello.card && !hello.voice);
  assert.ok(!qa.calls.includes("fenasoja_ai_daily"));
  for (const [hour, salutation, part] of [
    ["11:59", "Bom dia", "um dia excelente e maravilhoso"],
    ["12:00", "Boa tarde", "uma tarde maravilhosa"],
    ["17:59", "Boa tarde", "uma tarde maravilhosa"],
    ["18:00", "Boa noite", "uma noite maravilhosa"],
  ]) {
    await restart();
    at(hour);
    const replies = await cohort();
    for (const [actor, persona, name, greeting] of personas) {
      const reply = replies.get(actor)!;
      const card = content(reply);
      const headline =
        persona === "leonardo"
          ? name + ", " + salutation.toLowerCase() + "!"
          : salutation +
            ", " +
            name +
            (persona === "djeison" ? ", meu grande amigo!" : "!");
      assert.equal(card.headline, headline);
      assert.match(card.spokenIntro, greeting);
      assert.equal(!!card.coffee, persona === "fernanda");
      assert.equal(card.voiceLabel, "Fenasoja AI · voz sintética");
      if (persona === "zelia") assert.ok(card.body.includes(part));
      if (persona === "fabiano")
        assert.deepEqual(
          card.sections.map((s) => s.kind),
          ["progress", "month"],
        );
      assert.ok(reply.ticket);
    }
  }
  const twin = content(await launch(12));
  assert.match(twin.headline, /Fernanda/);
  assert.ok(!twin.coffee);
  assert.doesNotMatch(twin.spokenIntro, /café|Léo/);
  await restart();
  const neutral = content(await launch(1, true));
  assert.ok(!neutral.coffee);
  assert.doesNotMatch(neutral.spokenIntro, /café|Léo/);
  await restart();
  at("10:00");
  const openings = new Map<number, Set<string>>();
  const reports: string[] = [];
  for (let day = 0; day < 7; day++) {
    if (day) await age();
    if (day === 1) {
      await db`INSERT INTO cronograma_evento_logs(event_id,entity_id,entity_type,action,previous_value,new_value,user_id)
        SELECT id,id,'event','update',to_jsonb(e)||'{"start_time":"14:00:00"}'::jsonb,to_jsonb(e),${id(1)}
        FROM cronograma_eventos e WHERE id=${event.id}`;
    }
    const replies = await cohort();
    for (const [actor] of personas) {
      const reply = replies.get(actor)!;
      const card = content(reply);
      const seen = openings.get(actor) ?? new Set<string>();
      seen.add(card.headline);
      openings.set(actor, seen);
      if (day)
        assert.doesNotMatch(
          card.spokenIntro,
          /café|versão|novidade|meu grande amigo|maravilhos/,
        );
      if (actor === 4) reports.push(card.sections[0].kind);
      if (actor === 1) {
        assert.equal(card.sections[0].kind, day === 1 ? "change" : "agenda");
        assert.equal(card.sections[0].title, "Compromisso sigiloso");
        if (day === 1) assert.match(card.sections[0].detail, /14:00.*19:00/);
        assert.deepEqual((await ask(1, open, reply.context)).destination, {
          kind: "agenda",
          event: event.id,
        });
        if (day === 0) {
          await ack(1, "presented", reply);
          const sound = await audio(1, reply);
          assert.equal(
            sound.headers.get("Content-Type"),
            "audio/pcm;rate=24000",
          );
          assert.equal(phrases.at(-1), card.spokenIntro);
          await ack(1, "audio", reply);
          await ack(1, "interrupted", reply);
          const explain = await ask(
            1,
            { kind: "daily", step: "explain" },
            reply.context,
          );
          assert.match(
            (await ask(1, say("Qual comissão?"), explain.context)).text,
            /Comissão Central/,
          );
          const next = await ask(1, say("E amanhã?"), explain.context);
          assert.ok(
            next.card?.type === "agenda" &&
              next.card.events.some((e) => e.title === "Compromisso sigiloso"),
          );
          const reading = await ask(
            1,
            { kind: "action", action: "private" },
            reply.context,
          );
          assert.match(reading.localReading!, /sigiloso/);
          assert.equal(
            (
              await send(
                { kind: "check" },
                reply.context,
                1,
                org,
                undefined,
                901,
              )
            ).status,
            409,
          );
          assert.equal(
            (await send({ kind: "check" }, reply.context, 1, other)).status,
            409,
          );
          assert.equal(
            (await send({ kind: "check" }, reply.context, 12)).status,
            409,
          );
        }
        const start = qa.calls.length;
        const silent = await ask(1, prepare, undefined, 902);
        assert.equal(silent.status, "empty");
        assert.ok(!silent.card && !silent.ticket);
        assert.ok(!qa.calls.slice(start).includes("fenasoja_ai_daily_agenda"));
      }
      if (actor === 8 && day === 0) {
        const pending = await ask(
          8,
          say("Quais estão pendentes?"),
          reply.context,
        );
        assert.match(pending.text, /Preparar o transporte/);
        assert.equal(
          (await ask(8, { kind: "action", action: "open" }, pending.context))
            .destination?.kind,
          "module",
        );
      }
    }
  }
  assert.deepEqual(reports, [
    "progress",
    "month",
    "progress",
    "month",
    "progress",
    "month",
    "progress",
  ]);
  assert.equal(await total(), initial);
  assert.ok(!qa.calls.includes("fenasoja_ai_finance"));

  await restart();
  const leases = await Promise.all(
    [901, 902].map((sid) => ask(1, prepare, undefined, sid)),
  );
  const winner = leases.findIndex((r) => r.status !== "empty");
  assert.equal(leases.filter((r) => r.status === "empty").length, 1);
  const ctx = leases[winner].context;
  const attempts = await Promise.all(
    [0, 1].map(() => ask(1, consume, ctx, 901 + winner)),
  );
  assert.equal(attempts.filter((r) => r.card?.type === "daily").length, 1);
  // Lost after consumption but before first paint. Keep the day closed.
  assert.equal((await ask(1, prepare)).status, "empty");
  assert.ok(!content(await ask(1, summary)).coffee);
  await age();
  assert.equal(content(await launch(1)).coffee, true);
  const abandoned = await ask(8, prepare);
  await ack(8, "abandon", abandoned);
  const fresh = await ask(8, prepare);
  assert.equal((await ask(8, consume, abandoned.context)).status, "expired");
  await db`UPDATE commission_responsibles SET active=false WHERE commission_id=${logistics} AND user_id=${id(8)}`;
  assert.equal((await ask(8, consume, fresh.context)).status, "expired");

  await restart();
  service.flags.soltis = true;
  service.voiceRevision = "synthetic-approved";
  await db`UPDATE fenasoja_ai_private.daily_bindings SET external=false WHERE actor=${id(4)}`;
  const privateF = await launch(4);
  assert.match(content(privateF).headline, /Fabiano/);
  assert.ok(!privateF.ticket);
  await restart();
  await db`UPDATE fenasoja_ai_private.daily_bindings SET external=true WHERE actor=${id(4)}`;
  const full = await launch(4);
  assert.equal(content(full).voiceLabel, "Voz sintética Soltis");
  assert.match(content(full).spokenIntro, /Sou tua versão/);
  assert.deepEqual((await ask(4, open, full.context)).destination?.kind, "map");
  assert.equal(
    (await ask(4, { ...open, index: 1 }, full.context)).destination?.kind,
    "agenda",
  );
  assert.equal((await audio(4, full)).status, 200);
  assert.equal(phrases.at(-1), content(full).spokenIntro);
  assert.doesNotMatch(
    phrases.join(" "),
    /\d|R\$|sigiloso|contrato|espaços|Comissão Central/,
  );
  const spoken = phrases.length;
  service.flags.soltis = false;
  service.voiceRevision = "synthetic-default";
  assert.equal((await audio(4, full)).status, 409);
  assert.equal(phrases.length, spoken);
  const generic = await ask(4, summary);
  await db`UPDATE fenasoja_ai_private.daily_bindings SET actor=${id(16)} WHERE actor=${id(4)}`;
  assert.equal((await send({ kind: "check" }, generic.context, 4)).status, 409);
  assert.equal((await audio(4, generic)).status, 409);
  const partial = await launch(16);
  assert.equal(content(partial).sections.length, 1);
  assert.equal(content(partial).sections[0].kind, "progress");
  assert.doesNotMatch(content(partial).spokenIntro, /Agenda|semana|mês/);
  await db`DELETE FROM user_capabilities WHERE user_id=${id(16)} AND capability='map.analytics.view'`;
  assert.equal((await ask(16, open, partial.context)).status, "expired");
  assert.equal((await audio(16, partial)).status, 409);
  assert.equal(phrases.length, spoken);
  assert.equal(content(await ask(16, summary)).sections[0].kind, "invite");
  assert.equal(await total(), initial);

  // Only an explicit review and confirmation in the existing wizard may write.
  const overview = await ask(1, summary);
  const draft = await ask(
    1,
    say(
      "Marca uma reunião amanhã, das três às quatro da tarde, na Casa Fenasoja.",
    ),
    overview.context,
  );
  assert.match(draft.text, /título/);
  const review = await ask(
    1,
    say("Alinhamento de infraestrutura."),
    draft.context,
  );
  assert.ok(
    review.card?.type === "draft" &&
      review.card.draft.proposalId &&
      review.status === "review",
  );
  const confirm: Command = {
    kind: "confirm",
    via: "tap",
    proposalId: review.card.draft.proposalId,
    phrase: "Pode criar.",
  };
  assert.equal(await total(), initial);
  assert.equal((await ask(1, confirm, overview.context)).status, "expired");
  assert.equal(await total(), initial);
  const created = await ask(1, confirm, review.context);
  assert.equal(created.card?.type, "receipt");
  assert.equal(await total(), initial + 1);
  service.flags.daily = false;
  assert.ok(!(await ask(7, prepare)).card);
  assert.equal(
    (await ask(1, say("O que eu tenho hoje?"))).card?.type,
    "agenda",
  );
  assert.equal(attempts.filter((r) => r.ticket).length, 1);
  for (const [actor, persona] of personas) {
    assert.equal(
      openings.get(actor)?.size,
      7,
      "abertura repetida em " + persona,
    );
  }
  console.log(
    "OK daily HTTP: 10 personas, 4 periods, 7 days, homonym, second device, contention, authorized voice, changes, destination, follow-up and confirmation",
  );
} finally {
  await qa.cleanup();
}
