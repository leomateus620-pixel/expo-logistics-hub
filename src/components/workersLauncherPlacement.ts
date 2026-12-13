export type WorkersLauncherSurface = 'map' | 'dashboard' | 'mobile' | 'agenda' | 'module';

const slots = new Map<WorkersLauncherSurface, Set<HTMLElement>>();
const listeners = new Set<() => void>();

export const subscribeWorkersLauncherPlacement = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function workersLauncherSlot(surface: WorkersLauncherSurface) {
  if (surface === 'module') {
    const navigation = slots.get('mobile')?.values().next().value;
    if (navigation) return navigation;
  }
  if (surface === 'map') {
    const activeDashboard = slots.get('dashboard')?.values().next().value;
    if (activeDashboard) return activeDashboard;
  }
  return slots.get(surface)?.values().next().value ?? null;
}

// Two headers can coexist during a transition. Only the owner releases its slot.
export function registerWorkersLauncherSlot(surface: WorkersLauncherSurface, node: HTMLElement) {
  const owners = slots.get(surface) ?? new Set<HTMLElement>();
  slots.set(surface, owners);
  owners.add(node);
  listeners.forEach((listener) => listener());
  return () => {
    owners.delete(node);
    if (!owners.size) slots.delete(surface);
    listeners.forEach((listener) => listener());
  };
}
