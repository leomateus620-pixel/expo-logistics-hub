import { useLayoutEffect, useRef, useState } from 'react';
import { useCommercialMapStore } from '../state/useCommercialMapStore';
import type { TimelineViewReader } from '../timeline/timelineCamera';
import type { PublicNavigation } from '../public/publicNavigation';
import { MAP_IDLE_MS } from './useMapPresence';

function capture(reader: TimelineViewReader) {
  const view = reader.current?.();
  const {
    activeSegmentId,
    selectedEntityId,
    selectedModuleId,
    selectionWithoutFocusId,
    interiorEntityId,
    interiorReturnContext,
    interiorReturnView,
    interiorViewOrientation,
    search,
    statusFilters,
    classificationFilters,
    locationFilter,
    verificationFilters,
    layerOpacity,
    layerVisibility,
    treesVisible,
    labelsVisible,
    activePanel,
    workspaceMode,
  } = useCommercialMapStore.getState();
  if (!view || (workspaceMode !== '3d' && workspaceMode !== 'list')) return null;
  const pose: PublicNavigation = {
    savedAt: Date.now(),
    position: view.position.toArray(),
    target: view.target.toArray(),
    fov: view.lens.fov,
    zoom: view.lens.zoom,
  };
  // No cart, draft, order, popup or user record belongs to the history entry.
  return {
    pose,
    visual: {
      activeSegmentId,
      selectedEntityId,
      selectedModuleId,
      selectionWithoutFocusId,
      interiorEntityId,
      interiorReturnContext,
      interiorReturnView,
      interiorViewOrientation,
      search,
      statusFilters,
      classificationFilters,
      locationFilter,
      verificationFilters,
      layerOpacity,
      layerVisibility,
      treesVisible,
      labelsVisible,
      workspaceMode,
      activePanel: activePanel === 'details' ? activePanel : null,
    },
  };
}

// This component's lifetime is bounded by SessionScope and map admission.
// An unseen menu entry inherits the live view. Only a known history entry
// needs to issue a restore command to the existing CameraRig.
export function useWorkspaceHistory(
  owner: string,
  entry: string | undefined,
  suspended: boolean,
  explicit: boolean,
  reader: TimelineViewReader,
  entityIds: ReadonlySet<string>,
) {
  const entries = useRef(new Map<string, NonNullable<ReturnType<typeof capture>>>());
  const last = useRef<string | undefined>(undefined);
  const [pose, setPose] = useState<PublicNavigation | null>(null);
  const allowed = useRef(entityIds);
  allowed.current = entityIds;
  useLayoutEffect(() => {
    const views = entries.current;
    last.current = undefined;
    return () => views.clear();
  }, [owner]);
  useLayoutEffect(() => {
    if (!entry || suspended) return;
    const key = owner + '/' + entry;
    const known = entries.current.get(key);
    if (key !== last.current && known && !explicit && Date.now() - known.pose.savedAt < MAP_IDLE_MS) {
      const snapshot = known.visual;
      if (!snapshot.interiorEntityId || allowed.current.has(snapshot.interiorEntityId)) {
        const missing = snapshot.selectedEntityId && !allowed.current.has(snapshot.selectedEntityId);
        useCommercialMapStore.setState({
          ...snapshot,
          ...(missing && { selectedEntityId: null, selectedModuleId: null, activePanel: null }),
          interiorViewCommand: null,
          hoveredEntityId: null,
          hoveredModuleId: null,
        });
        setPose({ ...known.pose });
      }
    }
    last.current = key;
    return () => {
      const saved = capture(reader);
      if (saved) entries.current.set(key, saved);
      if (entries.current.size > 24) entries.current.delete(entries.current.keys().next().value!);
    };
  }, [entry, owner, suspended, explicit, reader]);
  return pose;
}
