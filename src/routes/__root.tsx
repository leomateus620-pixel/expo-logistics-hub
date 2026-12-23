import { Suspense, lazy, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  ClientOnly,
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  type ErrorComponentProps,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import appCss from "../styles.css?url";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { hasPushWorker } from "@/lib/pushWorker";
import {
  isPublicAreaPath,
  isPublicMapHost,
  isPublicMapRoot,
  isPublicParkPath,
  resolveCanonicalRedirect,
} from "@/features/commercial-map/public/publicMapHost";
import { InvalidLink, PublicMapProviders } from "@/features/commercial-map/public/PublicMapApp";
// "/" also matches the internal index. Keep its dependencies out of the public host.
const AppProviders = lazy(() => import("./-app-routes").then((app) => ({ default: app.AppProviders })));
const InfraTv = lazy(() => import("@/features/infraestrutura/TV"));
const PublicMapDirectory = lazy(() => import("@/features/commercial-map/public/PublicMapDirectory"));

const SYSTEM_TITLE = "FENASOJA 2028 | Gestão Operacional";
const SYSTEM_DESCRIPTION = "Sistema integrado de gestão operacional da FENASOJA 2028.";
const BACKEND_ORIGIN = "https://btfaumhroqtqzxomqorx.supabase.co";
const PARK_FRAME_PATH = "/comissoes/gastronomia/maquete-3d";

const bootFallbackCss = `
  html[data-app-ready] #boot-fallback{display:none!important}
  #boot-fallback [role=status]{text-align:center;color:#f9fafb;font-size:16px;line-height:1.5}
  #boot-fallback strong{display:block;font-size:clamp(26px,7vw,38px);letter-spacing:-.04em;margin:12px auto 5px}
  #boot-fallback b{font-weight:400;color:#fad954}
  #boot-fallback i{display:block;position:relative;width:64px;height:64px;margin:auto;overflow:hidden;border-radius:50%;
    background:radial-gradient(circle at 50% 48%,#ffed4a 33%,transparent 34%),linear-gradient(#28c4f4 27%,#f9a710 28% 56%,#089d55 57%)}
  #boot-fallback i:before,#boot-fallback i:after{content:"";position:absolute;left:-20%;top:20%;width:140%;height:73%;
    border-radius:50%;border-top:4px solid #031834;transform:rotate(-7deg)}
  #boot-fallback i:after{top:46%;background:repeating-radial-gradient(ellipse at 100% 100%,#089d55 3px 11px,#031834 12px 14px);transform:none}
`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0, viewport-fit=cover" },
      { name: "theme-color", content: "#031834" },
      { name: "color-scheme", content: "light dark" },
      { title: SYSTEM_TITLE },
      { name: "description", content: SYSTEM_DESCRIPTION },
      { name: "author", content: "FENASOJA" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: SYSTEM_TITLE },
      { property: "og:description", content: SYSTEM_DESCRIPTION },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: SYSTEM_TITLE },
      { name: "twitter:description", content: SYSTEM_DESCRIPTION },
    ],
    links: [
      { rel: "preconnect", href: BACKEND_ORIGIN, crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: BACKEND_ORIGIN },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundFallback,
  errorComponent: RootError,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body style={{ margin: 0, background: "#031834" }}>
        <div id="root">{children}</div>
        <div
          id="boot-fallback"
          style={{
            position: "fixed",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#031834",
            color: "#F9C121",
            fontFamily: "Inter,system-ui,-apple-system,sans-serif",
          }}
        >
          <div role="status" aria-label="Carregando FENASOJA 2028">
            <i aria-hidden="true" />
            <strong>FENASOJA <b>2028</b></strong>
            Carregando…
          </div>
          <style dangerouslySetInnerHTML={{ __html: bootFallbackCss }} />
        </div>
        <noscript>
          <div
            style={{
              position: "fixed",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#031834",
              color: "#F9FAFB",
              fontFamily: "Inter,system-ui,sans-serif",
              padding: "2rem",
              textAlign: "center",
            }}
          >
            <div>
              <h1 style={{ color: "#F9C121" }}>FENASOJA 2028</h1>
              <p>Habilite o JavaScript para acessar o sistema.</p>
            </div>
          </div>
        </noscript>
        <Scripts />
      </body>
    </html>
  );
}

// ported from main.tsx — recover once from a stale bundle after a new version is published
const RECOVERY_KEY = "fenasoja-recovery-attempted";

function safeSession(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

async function nukeCachesAndReload() {
  const session = safeSession();
  try {
    if (session?.getItem(RECOVERY_KEY)) return;
  } catch {
    /* storage unavailable */
  }
  try {
    session?.setItem(RECOVERY_KEY, "1");
  } catch {
    /* storage unavailable */
  }
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.filter((registration) => !hasPushWorker(registration))
        .map((registration) => registration.unregister()));
    }
  } catch {
    /* best effort */
  }
  window.location.reload();
}

function isChunkError(message?: string, filename?: string) {
  if (!message && !filename) return false;
  const m = (message || "").toLowerCase();
  const f = (filename || "").toLowerCase();
  if (
    m.includes("chunkloaderror") ||
    m.includes("failed to fetch dynamically imported module") ||
    m.includes("importing a module script failed") ||
    m.includes("loading chunk") ||
    m.includes("loading css chunk")
  )
    return true;
  // TDZ / init errors coming from a hashed asset bundle
  return (
    (m.includes("before initialization") || m.includes("can't access lexical declaration")) &&
    /\/assets\/.*-[a-z0-9_-]{6,}\.(js|mjs)/.test(f)
  );
}

function useStaleBundleRecovery() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const filename = event.filename || "";
      const nested: unknown = event.error;
      const nestedMessage =
        nested && typeof nested === "object" && "message" in nested ? String(nested.message) : String(nested);
      if (isChunkError(event.message, filename) || isChunkError(nestedMessage, filename)) void nukeCachesAndReload();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      const detail = reason && typeof reason === "object" ? (reason as { message?: unknown; stack?: unknown }) : null;
      const message = typeof reason === "string" ? reason : typeof detail?.message === "string" ? detail.message : undefined;
      const stack = typeof detail?.stack === "string" ? detail.stack : "";
      if (isChunkError(message, stack)) void nukeCachesAndReload();
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
}

type Entry = { kind: "redirect"; to: string } | { kind: "park-frame" } | { kind: "public" } | { kind: "system" };

/** Same decision main.tsx took once per page load: which application owns this address. */
function resolveEntry(): Entry {
  const { hostname, pathname } = window.location;
  const redirect = resolveCanonicalRedirect(window.location);
  if (redirect) return { kind: "redirect", to: redirect };
  const publicHost = isPublicMapHost(hostname) || isPublicParkPath(pathname);
  if (publicHost) return { kind: "public" };
  if (window.parent !== window && pathname === PARK_FRAME_PATH) return { kind: "park-frame" };
  return { kind: "system" };
}

/** The 3D model preview runs alone inside its frame, outside the application tree. */
function ParkFrame() {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!host) return;
    let cancelled = false;
    void import("@/features/gastronomia/mountParkFrame").then(({ mountParkFrame }) => {
      if (!cancelled) mountParkFrame(host);
    });
    return () => {
      cancelled = true;
    };
  }, [host]);
  return <div ref={setHost} style={{ position: "fixed", inset: 0 }} />;
}

function PublicMapOutlet() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (isPublicMapRoot(window.location.hostname, pathname)) return <PublicMapDirectory />;
  const known = isPublicParkPath(pathname) || isPublicAreaPath(pathname) || /^\/q\/[^/]+\/?$/.test(pathname);
  return known ? <Outlet /> : <InvalidLink />;
}

/**
 * The server sends the document head of each address (titles and link previews); the interface
 * itself is an authenticated, WebGL-heavy application rendered only in the browser.
 */
function RootComponent() {
  return (
    <ClientOnly fallback={null}>
      <Suspense fallback={null}><BrowserApplication /></Suspense>
    </ClientOnly>
  );
}

function BrowserApplication() {
  const { queryClient } = Route.useRouteContext();
  const [entry] = useState(resolveEntry);
  const path = useRouterState({ select: (state) => state.location.pathname });
  useStaleBundleRecovery();
  useLayoutEffect(() => {
    // The interface is mounted: retire the loading indicator sent with the document.
    document.documentElement.setAttribute("data-app-ready", "");
  }, []);
  useEffect(() => {
    if (entry.kind === "redirect") window.location.replace(entry.to);
  }, [entry]);

  if (entry.kind === "redirect") return null;
  if (entry.kind === "park-frame") return <ParkFrame />;
  // Public intake and the authenticated, minimal room display must not mount
  // institutional directories, workers, persisted queries or commercial prewarming.
  if (entry.kind === "system" && /^\/infra\//.test(path)) return <Outlet />;
  if (
    entry.kind === "system" &&
    /^\/comissoes\/infraestrutura\/dashboard\/tv\/?$/.test(path)
  )
    return <InfraTv />;
  if (entry.kind === "public")
    return (
      <PublicMapProviders>
        <PublicMapOutlet />
      </PublicMapProviders>
    );
  return (
    <QueryClientProvider client={queryClient}>
      <AppProviders>
        <Outlet />
      </AppProviders>
    </QueryClientProvider>
  );
}

function FallbackFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-6 text-center text-foreground">
      <div className="max-w-sm space-y-4">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        {children}
      </div>
    </main>
  );
}

function NotFoundFallback() {
  return (
    <FallbackFrame title="Página não encontrada">
      <a className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground" href="/">
        Ir para o início
      </a>
    </FallbackFrame>
  );
}

function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <FallbackFrame title="Esta página não carregou">
      <p className="text-sm text-muted-foreground">Algo deu errado ao abrir esta tela. Tente novamente.</p>
      <div className="flex justify-center gap-3">
        <button
          type="button"
          className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Tentar novamente
        </button>
        <a className="inline-flex h-11 items-center rounded-xl border border-border px-5 text-sm font-semibold" href="/">
          Ir para o início
        </a>
      </div>
    </FallbackFrame>
  );
}
