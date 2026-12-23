import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const app = await start();
const browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const input = (p, k) =>
  p.locator(':is(input,textarea,select)[name="' + k + '"]');
const sessions = [];
try {
  const mobile = await browserSession(browser, app.db),
    desk = await browserSession(browser, app.db, 1, {
      width: 1366,
      height: 800,
    }),
    worker = await browserSession(browser, app.db, 2);
  sessions.push(mobile, desk, worker);
  const u = mobile.page,
    p = desk.page,
    w = worker.page;
  await Promise.all([
    u.goto(origin + "/infra/solicitar"),
    p.goto(root),
    w.goto(root + "/dashboard"),
  ]);
  await button(u, "Ligação de energia").waitFor();
  await mobile.shot("solicitar");
  await button(u, "Ligação de energia").click();
  await button(u, "Continuar").click();
  await input(u, "location_hint").fill("TESTE-1");
  await input(u, "ready").check();
  await input(u, "clear").check();
  await button(u, "Continuar").click();
  const contact = {
    company: "Ensaio de montagem",
    contact: "Pessoa de teste",
    email: "teste@example.invalid",
    phone: "55999999999",
    description: "Entrada pela lateral",
  };
  for (const [k, v] of Object.entries(contact)) await input(u, k).fill(v);
  await button(u, "Continuar").click();
  await button(u, "Confirmar e enviar").click();
  await u.getByText("Pedido recebido", { exact: true }).waitFor();
  const ticket = (await app.db`select * from infra.requests`)[0];
  assert(ticket);
  console.log("open", ticket.protocol);
  await u.getByRole("link", { name: "Acompanhar atendimento" }).click();
  await u.getByText(ticket.protocol, { exact: true }).waitFor();
  assert.equal(new URL(u.url()).hash, "");
  // A nova solicitação ainda não está pronta para despacho. Abrir a coorte
  // de triagem da central para localizar o protocolo e validar a repetição.
  await p.getByRole("link", { name: /Em triagem\s*1/ }).click();
  await p.getByText(ticket.protocol, { exact: false }).first().waitFor();
  await desk.shot("central");
  await button(p, "Nova demanda").click();
  const dialog = p.getByRole("dialog");
  await input(dialog, "service").selectOption("energy");
  await input(dialog, "location_id").selectOption({
    label: "TESTE-1 · Ponto 1",
  });
  await input(dialog, "ready").check();
  await input(dialog, "clear").check();
  for (const [k, v] of Object.entries(contact)) await input(dialog, k).fill(v);
  await button(p, "Registrar e conferir duplicidade").click();
  await button(p, "Colocar na fila").waitFor();
  await p.reload();
  await p.getByText(/contato adicional/).waitFor();
  await button(p, "Colocar na fila").click();
  await dialog.getByRole("checkbox").check();
  await button(dialog, "Colocar na fila").click();
  async function dispatch() {
    await button(p, "Despachar equipe").click();
    await input(dialog, "shift_id").selectOption({ index: 1 });
    await button(dialog, "Confirmar despacho").click();
    await button(p, "Registrar chegada").waitFor();
  }
  await dispatch();
  await w.getByRole("link", { name: "Registrar visita" }).waitFor();
  await worker.shot("campo");
  async function arrive() {
    if ((await w.getByRole("link", { name: "Registrar visita" }).count()) === 0)
      await w.goto(root + "/dashboard");
    await w.getByRole("link", { name: "Registrar visita" }).click();
    await button(w, "Registrar chegada").click();
    await button(w, "Registrar visita").click();
  }
  await arrive();
  const sheet = w.getByRole("dialog");
  const exhibitor = button(sheet, "Aguardando expositor"),
    cause = input(sheet, "cause"),
    reply = input(sheet, "reply"),
    reviewed = input(sheet, "confirmed");
  const accessReply =
    "Um caminhão bloqueava a entrada lateral. Quando a passagem estiver livre, toque em “Já está pronto” para voltar à fila.";
  await exhibitor.click();
  await cause.selectOption("access");
  await reply.fill("O acesso lateral está bloqueado.");
  await reviewed.check();
  await exhibitor.click();
  assert.equal(await cause.inputValue(), "access");
  assert.equal(await reply.inputValue(), "O acesso lateral está bloqueado.");
  assert(await reviewed.isChecked());
  await reply.fill(accessReply);
  assert(!(await reviewed.isChecked()));
  await reviewed.check();
  await cause.selectOption("cabling");
  assert(!(await reviewed.isChecked()));
  assert.match(await reply.inputValue(), /cabeamento/);
  await reply.fill("Confira o cabeamento do estande.");
  await reviewed.check();
  await button(sheet, "Serviço concluído").click();
  assert(!(await reviewed.isChecked()));
  assert.match(await reply.inputValue(), /Ligação concluída/);
  await exhibitor.click();
  assert.equal(await cause.inputValue(), "cabling");
  assert.equal(await reply.inputValue(), "Confira o cabeamento do estande.");
  await cause.selectOption("access");
  assert.equal(await reply.inputValue(), accessReply);
  await reviewed.check();
  await sheet
    .locator("input[type=file]")
    .setInputFiles("docs/infraestrutura-2028/antes/pavilhoes.jpg");
  assert(!(await reviewed.isChecked()));
  await reviewed.check();
  const heading = sheet.getByRole("heading", { name: /Registrar visita/ });
  const identity = await heading.innerText();
  assert(identity.includes(ticket.protocol));
  assert(identity.includes("Ponto 1"));
  assert(
    await heading.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight;
    }),
  );
  await worker.shot("visita");
  await button(sheet, "Confirmar visita").click();
  await p.getByText("Aguardando expositor", { exact: true }).first().waitFor();
  await button(u, "Atualizar").click();
  await button(u, "Já está pronto").waitFor();
  await u.getByText(accessReply, { exact: true }).waitFor();
  console.log("PASS reviewed reply preserved by outcome and cause");
  await mobile.shot("impedimento");
  await u.getByRole("checkbox").check();
  await button(u, "Já está pronto").click();
  await dispatch();
  await w.goto(root + "/dashboard");
  await arrive();
  assert(!(await reviewed.isChecked()));
  assert.match(await reply.inputValue(), /Ligação concluída/);
  await input(sheet, "no_photo_reason").fill("Ensaio sem imagem final");
  await input(sheet, "confirmed").check();
  await button(sheet, "Confirmar visita").click();
  await p.getByText("Concluída", { exact: true }).first().waitFor();
  await button(u, "Atualizar").click();
  await u.getByText("Concluída", { exact: true }).waitFor();
  await mobile.shot("conclusao");
  await p.reload();
  await p.getByText(/Visitas · 2/).waitFor();
  await desk.shot("pedido");
  await p.goto(root + "/anexos");
  await button(p, "Abrir").first().click();
  await dialog.locator("img").waitFor();
  await desk.shot("galeria");
  const result = (
    await app.db`select count(distinct req.id)::int requests,count(distinct v.id)::int visits,count(distinct v.id) filter(where v.outcome='done')::int completed,count(distinct k.id)::int contacts,count(distinct f.id)::int files from infra.requests req join infra.visits v on v.request_id=req.id join infra.contacts k on k.request_id=req.id left join infra.files f on f.visit_id=v.id`
  )[0];
  assert.deepEqual(
    { ...result },
    { requests: 1, visits: 2, completed: 1, contacts: 2, files: 1 },
  );
  for (const session of sessions) {
    assert.deepEqual(session.errors, []);
    assert.deepEqual(session.unexpected, []);
  }
  await app.snapshot();
  console.log("Browser PASS", result);
  await writeFile(
    folder + "/journey.json",
    JSON.stringify(
      {
        result,
        replyReview: {
          repeatedChoicePreserved: true,
          separateDrafts: true,
          editsRequireNewReview: true,
          requesterReceivedReviewedText: true,
        },
        sessions: sessions.map(({ calls, errors, unexpected }) => ({
          calls,
          errors,
          unexpected,
        })),
      },
      null,
      2,
    ),
  );
} catch (e) {
  for (const [i, s] of sessions.entries()) {
    console.log(
      "session",
      i,
      new URL(s.page.url()).pathname,
      (await s.page.locator("body").innerText()).slice(-800),
      s.errors.slice(-3),
      s.calls.slice(-2),
    );
    await s.shot("failure-" + i);
  }
  throw e;
} finally {
  await browser.close();
  await app.close();
}
