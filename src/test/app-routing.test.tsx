import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({
      routeTree,
      context: { queryClient: new QueryClient() },
    });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});

describe("TanStack route paths after migration", () => {
  const router = createRouter({
    routeTree,
    context: { queryClient: new QueryClient() },
  });
  it.each([
    ["/portal", "/_internal/portal"],
    ["/cronograma-eventos", "/_internal/cronograma-eventos/"],
    [
      "/cronograma-eventos/contagem-oficial",
      "/_internal/cronograma-eventos/contagem-oficial",
    ],
    ["/mapa-comercial", "/_internal/mapa-comercial/"],
    [
      "/mapa-comercial/origem-expositores",
      "/_internal/mapa-comercial/origem-expositores",
    ],
    ["/login/mapa-comercial", "/login/$moduleSlug"],
    ["/google-calendar/callback", "/google-calendar/callback"],
    ["/eventos-restaurante-arena", "/_internal/eventos-restaurante-arena/"],
    ["/equipe-ia", "/_internal/equipe-ia/"],
    ["/__dev/comissao-agenda", "/__dev/comissao-agenda"],
    ["/__dev/soy-summit", "/__dev/soy-summit"],
    ...[
      "commercial-map-interface",
      "commercial-map-prewarm",
      "commercial-map-rendering",
      "exterior-catalog",
    ].map((name) => ["/__dev/" + name, "/_internal/__dev/" + name]),
  ])("matches %s with its intended layout", (path, id) => {
    expect(router.matchRoutes(path).at(-1)?.routeId).toBe(id);
  });
});
