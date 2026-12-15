// Called only by real-http.mts, with tokens issued by disposable local Auth.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { org, other } from "./seed.mjs";
import {
  responseSchema,
  type Command,
} from "../../supabase/functions/_shared/fenasoja-ai/contract.ts";

export async function verifyDelivery(
  first: string,
  second: string,
  volunteer: string,
) {
  const endpoint = "http://127.0.0.1:55312/rpc/fenasoja_ai_daily";
  const rpc = async (
    token: string,
    mode: string,
    params: Record<string, unknown>,
    expected = 200,
  ) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ _org: org, _mode: mode, ...params }),
    });
    assert.equal(response.status, expected);
    return response.json();
  };
  assert.ok(first !== second);
  await rpc(first, "manual", { _org: other }, 403);
  await rpc(first, "manual", { _actor: randomUUID() }, 404);
  await rpc(first, "manual", { _date: "2026-12-15" }, 404);
  const logins = [first, second];
  const attempts = logins.map(() => ({ _attempt: randomUUID() }));
  const pair = await Promise.all(
    logins.map((token, i) => rpc(token, "reserve", attempts[i])),
  );
  assert.equal(pair.filter((r) => r.ok).length, 1);
  const index = pair.findIndex((r) => r.ok);
  const token = logins[index];
  const receipt = { ...attempts[index], _lease: pair[index].lease };
  const consume = { ...receipt, _theme: "agenda", _variant: 1 };
  assert.deepEqual(await rpc(token, "reserve", attempts[index]), pair[index]);
  assert.deepEqual(await rpc(logins[1 - index], "consume", consume), {
    ok: false,
  });
  assert.deepEqual(await rpc(volunteer, "consume", consume), { ok: false });
  const grants = await Promise.all([
    rpc(token, "consume", consume),
    rpc(token, "consume", consume),
  ]);
  assert.equal(grants.filter((r) => r.ok).length, 1);
  assert.deepEqual(await rpc(token, "presented", receipt), { ok: true });
  assert.deepEqual(await rpc(token, "check", receipt), pair[index]);
  assert.deepEqual(
    await rpc(logins[1 - index], "reserve", { _attempt: randomUUID() }),
    { ok: false },
  );
  const manual = await rpc(logins[1 - index], "manual", {});
  assert.ok(manual.ok && !manual.first && !manual.lease);
  console.log(
    "OK • dois logins da mesma conta, uma recepção, acesso manual revalidado.",
  );
}

type Daily = Extract<Command, { kind: "daily" }>;
type Send = (
  token: string,
  command: Command,
  context?: string,
) => Promise<{ status: number; text: string }>;

export async function verifyDailyEdge(
  send: Send,
  first: string,
  second: string,
) {
  const request = async (
    token: string,
    step: Daily["step"],
    context?: string,
  ) => {
    const r = await send(token, { kind: "daily", step }, context);
    assert.equal(r.status, 200);
    return responseSchema.parse(JSON.parse(r.text));
  };
  const sessions = [first, second];
  const pair = await Promise.all(
    sessions.map((token) => request(token, "prepare")),
  );
  assert.equal(pair.filter((r) => r.status === "answered").length, 1);
  assert.equal(pair.filter((r) => r.status === "empty").length, 1);
  for (const r of pair) {
    assert.ok(!("ticket" in r) && !r.card);
    assert.doesNotMatch(r.text, /café|Compromisso QA/);
  }
  const index = pair.findIndex((r) => r.status === "answered");
  const token = sessions[index],
    otherLogin = sessions[1 - index];
  const pending = pair[index].context;
  assert.ok(pending);
  assert.equal(
    (await request(otherLogin, "consume", pending)).status,
    "expired",
  );
  const attempts = await Promise.all([
    request(token, "consume", pending),
    request(token, "consume", pending),
  ]);
  assert.equal(attempts.filter((r) => r.status === "expired").length, 1);
  const greeting = attempts.find((r) => r.status === "answered");
  assert.ok(greeting?.card?.type === "daily" && greeting.context);
  assert.ok(greeting.card.coffee && !("ticket" in greeting));
  assert.match(greeting.card.headline, /Fer!/);
  assert.doesNotMatch(greeting.text, /Compromisso QA/);
  const section = greeting.card.sections[0];
  assert.equal(section.kind, "agenda");
  assert.match(section.title, /^Compromisso QA/);
  assert.equal(section.action, "Ver compromisso");
  const context = greeting.context;
  for (const step of ["presented", "presented"] as const) {
    assert.equal(
      (await send(token, { kind: "daily", step }, context)).status,
      204,
    );
  }
  assert.equal((await send(token, { kind: "check" }, context)).status, 204);
  assert.equal((await request(otherLogin, "prepare")).status, "empty");
  const manual = await request(otherLogin, "summary");
  assert.ok(manual.card?.type === "daily" && !manual.card.coffee);
  const open = await request(token, "open", context);
  assert.ok(open.destination?.kind === "agenda" && open.destination.event);
  console.log(
    "OK • recepção pela Edge, uma estreia, segundo acesso silencioso e abertura da Agenda.",
  );
  return {
    title: section.title,
    event: open.destination.event,
    token,
    context,
  };
}

// Fresh, independent local identities. Exclude login, fixture setup and paint.
export async function measureDailyEdge(
  send: Send,
  account: (index: number) => Promise<string>,
  rpcCalls: () => number,
) {
  const samples = [];
  for (let n = 0; n < 20; n++) {
    const token = await account(n);
    const initial = rpcCalls();
    const t0 = performance.now();
    const pending = await send(token, { kind: "daily", step: "prepare" });
    const reservation = responseSchema.parse(JSON.parse(pending.text));
    const prepared = performance.now();
    assert.equal(pending.status, 200);
    assert.ok(reservation.context);
    const consumed = await send(
      token,
      { kind: "daily", step: "consume" },
      reservation.context,
    );
    const result = responseSchema.parse(JSON.parse(consumed.text));
    const available = performance.now();
    const queries = rpcCalls() - initial;
    assert.equal(consumed.status, 200);
    assert.ok(
      result.context &&
        result.card?.type === "daily" &&
        result.card.sections[0].kind === "agenda",
    );
    assert.ok(!("ticket" in result));
    const ack = await send(
      token,
      { kind: "daily", step: "presented" },
      result.context,
    );
    assert.equal(ack.status, 204);
    const acknowledged = performance.now();
    const reentry = rpcCalls();
    const next = await send(token, { kind: "daily", step: "prepare" });
    assert.equal(responseSchema.parse(JSON.parse(next.text)).status, "empty");
    samples.push({
      prepareMs: prepared - t0,
      consumeMs: available - prepared,
      toCardMs: available - t0,
      ackMs: acknowledged - available,
      reentryMs: performance.now() - acknowledged,
      rpcToCard: queries,
      rpcAck: reentry - initial - queries,
      rpcReentry: rpcCalls() - reentry,
    });
  }
  const stats = Object.fromEntries(
    Object.keys(samples[0]).map((key) => {
      const data = samples
        .map((s) => s[key as keyof typeof s])
        .sort((a, b) => a - b);
      return [
        key,
        [0.5, 0.95].map((p) =>
          Number(data[Math.ceil(data.length * p) - 1].toFixed(1)),
        ),
      ];
    }),
  );
  console.log("P50/P95 • 20 recepções em loopback", JSON.stringify(stats));
}
