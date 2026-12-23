import assert from "node:assert/strict";
import { hash } from "./service.mjs";

// Expire just the active short session in the disposable database after the
// file has arrived. All requests still reach the real gateway via PostgREST.
export async function testRenewal(db, client, action, submit) {
  const { page, calls, errors } = client;
  const keys = [];
  const path = "**/rpc/infra_public";
  const observed = async (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      if (body.p_action === action) {
        keys.push(body.p_key);
        if (keys.length === 1) {
          const expired = await db`update infra.link_sessions
            set expires_at=now()-interval '1 second'
            where fingerprint=decode(${hash(body.p_secret)},'hex')
            returning 1`;
          assert.equal(expired.length, 1);
        }
      }
    }
    await route.fallback();
  };
  const start = calls.length;
  const offset = errors.length;
  await page.route(path, observed);
  const renew = page.getByRole("button", {
    name: "Revalidar acesso",
    exact: true,
  });
  await submit.click();
  await renew.waitFor();
  assert.deepEqual(errors.splice(offset), [
    {
      name: "infra_public",
      status: 400,
      message: "Acesso privado indisponível.",
    },
  ]);
  assert.equal(keys.length, 1);
  await client.shot(action + "-expirado");
  // Losing the response to the first exchange must keep the form suspended.
  client.loseNextResponse("exchange");
  await renew.click();
  await page.getByText(/Sem comunicação com o servidor/).waitFor();
  assert.equal(await submit.isVisible(), false);
  await renew.click();
  await submit.waitFor();
  await page.getByText(/Acesso revalidado/).waitFor();
  assert.equal(keys.length, 1, "Revalidation must not submit automatically");
  assert.equal(await page.locator("[name=confirmed]").isChecked(), false);
  assert.equal(
    await page.locator("[type=file]").evaluate((el) => el.files.length),
    1,
  );
  await client.shot(action + "-revalidado");
  return async () => {
    await page.unroute(path, observed);
    assert.equal(keys.length, 2);
    assert(
      keys[0] && keys[0] === keys[1],
      "A renewed session must reuse its command key",
    );
    const callsSince = calls.slice(start);
    assert.equal(
      callsSince.filter((x) => x.action === "public_file").length,
      1,
    );
    assert.deepEqual(
      callsSince.filter((x) => x.action === action).map((x) => x.status),
      [400, 200],
    );
    assert.equal(
      callsSince.filter((x) => x.action.endsWith("_form")).length,
      1,
    );
  };
}
