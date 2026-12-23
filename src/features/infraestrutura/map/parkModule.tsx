import { useEffect, useState, type ComponentType, type ReactNode } from "react";

// Loading starts only on mount. Keep the map's existing loader visible while
// importing its code, without scheduling a second Suspense reveal. Only the
// component definition is shared across visits, never the props or the scene.
export function parkModule<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  fallback: ReactNode = null,
) {
  type Result = { Component: ComponentType<P> } | { error: unknown };
  let loaded: Result | undefined;
  let pending: ReturnType<typeof load> | undefined;
  return function ParkModule(props: P) {
    const [result, setResult] = useState(() => loaded);
    useEffect(() => {
      if (result) return;
      let active = true;
      const request = (pending ??= load());
      void request.then(
        ({ default: Component }) => {
          if (pending === request) pending = undefined;
          if (!active) return;
          loaded = { Component };
          setResult(loaded);
        },
        (error: unknown) => {
          if (pending === request) pending = undefined;
          if (active) setResult({ error });
        },
      );
      return () => {
        active = false;
      };
    }, [result]);
    if (!result) return fallback;
    if ("error" in result) throw result.error;
    const { Component } = result;
    return <Component {...props} />;
  };
}
