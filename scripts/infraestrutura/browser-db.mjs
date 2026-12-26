import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fresh, uuid, options, unchanged } from "./local-db.mjs";
import { setup } from "./service.mjs";
const require = createRequire(import.meta.url);
export const { chromium, webkit } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
export const origin =
  "http://127.0.0.1:" + Number(process.env.INFRA_TEST_PORT || 4562);
export const folder = process.env.INFRA_EVIDENCE;
if (!folder) throw Error("INFRA_EVIDENCE required");
mkdirSync(folder, { recursive: true });
const env = readFileSync(".env", "utf8");
const host = new URL(
  env.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^"'\r\n]+)/m)[1],
).hostname;
async function localPort() {
  const check = createServer();
  await new Promise((resolve, reject) =>
    check.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const port = check.address().port;
  await new Promise((resolve) => check.close(resolve));
  return port;
}
const rest =
  "http://127.0.0.1:" +
  Number(process.env.INFRA_TEST_REST || (await localPort()));
const key = randomBytes(32).toString("hex");
function login(person) {
  const user = {
    id: uuid(person),
    role: "authenticated",
    aud: "authenticated",
    email: "p" + person + "@example.invalid",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const exp = Math.floor(Date.now() / 1000) + 7200;
  const payload = {
    role: "authenticated",
    sub: user.id,
    session_id: randomUUID(),
    aud: user.aud,
    exp,
  };
  const parts = [{ alg: "HS256", typ: "JWT" }, payload]
    .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
    .join(".");
  return {
    user,
    expires_at: exp,
    expires_in: 7200,
    token_type: "bearer",
    refresh_token: randomUUID(),
    access_token:
      parts + "." + createHmac("sha256", key).update(parts).digest("base64url"),
  };
}
export async function start(
  inventory,
  prepareFixture,
  { installPlan = true } = {},
) {
  const db = await fresh({ inventory, installPlan });
  if (prepareFixture) await prepareFixture(db);
  const config = await setup(db);
  const { grant, location } = config;
  for (const task of [
    "stock",
    "adjust",
    "technical",
    "cost",
    "safety",
    "office",
    "issue",
    "templates",
    "audit",
  ])
    await grant(1, task);
  for (let i = 1; i <= 5; i++) await location(i);
  const database = (await db`select current_database() n`)[0].n;
  const server = spawn(process.env.POSTGREST_BIN || "postgrest", [], {
    stdio: ["ignore", "ignore", "inherit"],
    env: {
      PATH: process.env.PATH,
      DYLD_LIBRARY_PATH: process.env.PQ_LIB,
      PGRST_DB_URI:
        "postgresql://postgres@/" +
        database +
        "?host=" +
        encodeURIComponent(options.host) +
        "&port=" +
        options.port,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: new URL(rest).port,
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: key,
      PGRST_DB_SCHEMAS: "public",
      PGRST_LOG_LEVEL: "error",
    },
  });
  const close = async () => {
    server.kill();
    await db.end();
  };
  for (let i = 0; i < 80; i++) {
    const ok = await fetch(rest + "/rpc/infra_public", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        p_action: "info",
        p_secret: "",
        p_data: {},
        p_key: randomUUID(),
      }),
    })
      .then((r) => r.json())
      .catch(() => null);
    if (ok?.open) break;
    if (i === 79 || server.exitCode !== null) {
      await close();
      throw Error("Local PostgREST unavailable " + JSON.stringify(ok));
    }
    await wait(100);
  }
  const snapshot = await unchanged(db);
  return { ...config, db, snapshot, close };
}
export function withPdfViewer(browser) {
  // Playwright's blanket worker block reads navigator.serviceWorker inside
  // Chrome's sandboxed PDF frame, causing a SecurityError before any app code.
  // Keep the block on the test app. The native viewer has its own local origin.
  return {
    async newContext(options) {
      const ctx = await browser.newContext({
        ...options,
        serviceWorkers: "allow",
      });
      await ctx.addInitScript((site) => {
        if (
          location.protocol !== "blob:" &&
          location.origin === site &&
          navigator.serviceWorker
        )
          navigator.serviceWorker.register = () => Promise.resolve();
      }, origin);
      return ctx;
    },
  };
}

export async function browserSession(
  browser,
  db,
  person = 0,
  viewport = { width: 375, height: 812 },
  inventory,
) {
  const ctx = await browser.newContext({
    viewport,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    deviceScaleFactor: 1,
    timezoneId: "America/Sao_Paulo",
    locale: "pt-BR",
    hasTouch: viewport.width <= 768,
  });
  const auth = person ? login(person) : null;
  const calls = [],
    errors = [],
    unexpected = [];
  const org = uuid(102);
  const tables = {
    org_members: auth
      ? await db`select m.*,jsonb_build_object('id',o.id,'nome',o.nome) organizations from org_members m join organizations o on m.org_id=o.id where m.user_id=${auth.user.id}`
      : [],
    commissions: await db`select * from commissions`,
    commission_responsibles: await db`select * from commission_responsibles`,
    commission_people: await db`select * from commission_people`,
    user_capabilities: auth
      ? await db`select capability from user_capabilities where user_id=${auth.user.id}`
      : [],
    user_roles: [],
    financial_can: false,
    ai_workers_can_access: false,
    president_map_scopes: [],
    gastro_context: null,
    "workers-routines": {
      serverNow: new Date().toISOString(),
      routines: [],
      runs: [],
      events: [],
      memories: [],
      alerts: [],
    },
    fenasoja_session_status: { remaining_ms: 3600000 },
    expire_commercial_reservations: 0,
    "commercial-sale-logo-urls": { logos: {} },
    ...(inventory || {}),
  };
  await ctx.addInitScript(
    ({ auth, host, org }) => {
      if (location.hostname !== "127.0.0.1" || !auth) return;
      localStorage.setItem(
        "sb-" + host.split(".")[0] + "-auth-token",
        JSON.stringify(auth),
      );
      localStorage.setItem(
        "fenasoja:push-prompt-dismissed:" + auth.user.id,
        "1",
      );
      if (!localStorage.getItem("fenasoja_org_id"))
        localStorage.setItem("fenasoja_org_id", org);
      localStorage.setItem("fenasoja-last-user-id", auth.user.id);
    },
    { auth, host, org },
  );
  // External integrations stay isolated. Every infra call, including reads,
  // runs through a real PostgREST process and the actual versioned functions.
  let lostResponse;
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      name = url.pathname.split("/").pop();
    if (url.origin === origin) return route.continue();
    if (url.hostname !== host) return route.abort();
    if (name.startsWith("infra_")) {
      const started = Date.now();
      const payload = req.postDataJSON();
      const headers = { "Content-Type": "application/json" };
      const bearer = req.headers().authorization;
      if (auth && bearer === "Bearer " + auth.access_token)
        headers.Authorization = bearer;
      if (name === "infra_public" && headers.Authorization)
        unexpected.push("Public request inherited portal session");
      const response = await fetch(rest + "/rpc/" + name, {
        method: "POST",
        headers,
        body: req.postData(),
      });
      const body = await response.text();
      calls.push({
        name,
        action: payload.p_action || payload.p_view,
        status: response.status,
        duration: Date.now() - started,
        bytes: body.length,
      });
      if (!response.ok)
        errors.push({
          name,
          status: response.status,
          message: JSON.parse(body).message,
        });
      if (
        process.env.INFRA_TEST_TV === "1" &&
        payload.p_view === "tv" &&
        /(contact|phone|email|cost|price|description|file_id|note|caption|reply|occupancy|supplier|invoice|details)/i.test(
          body,
        )
      )
        unexpected.push("TV received forbidden field");
      if (response.ok && lostResponse && payload.p_action === lostResponse) {
        // The transaction completed in PostgreSQL. Lose just the response leg.
        lostResponse = undefined;
        return route.abort("internetdisconnected");
      }
      return route.fulfill({
        status: response.status,
        body,
        contentType: "application/json",
      });
    }
    let json =
      url.pathname === "/auth/v1/user"
        ? auth?.user
        : url.pathname === "/auth/v1/token"
          ? auth
          : tables[name];
    if (
      name === "google-calendar-oauth" &&
      req.postDataJSON()?.action === "status"
    )
      json = { connected: false };
    if (!auth && url.pathname.startsWith("/rest/v1/"))
      unexpected.push(url.pathname);
    if (
      !json &&
      req.method() !== "GET" &&
      !url.pathname.includes("/rpc/") &&
      !url.pathname.includes("/auth/")
    )
      unexpected.push(url.pathname);
    if (json === undefined) json = [];
    if (Array.isArray(json)) {
      const n = Number(url.searchParams.get("offset") || 0),
        limit = Number(url.searchParams.get("limit") || json.length);
      json = json.slice(n, n + limit);
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(json),
    });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push({ message: e.message }));
  return {
    ctx,
    page,
    calls,
    errors,
    unexpected,
    loseNextResponse: (action) => {
      lostResponse = action;
    },
    shot: async (name) =>
      page.screenshot({
        path: folder + "/" + name + ".png",
        animations: "disabled",
      }),
  };
}
