import type { ReactNode } from 'react';
import { usePublicScenePolicy } from './PublicScenePolicyContext';
import { PublicContextGroup } from './PublicContextGroup';
import { DeferredSceneLayer } from './DeferredSceneLayer';

// The avenue frontage and B20 plaza own visible surfaces. Deferring either
// exposes the outer grass through their footprints on the first usable frame.
const PUBLIC_GROUND_OWNERS = new Set(['residential-district', 'nations-context']);

/** Structural content participates in the initial React commit and the global
 * shader barrier. A suspending child reaches the Canvas boundary; it cannot
 * reveal a late, independently hydrated fragment of the park. */
export function EssentialSceneLayer({ id, children }: { id: string; children: ReactNode }) {
  const publicPolicy = usePublicScenePolicy();
  if (publicPolicy && PUBLIC_GROUND_OWNERS.has(id)) {
    return <PublicContextGroup><group name={`essential-${id}`}>{children}</group></PublicContextGroup>;
  }
  if (publicPolicy && (id === 'territorial-context' || id.startsWith('landmark:'))) {
    return <DeferredSceneLayer id={id} priority={30}><PublicContextGroup>{children}</PublicContextGroup></DeferredSceneLayer>;
  }
  return <group name={`essential-${id}`}>{children}</group>;
}
