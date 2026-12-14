import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useUltraRequest, type createUltraSession } from '../../state/parkSession';
import { useCommercialMapPresentationVisible } from './CommercialMapPresentationContext';
import type { ParkView, UltraRuntime } from '../../ultra-realistic/runtime';

// The session owns the request. Closing the layers panel does not cancel it.
// No frame subscription, imports, asset reads or shader variants before opt-in.
export function UltraParkBridge(props: Omit<ParkView, 'presenting'>) {
  const { session, ticket } = useUltraRequest();
  return session && ticket ? <Activation key={ticket} view={props} session={session} ticket={ticket} /> : null;
}

function Activation({ view, session, ticket }: {
  view: Omit<ParkView, 'presenting'>;
  session: ReturnType<typeof createUltraSession>;
  ticket: number;
}) {
  const get = useThree(state => state.get);
  const presenting = useCommercialMapPresentationVisible();
  const runtime = useRef<UltraRuntime>(undefined);
  const current = useRef({ ...view, presenting });
  useLayoutEffect(() => {
    current.current = { ...view, presenting };
    runtime.current?.resume();
  }, [view, presenting]);

  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const canvas = get().gl.domElement;
    const fail = (reason: 'context' | 'device' | 'asset') => {
      if (signal.aborted) return;
      controller.abort();
      session.report(ticket, { phase: 'recovery', reason });
    };
    canvas.addEventListener('webglcontextlost', () => fail('context'), { signal });
    import('../../ultra-realistic/ultraPark').then(({ createUltraPark }) => {
      if (signal.aborted) return;
      runtime.current = createUltraPark({
        get, signal, fail, session, view: () => current.current,
        report: status => session.report(ticket, status),
      });
    }).catch(() => fail('asset'));
    return () => {
      controller.abort();
      runtime.current = undefined;
    };
  }, [get, session, ticket]);

  useFrame(() => runtime.current?.frame());
  return null;
}
