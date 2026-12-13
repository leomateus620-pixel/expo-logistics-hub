import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { WorkersMotionProvider } from './motion/MotionProvider';
import { WorkersChat } from './components/WorkersChat';
import type { WorkerContext, WorkerId } from './types';
import { resolveWorkersRecord } from './context';
import './styles/worker-tokens.css';
import './styles/workers.css';
import './styles/workspace.css';

export interface WorkersCopilotProps {
  context?: WorkerContext;
  workerId?: WorkerId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
export default function WorkersCopilot({ context, workerId, open, onOpenChange }: WorkersCopilotProps) {
  const location = useLocation();
  const [resolvedRecord, setResolvedRecord] = useState<{ route: string; search: string; id?: string }>();
  const route = context?.route ?? location.pathname;
  const recordId =
    context?.recordId ??
    (resolvedRecord?.route === route && resolvedRecord.search === location.search
      ? resolvedRecord.id
      : undefined);
  const effectiveContext = { route, ...(recordId ? { recordId } : {}) };
  useEffect(() => {
    let cancelled = false;
    if (open)
      void resolveWorkersRecord(route, location.search)
        .then((id) => {
          if (!cancelled) setResolvedRecord({ route, search: location.search, id });
        })
        .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, route, location.search]);
  return (
    <WorkersMotionProvider>
      <div className="workers-scope">
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent className="workers-scope worker-copilot-sheet">
            <SheetHeader className="sr-only">
              <SheetTitle>BOT FENASOJA</SheetTitle>
              <SheetDescription>Converse com os bots da Fenasoja.</SheetDescription>
            </SheetHeader>
            {open && (
              <WorkersChat
                compact
                workerId={workerId}
                context={effectiveContext}
                onClose={() => onOpenChange(false)}
              />
            )}
          </SheetContent>
        </Sheet>
      </div>
    </WorkersMotionProvider>
  );
}
