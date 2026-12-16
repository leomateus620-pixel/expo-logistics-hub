const fs=require("node:fs");const path=require("node:path");const ROOT=path.resolve(__dirname,"../..");
const env = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
const projectUrl = env.match(/^VITE_SUPABASE_URL\s*=\s*["']?([^"'\r\n]+)/m)[1];
const projectHost = new URL(projectUrl).hostname;
const authKey = `sb-${projectHost.split(".")[0]}-auth-token`;
const user = {
  id: "00000000-0000-4000-8000-000000000101",
  aud: "authenticated",
  role: "authenticated",
  email: "synthetic-history-qa@example.invalid",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: "2026-01-01T00:00:00Z",
};
const org = "00000000-0000-4000-8000-000000000102";
const session = {
  access_token: `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: user.id, session_id: "00000000-0000-4000-8000-000000000103", aud: "authenticated", exp: 4102444800, role: "authenticated" })).toString("base64url")}.synthetic-browser-fixture`,
  refresh_token: "synthetic-browser-fixture",
  token_type: "bearer",
  expires_in: 315360000,
  expires_at: 4102444800,
  user,
};


exports.install = async (context, tables = {}, { network = false } = {}) => {
  const mocked = [];
  const mutations = [];
  function respond(target, method, command) {
    mocked.push({ method: method, path: target.pathname });
    const table = target.pathname.split("/").pop();
    let response = [];
    if (Object.hasOwn(tables, table) && (method === "GET" || table === "commercial_map_revision")) {
      response = tables[table];
      if (Array.isArray(response)) {
        const lot = target.searchParams.get("lot_id");
        if (table === "commercial_lot_pricing_2028" && lot?.startsWith("eq.")) {
          response = response.filter(row => row.lot_id === lot.slice(3));
        }
        const offset = Number(target.searchParams.get("offset") || 0);
        const limit = Number(target.searchParams.get("limit") || response.length);
        response = response.slice(offset, offset + limit);
        if (target.searchParams.get("select") === "id") response = response.map(({ id }) => ({ id }));
      }
      return { status: 200, json: response };
    }
    if (target.pathname.endsWith("/auth/v1/user")) response = user;
    else if (target.pathname.endsWith("/auth/v1/token")) response = session;
    else if (target.pathname.endsWith("/rpc/fenasoja_session_status")) response = { remaining_ms: 3_600_000 };
    else if (target.pathname.endsWith("/rest/v1/org_members"))
      response = [
        {
          id: "qa-member",
          org_id: org,
          role: "admin",
          nome_exibicao: "Validação local",
          cargo: "QA",
          organizations: { id: org, nome: "Fenasoja — fixture local" },
        },
      ];
    else if (target.pathname.endsWith("/rest/v1/user_roles"))
      response = [{ role: "admin" }];
    else if (target.pathname.endsWith("/rest/v1/map_projects")) response = null;
    else if (
      target.pathname.endsWith("/rest/v1/rpc/expire_commercial_reservations")
    )
      response = 0;
    else if (["financial_can", "ai_workers_can_access"].includes(table)) response = false;
    else if (target.pathname.endsWith("/rest/v1/rpc/get_lot_contract_history") && method === "POST")
      response = { saleId: null, orderId: null, saleReference: null, canUpload: false, documentsAccessible: false,
        canViewHistory: false, contracts: [], history: [] };
    else if (table === "gastro_context") response = null;
    else if (table === "commercial-sale-logo-urls") response = { logos: {} };
    else if (table === "workers-routines" && command === "snapshot") {
      response = { serverNow: new Date().toISOString(), routines: [], runs: [], events: [], memories: [], alerts: [] };
    }
    else if (["commercial_map_lot_buyers", "president_map_scopes"].includes(table)) response = [];
    else if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      mutations.push({ method: method, path: target.pathname });
      return { status: 409, json: { message: "Fixture forbids backend mutation" } };
    }
    return { status: 200, json: response };
  }

  let api;
  if (network) {
    // Overriding fetch only for the API keeps Chromium's real HTTP cache on.
    // Static files and the paginated inventory both traverse the network profile.
    const { createServer } = require("node:http");
    const { gzipSync } = require("node:zlib");
    api = createServer(async (req, res) => {
      const origin = req.headers.origin;
      if (!origin || !["127.0.0.1", "localhost"].includes(new URL(origin).hostname)) {
        res.writeHead(403).end(); return;
      }
      let body = "";
      for await (const part of req) body += part;
      const { status, json } = respond(new URL(req.url, "http://localhost"), req.method, body && JSON.parse(body).command);
      res.writeHead(status, { "Access-Control-Allow-Origin": origin, "Timing-Allow-Origin": origin,
        "Content-Type": "application/json", "Content-Encoding": "gzip", "Cache-Control": "no-store" });
      res.end(gzipSync(JSON.stringify(json)));
    });
    await new Promise(resolve => api.listen(0, "127.0.0.1", resolve));
    await context.addInitScript(({ host, port }) => {
      const fetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        if (url.hostname !== host) return fetch(input, init);
        return fetch("http://127.0.0.1:" + port + url.pathname + url.search, {
          method: init?.method || "GET", body: init?.body, signal: init?.signal, credentials: "omit",
        });
      };
    }, { host: projectHost, port: api.address().port });
  } else {
    await context.route(`https://${projectHost}/**`, route => {
      const req = route.request();
      return route.fulfill(respond(new URL(req.url()), req.method(), req.postDataJSON()?.command));
    });
  }
  await context.addInitScript(
    ({ authKey, session, org, userId }) => {
      if (!["127.0.0.1", "localhost"].includes(location.hostname)) return;
      localStorage.setItem("fenasoja:push-prompt-dismissed:" + userId, "1");
      localStorage.setItem(authKey, JSON.stringify(session));
      localStorage.setItem("fenasoja_org_id", org);
      localStorage.setItem("fenasoja-last-user-id", userId);
    },
    { authKey, session, org, userId: user.id },
  );

  return { mocked, mutations, close: () => api?.close() };
};

exports.installLoopbackSession = async (context, origin) => {
  if (!['127.0.0.1', 'localhost'].includes(new URL(origin).hostname)) throw Error('Synthetic session requires a loopback preview');
  return exports.install(context);
};
