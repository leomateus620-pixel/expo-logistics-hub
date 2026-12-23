import { useEffect } from "react";

// Three's BatchedMesh.dispose nulls the matrix textures. An effect replay
// in Strict Mode must not destroy the still-mounted instance. A replacement
// has a different identity and releases the previous mesh independently.
const leases = new WeakMap<object, number>();

export function acquireSceneResource(resource: object, dispose: () => void) {
  leases.set(resource, (leases.get(resource) ?? 0) + 1);
  return () =>
    queueMicrotask(() => {
      const remaining = (leases.get(resource) ?? 1) - 1;
      if (remaining > 0) leases.set(resource, remaining);
      else {
        leases.delete(resource);
        dispose();
      }
    });
}

export function useSceneResource<T extends object>(
  resource: T | null | undefined,
  dispose: (resource: T) => void,
) {
  // The releaser is bound to this generation of the resource, never to a later render.
  useEffect(
    () =>
      resource
        ? acquireSceneResource(resource, () => dispose(resource))
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resource],
  );
}
