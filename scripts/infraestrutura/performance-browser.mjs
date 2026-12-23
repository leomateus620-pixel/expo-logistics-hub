// Playwright routing disables the HTTP cache. Keep browserSession's login,
// projections and real PostgREST transport, but expose them on loopback HTTP.
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { browserSession, origin, chromium, webkit } from "./browser-db.mjs";

const { devices } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const backend = new URL(
  readFileSync(".env", "utf8").match(
    /^VITE_SUPABASE_URL\s*=\s*["']?([^"'\r\n]+)/m,
  )[1],
).origin;
export const profiles = {
  desktop: { width: 1366, height: 768, cpu: 1, dpr: 1 },
  iphone: {
    width: 375,
    height: 812,
    cpu: 1,
    dpr: 3,
    device: "iPhone 13",
    webkit: true,
  },
  android: { width: 360, height: 800, cpu: 4, dpr: 2.75, device: "Pixel 5" },
  iphone390: {
    width: 390,
    height: 844,
    cpu: 1,
    dpr: 3,
    device: "iPhone 13",
    webkit: true,
  },
  tablet: {
    width: 768,
    height: 1024,
    cpu: 1,
    dpr: 2,
    device: "iPad Mini",
    webkit: true,
  },
  tv: { width: 1920, height: 1080, cpu: 1, dpr: 1 },
};
export const launch = (p) =>
  p.webkit ? webkit.launch() : chromium.launch({ channel: "chrome" });
export const routes = {
  painel: "/comissoes/infraestrutura/dashboard?edicao=2028",
  fila: "/comissoes/infraestrutura/demandas?edicao=2028",
  formulario: "/infra/solicitar",
  gestao: "/mapa-comercial",
  infra: "/comissoes/infraestrutura/mapa-da-infraestrutura?edicao=2028",
};
const prefix = "/__infra_test_api";
function bridge(portal, preview) {
  const counts = { js: 0, jsBytes: 0, scene: [], api: [], failures: 0 };
  const server = createServer(async (req, res) => {
    const local = "http://127.0.0.1:" + server.address().port;
    if (req.headers.host !== new URL(local).host || !req.url.startsWith("/"))
      return res.writeHead(403).end();
    const path = req.url.split("?")[0];
    try {
      if (path.startsWith(prefix + "/")) {
        if (
          req.headers["sec-fetch-site"] === "cross-site" ||
          (req.headers.origin && req.headers.origin !== local)
        )
          return res.writeHead(403).end();
        let body = "";
        for await (const part of req) body += part;
        const payload = body ? JSON.parse(body) : {};
        const input = {
          url: () => backend + req.url.slice(prefix.length),
          method: () => req.method,
          postData: () => body,
          postDataJSON: () => payload,
          headers: () => req.headers,
        };
        const name =
          payload.p_view ?? payload.p_action ?? path.split("/").at(-1);
        const started = performance.now();
        const respond = ({ status = 200, body, contentType }) => {
          counts.api.push({
            name,
            status,
            ms: Math.round(performance.now() - started),
            bytes: Buffer.byteLength(body),
          });
          res
            .writeHead(status, {
              "Content-Type": contentType,
              "Cache-Control": "no-store",
            })
            .end(body);
        };
        if (name === "park" && portal.failPark) {
          portal.failPark = false;
          return respond({
            status: 503,
            body: '{"code":"503","message":"Indisponibilidade simulada"}',
            contentType: "application/json",
          });
        }
        return await portal.route({
          request: () => input,
          abort: () => res.writeHead(403).end(),
          fulfill: respond,
        });
      }
      if (!["GET", "HEAD"].includes(req.method))
        return res.writeHead(403).end();
      const upstream = request(
        preview + req.url,
        {
          method: req.method,
          headers: { ...req.headers, host: new URL(preview).host },
        },
        (reply) => {
          const headers = { ...reply.headers };
          // The deployment's .output/public/_headers applies this rule to /assets/*.
          if (path.startsWith("/assets/") && reply.statusCode === 200)
            headers["cache-control"] = "public, max-age=31536000, immutable";
          if (headers["content-type"]?.includes("text/html")) {
            headers["content-security-policy"] =
              "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; object-src 'none'";
          }
          if (path.endsWith(".js") && reply.statusCode === 200) {
            counts.js++;
            if (
              /\/(CommercialMapCanvas|Park-|ParkScene-|DashboardParkScene-|NavigationMap3D-|three\.module|react-three-fiber)/i.test(
                path,
              )
            )
              counts.scene.push(path.split("/").at(-1));
            reply.on("data", (buf) => (counts.jsBytes += buf.length));
          }
          res.writeHead(reply.statusCode, headers);
          reply.pipe(res);
        },
      );
      upstream.on("error", () => {
        counts.failures++;
        res.writeHead(502).end();
      });
      upstream.end();
    } catch {
      counts.failures++;
      res.writeHead(500).end();
    }
  });
  return { server, counts };
}

export async function session(browser, p, app, scenario, inventory = {}, port) {
  const portal = {};
  if (port !== undefined)
    assert(Number.isInteger(port) && port > 0 && port < 65536);
  const { server, counts } = bridge(
    portal,
    port === undefined ? origin : "http://127.0.0.1:" + port,
  );
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(0, "127.0.0.1", ok),
  );
  const base = "http://127.0.0.1:" + server.address().port;
  const viewport = { width: p.width, height: p.height };
  const close = async () => {
    await portal.ctx?.close();
    server.closeAllConnections();
    await new Promise((ok) => server.close(ok));
  };
  try {
    const transport = {
      newContext: async (options) => {
        const ctx = (portal.ctx = await browser.newContext({
          ...options,
          viewport,
          isMobile: !!p.device,
          hasTouch: !!p.device,
          deviceScaleFactor: p.dpr,
          userAgent: p.device ? devices[p.device].userAgent : undefined,
          reducedMotion: "no-preference",
        }));
        await ctx.addInitScript(
          ({ backend, prefix, base }) => {
            if (location.origin !== base) return;
            const original = window.fetch.bind(window);
            window.fetch = async (input, init) => {
              const req = new Request(input, init);
              const url = new URL(req.url);
              if (url.origin !== backend) return original(req);
              const headers = new Headers(req.headers);
              headers.delete("apikey");
              const body = ["GET", "HEAD"].includes(req.method)
                ? undefined
                : await req.text();
              return original(prefix + url.pathname + url.search, {
                method: req.method,
                headers,
                body,
                signal: req.signal,
              });
            };
            performance.setResourceTimingBufferSize(10000);
            localStorage.setItem("commercial-map:appearance", "warm-natural");
          },
          { backend, prefix, base },
        );
        return {
          route: async (_, handler) => {
            portal.route = handler;
          },
          addInitScript: ctx.addInitScript.bind(ctx),
          newPage: ctx.newPage.bind(ctx),
        };
      },
    };
    const user = await browserSession(
      transport,
      app.db,
      scenario === "formulario" ? 0 : 1,
      viewport,
      scenario === "gestao" ? inventory : undefined,
    );
    const { page } = user;
    const cdp = p.webkit ? null : await portal.ctx.newCDPSession(page);
    if (p.cpu > 1)
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
    assert(portal.route);
    if (process.env.INFRA_PERF_DEBUG) {
      page.on("pageerror", (error) =>
        console.error(error.message.slice(0, 150)),
      );
      page.on("console", (msg) => {
        if (msg.type() === "error") console.error(msg.text().slice(0, 150));
      });
    }
    return { ...user, ctx: portal.ctx, counts, close, base, cdp, portal };
  } catch (error) {
    await close();
    throw error;
  }
}
