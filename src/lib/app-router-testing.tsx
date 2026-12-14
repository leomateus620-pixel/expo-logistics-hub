/** Test doubles for react-router's MemoryRouter/BrowserRouter, backed by a real TanStack router. */
import { useEffect, useState, type ReactNode } from 'react';
import {
  RouterContextProvider,
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router';
import { parsePlainSearch, stringifyPlainSearch } from './search-serialization';

/**
 * Children render synchronously inside the router context, exactly like react-router's test routers;
 * the router itself resolves its first location in the background.
 */
function TestRouter({ history, children }: { history: () => RouterHistory; children?: ReactNode }) {
  const [router] = useState(() => {
    const root = createRootRoute();
    const index = createRoute({ getParentRoute: () => root, path: '/', component: () => null });
    const splat = createRoute({ getParentRoute: () => root, path: '$', component: () => null });
    return createRouter({ routeTree: root.addChildren([index, splat]), history: history(), parseSearch: parsePlainSearch, stringifySearch: stringifyPlainSearch });
  });
  useEffect(() => {
    void router.load();
    return router.history.subscribe(() => void router.load());
  }, [router]);
  return <RouterContextProvider router={router as never}>{children}</RouterContextProvider>;
}

type InitialEntry = string | { pathname?: string; search?: string; hash?: string; state?: unknown };

const entryHref = (entry: InitialEntry) =>
  typeof entry === 'string' ? entry : (entry.pathname ?? '/') + (entry.search ?? '') + (entry.hash ?? '');

export function MemoryRouter({
  initialEntries = ['/'],
  children,
}: {
  initialEntries?: InitialEntry[];
  initialIndex?: number;
  children?: ReactNode;
}) {
  return (
    <TestRouter
      history={() => {
        const history = createMemoryHistory({ initialEntries: initialEntries.map(entryHref) });
        const last = initialEntries[initialEntries.length - 1];
        if (last && typeof last !== 'string' && last.state !== undefined) history.replace(entryHref(last), last.state as never);
        return history;
      }}
    >
      {children}
    </TestRouter>
  );
}

export function BrowserRouter({ children }: { children?: ReactNode }) {
  return <TestRouter history={() => createBrowserHistory()}>{children}</TestRouter>;
}
