/**
 * App routing surface. Re-exports the @/lib/app-router compatible API implemented over
 * TanStack Router (router-compat) and adds descendant <Routes>/<Route> matching for
 * sections that resolve their own relative paths below a splat route.
 */
import {
  Children,
  Fragment,
  createContext,
  isValidElement,
  useContext,
  useMemo,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Link as CompatLink,
  NavLink as CompatNavLink,
  useLocation as useCompatLocation,
  useNavigate as useCompatNavigate,
  useSearchParams as useCompatSearchParams,
  type LinkProps as CompatLinkProps,
  type NavLinkProps as CompatNavLinkProps,
  type NavigateFunction as CompatNavigateFunction,
} from './router-compat';
import { forwardRef, useCallback, useEffect, useRef } from 'react';
import { useRouterState } from '@tanstack/react-router';

export { Outlet } from './router-compat';

/** react-router options; scroll position is never reset on navigation, as before. */
export type NavigateOptions = { replace?: boolean; state?: unknown; preventScrollReset?: boolean };

export type AppLocation = {
  pathname: string;
  search: string;
  hash: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- same contract as react-router's Location.state
  state: any;
  key: string;
};

export function useLocation(): AppLocation {
  return useCompatLocation();
}

export type To = string | { pathname?: string; search?: string; hash?: string };

function toHref(to: To, current: string): string {
  if (typeof to === 'string') return to;
  const search = to.search ? (to.search.startsWith('?') ? to.search : '?' + to.search) : '';
  const hash = to.hash ? (to.hash.startsWith('#') ? to.hash : '#' + to.hash) : '';
  return (to.pathname ?? current) + search + hash;
}

type Params = Record<string, string | undefined>;
type RouteScope = { base: string; params: Params };
const RouteScopeContext = createContext<RouteScope>({ base: '', params: {} });

const trim = (path: string) => path.replace(/\/+$/, '');

/** Resolves a react-router relative target ("section", "../x") against the enclosing route base. */
function resolveTarget(target: string, base: string): string {
  if (!target || target.startsWith('/') || target.startsWith('?') || target.startsWith('#')) return target;
  const match = /^([^?#]*)(.*)$/.exec(target);
  const path = match?.[1] ?? target;
  const suffix = match?.[2] ?? '';
  const segments = trim(base).split('/').filter(Boolean);
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') segments.pop();
    else segments.push(part);
  }
  return '/' + segments.join('/') + suffix;
}

export type NavigateFunction = {
  (to: To | number, options?: NavigateOptions): void;
  (delta: number): void;
};

export function useNavigate(): NavigateFunction {
  const navigate: CompatNavigateFunction = useCompatNavigate();
  const { base } = useContext(RouteScopeContext);
  const { pathname } = useLocation();
  return useMemo(
    () =>
      ((to: To | number, options?: NavigateOptions) => {
        if (typeof to === 'number') return navigate(to);
        return navigate(resolveTarget(toHref(to, pathname), base), {
          ...(options?.replace !== undefined ? { replace: options.replace } : {}),
          ...(options?.state !== undefined ? { state: options.state } : {}),
        });
      }) as NavigateFunction,
    [navigate, base, pathname],
  );
}

/** Redirects once per target, like react-router's Navigate (state identity never re-triggers it). */
export function Navigate({ to, replace, state }: { to: To; replace?: boolean; state?: unknown }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const href = toHref(to, pathname);
  const issued = useRef<string | null>(null);
  const options = useRef({ replace, state });
  options.current = { replace, state };
  useEffect(() => {
    if (issued.current === href) return;
    issued.current = href;
    navigate(href, {
      ...(options.current.replace !== undefined ? { replace: options.current.replace } : {}),
      ...(options.current.state !== undefined ? { state: options.current.state } : {}),
    });
  }, [href, navigate]);
  return null;
}

/** Params of the matched file route merged with those of enclosing descendant routes. */
export function useParams<T extends Params = Params>(): T {
  // Read from the router state rather than a match context, so it also works outside <Matches>.
  const routed = useRouterState({ select: (state) => state.matches[state.matches.length - 1]?.params as Params | undefined });
  const { params } = useContext(RouteScopeContext);
  return useMemo(() => {
    const merged: Params = { ...routed, ...params };
    if (merged['*'] === undefined && typeof merged['_splat'] === 'string') merged['*'] = merged['_splat'];
    return merged as T;
  }, [routed, params]);
}

/** Declares the URL prefix already consumed by the file route that renders descendant routes. */
export function RouteBase({ base, children }: { base: string; children: ReactNode }) {
  const parent = useContext(RouteScopeContext);
  const value = useMemo(() => ({ base: trim(base), params: parent.params }), [base, parent.params]);
  return <RouteScopeContext.Provider value={value}>{children}</RouteScopeContext.Provider>;
}

export type RouteProps = { path?: string; index?: boolean; element?: ReactNode; caseSensitive?: boolean };

/** Declarative entry read by <Routes>; never rendered on its own. */
export function Route(_props: RouteProps): ReactElement | null {
  return null;
}

function collect(children: ReactNode, into: RouteProps[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) collect((child.props as { children?: ReactNode }).children, into);
    else if (child.type === Route) into.push(child.props as RouteProps);
  });
}

const escape = (segment: string) => segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Same ranking as react-router: static segments beat params, params beat splats. */
function score(route: RouteProps): number {
  const segments = (route.path ?? '').split('/').filter(Boolean);
  let total = segments.length;
  if (segments.includes('*')) total -= 2;
  if (route.index) total += 2;
  for (const segment of segments) {
    if (segment === '*') continue;
    total += segment.startsWith(':') ? 3 : 10;
  }
  return total;
}

function match(route: RouteProps, rest: string): { params: Params; consumed: string } | null {
  if (route.index) return rest === '' ? { params: {}, consumed: '' } : null;
  const raw = route.path ?? '';
  const splat = raw === '*' || raw.endsWith('/*');
  const segments = raw.replace(/\/?\*$/, '').split('/').filter(Boolean);
  const names: string[] = [];
  const pattern = segments
    .map((segment) => {
      if (segment.startsWith(':')) {
        names.push(segment.slice(1));
        return '/([^/]+)';
      }
      return '/' + escape(segment);
    })
    .join('');
  const expression = new RegExp('^(' + pattern + ')' + (splat ? '(?:/(.*))?$' : '/?$'), route.caseSensitive ? '' : 'i');
  const result = expression.exec(rest);
  if (!result) return null;
  const params: Params = {};
  names.forEach((name, index) => {
    const value = result[index + 2];
    if (value === undefined) return;
    try {
      params[name] = decodeURIComponent(value);
    } catch {
      params[name] = value;
    }
  });
  if (splat) params['*'] = result[names.length + 2] ?? '';
  return { params, consumed: result[1] ?? '' };
}

/** Renders the best matching <Route> for the path left below the enclosing route base. */
export function Routes({ children }: { children?: ReactNode }) {
  const { pathname } = useLocation();
  const scope = useContext(RouteScopeContext);
  const base = scope.base;
  const current = trim(pathname);
  const inside = current.toLowerCase() === base.toLowerCase() || current.toLowerCase().startsWith(base.toLowerCase() + '/');
  const rest = inside ? current.slice(base.length) : null;

  const routes: RouteProps[] = [];
  collect(children, routes);
  const ranked = routes
    .map((route, index) => ({ route, index, rank: score(route) }))
    .sort((a, b) => b.rank - a.rank || a.index - b.index);

  let chosen: { route: RouteProps; params: Params; consumed: string } | null = null;
  if (rest !== null) {
    for (const { route } of ranked) {
      const found = match(route, rest);
      if (found) {
        chosen = { route, ...found };
        break;
      }
    }
  }
  const nextBase = chosen ? base + chosen.consumed : base;
  const chosenParams = chosen?.params;
  const value = useMemo<RouteScope>(
    () => ({ base: nextBase, params: { ...scope.params, ...chosenParams } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nextBase, scope.params, JSON.stringify(chosenParams ?? null)],
  );
  if (!chosen) return null;
  return <RouteScopeContext.Provider value={value}>{chosen.route.element ?? null}</RouteScopeContext.Provider>;
}

/** react-router's useMatch for a pattern relative to the site root. */
export function useMatch(pattern: string): { params: Params; pathname: string } | null {
  const { pathname } = useLocation();
  return useMemo(() => {
    const found = match({ path: pattern }, trim(pathname));
    return found ? { params: found.params, pathname } : null;
  }, [pattern, pathname]);
}

export type LinkProps = Omit<CompatLinkProps, 'to' | 'state'> & { to: To; state?: unknown };

/** Link accepting react-router targets: strings, relative paths and { pathname, search, hash }. */
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, state, ...rest }, ref) {
  const { base } = useContext(RouteScopeContext);
  const { pathname } = useLocation();
  return (
    <CompatLink ref={ref} to={resolveTarget(toHref(to, pathname), base)} {...(state !== undefined ? { state: state as never } : {})} {...(rest as Omit<CompatLinkProps, 'to' | 'state'>)} />
  );
});

export type NavLinkProps = Omit<CompatNavLinkProps, 'to' | 'state'> & { to: To; state?: unknown };

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink({ to, state, ...rest }, ref) {
  const { base } = useContext(RouteScopeContext);
  const { pathname } = useLocation();
  return (
    <CompatNavLink ref={ref} to={resolveTarget(toHref(to, pathname), base)} {...(state !== undefined ? { state: state as never } : {})} {...(rest as Omit<CompatNavLinkProps, 'to' | 'state'>)} />
  );
});

type SearchParamsInit = URLSearchParams | Record<string, string> | ((previous: URLSearchParams) => URLSearchParams);
type SetSearchParams = (init: SearchParamsInit, options?: NavigateOptions) => void;

/** react-router's useSearchParams, including the navigation state option. */
export function useSearchParams(): [URLSearchParams, SetSearchParams] {
  const [params, setCompat] = useCompatSearchParams();
  const navigate = useCompatNavigate();
  const setParams = useCallback<SetSearchParams>(
    (init, options) => {
      if (options?.state === undefined) {
        setCompat(init, options?.replace !== undefined ? { replace: options.replace } : undefined);
        return;
      }
      const current = new URLSearchParams(window.location.search);
      const next = typeof init === 'function' ? init(current) : init instanceof URLSearchParams ? init : new URLSearchParams(init);
      const query = next.toString();
      navigate(window.location.pathname + (query ? '?' + query : ''), {
        state: options.state,
        ...(options.replace !== undefined ? { replace: options.replace } : {}),
      });
    },
    [setCompat, navigate],
  );
  return [params, setParams];
}
