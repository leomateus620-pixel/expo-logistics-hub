import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { parsePlainSearch, stringifyPlainSearch } from "./lib/search-serialization";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: 1000 * 60 * 60 * 24,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Query strings stay plain (`?campanha=2028`), as every existing link and reader expects.
    parseSearch: parsePlainSearch,
    stringifySearch: stringifyPlainSearch,
    // The interface manages its own scroll positions (as it did before); the router never resets them.
    scrollRestoration: false,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
