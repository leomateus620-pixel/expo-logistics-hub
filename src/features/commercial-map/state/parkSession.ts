import { createContext, useContext } from 'react';
import { createStore, useStore } from 'zustand';

export type UltraStatus =
  | { phase: 'inactive' }
  | { phase: 'preparing'; step: 'park' | 'city' | 'light' }
  | { phase: 'refining' }
  | { phase: 'active'; degraded?: boolean; suspended?: boolean }
  | { phase: 'recovery'; reason: 'context' | 'device' | 'asset' };

export interface HorizonOrientation {
  directions: { name: string; country: 'BR' | 'AR'; distance: string; azimuth: number }[];
  river(azimuth: number): void;
  city(index: number): void;
}

export function createUltraSession() {
  const store = createStore<{ status: UltraStatus; generation: number; markers: boolean; direction: number }>(() => ({
    status: { phase: 'inactive' }, generation: 0, markers: true, direction: 0,
  }));
  return {
    store,
    // Only the map's CameraRig may enqueue motion. The regional view supplies
    // a unit direction from the park, never a target outside the park.
    orient: undefined as ((from: [number, number, number], shift: number) => void) | undefined,
    horizon: undefined as HorizonOrientation | undefined,
    start() {
      const { status, generation } = store.getState();
      if (status.phase === 'inactive' || status.phase === 'recovery') {
        store.setState({ generation: generation + 1, status: { phase: 'preparing', step: 'park' } });
      }
    },
    stop() {
      const { generation } = store.getState();
      store.setState({ generation: generation + 1, status: { phase: 'inactive' } });
    },
    report(ticket: number, status: UltraStatus) {
      const current = store.getState();
      if (ticket !== current.generation || !requested(current.status)) return;
      store.setState({ status });
    },
  };
}

// This context only exists inside the full management workspace. Its lifetime
// ends with that workspace. Normal preferences remain the single return value.
export const UltraSession = createContext<ReturnType<typeof createUltraSession> | null>(null);
const empty = createUltraSession().store;
export const requested = (status: UltraStatus) => status.phase !== 'inactive' && status.phase !== 'recovery';
export function useUltraStatus() {
  const session = useContext(UltraSession);
  const status = useStore(session?.store ?? empty, state => state.status);
  return { session, status };
}

export function useUltraRequest() {
  const session = useContext(UltraSession);
  const ticket = useStore(session?.store ?? empty, s => requested(s.status) ? s.generation : 0);
  return { session, ticket };
}
