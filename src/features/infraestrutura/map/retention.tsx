import {
  Component,
  Suspense,
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "@/lib/app-router";
import { useRetainedMap } from "@/features/commercial-map/hooks/useMapPresence";
import { parkModule } from "./parkModule";
import type { MapMemory } from "./model";

export const parkRetentionMs = 30 * 60_000;
export interface ParkSlot {
  node: HTMLDivElement;
  scope: string;
  memory: MapMemory;
}
const Dock = createContext<((slot: ParkSlot | null) => void) | null>(null);
const Cache = parkModule(() => import("./ParkCache"));

export function ParkOutlet({ scope, memory }: Omit<ParkSlot, "node">) {
  const dock = useContext(Dock);
  const target = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!dock || !target.current) return;
    const node = target.current;
    dock({ node, scope, memory });
    return () => dock(null);
  }, [dock, scope, memory]);
  return (
    <div ref={target} className="if-park-outlet" style={{ height: "100%" }} />
  );
}

// A failed speculative import must never take down the portal or another menu.
class ParkBoundary extends Component<
  { children: ReactNode; slot: ParkSlot | null },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    if (!this.props.slot) return null;
    return createPortal(
      <button type="button" onClick={() => this.setState({ failed: false })}>
        Tentar abrir o mapa novamente
      </button>,
      this.props.slot.node,
    );
  }
}

// The authenticated router outlives individual commission routes. The portal
// supplies a stable parent for the same WebGL canvas across menu changes.
export function InfrastructureMapSession({
  children,
}: {
  children: ReactNode;
}) {
  const [slot, dock] = useState<ParkSlot | null>(null);
  const { pathname } = useLocation();
  const inModule =
    /^\/comissoes\/infraestrutura(?:-e-seguranca-do-trabalho)?(?:\/|$)/.test(
      pathname,
    );
  const atPortal = /^\/portal\/?$/.test(pathname);
  const keep = useRetainedMap(inModule || atPortal || !!slot, parkRetentionMs);
  return (
    <Dock.Provider value={dock}>
      {children}
      {keep && (
        <ParkBoundary slot={slot}>
          <Suspense fallback={null}>
            <Cache slot={slot} inModule={inModule} />
          </Suspense>
        </ParkBoundary>
      )}
    </Dock.Provider>
  );
}
