import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { hasPendingWelcome, markWelcomeSeen } from './session';
import type { PresidencyDestination } from './presidency';

export function PresidencyWelcome({ sessionId, orgId, ready, destinations, returnFocus }: {
  sessionId: string | null;
  orgId: string;
  ready: boolean;
  destinations: PresidencyDestination[];
  returnFocus: RefObject<HTMLElement>;
}) {
  const [open, setOpen] = useState(false);
  const openFrom = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!ready || !destinations.length || !hasPendingWelcome(sessionId, orgId)) return;
    const tryOpen = () => {
      if (document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')) return;
      observer.disconnect();
      openFrom.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement : returnFocus.current;
      markWelcomeSeen(sessionId, orgId);
      setOpen(true);
    };
    const observer = new MutationObserver(tryOpen);
    observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['data-state', 'aria-modal'] });
    tryOpen();
    return () => observer.disconnect();
  }, [ready, destinations, sessionId, orgId, returnFocus]);

  return <Dialog open={open && ready && destinations.length > 0} onOpenChange={setOpen}>
    <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl motion-reduce:animate-none"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (!document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')) openFrom.current?.focus();
      }}>
      <DialogTitle>Boas-vindas ao Fenasoja Gestão</DialogTitle>
      <DialogDescription>{destinations.length === 1 ? 'Seu módulo de presidência' : 'Seus módulos de presidência'}</DialogDescription>
      <ul className="grid max-h-[45dvh] gap-2 overflow-auto">
        {destinations.map(({ unitId, name, module, path }) => <li key={unitId}>
          <Link to={path} onClick={() => setOpen(false)}
            className="flex min-h-14 items-center gap-3 rounded-xl border p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
            <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${module.visual.iconBackground}`}>
              <module.icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 break-words text-sm font-semibold">
              {name}<span className="block text-xs font-medium text-muted-foreground">Acessar meu módulo</span>
            </span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
      <Button variant="outline" className="min-h-11" onClick={() => setOpen(false)}>Continuar no portal</Button>
    </DialogContent>
  </Dialog>;
}
