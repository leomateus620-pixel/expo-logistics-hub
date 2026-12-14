import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from '@/lib/app-router';
import { ArrowRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PresidentPortalEmblem } from './PresidentPortalEmblem';
import { hasPendingWelcome, markWelcomeSeen } from './session';
import type { PresidencyDestination } from './presidency';

export function PresidencyWelcome({ sessionId, orgId, ready, destinations, retryDashboard, returnFocus }: {
  sessionId: string | null;
  orgId: string;
  ready: boolean;
  destinations: PresidencyDestination[];
  retryDashboard?: () => void;
  returnFocus: RefObject<HTMLElement | null>;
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
    <DialogContent className="president-welcome max-w-none rounded-2xl motion-reduce:animate-none"
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (!document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')) openFrom.current?.focus();
      }}>
      <DialogTitle>Boas-vindas ao Fenasoja Gestão</DialogTitle>
      <DialogDescription>Escolha onde deseja entrar.</DialogDescription>
      <ul>{destinations.map(({ unitId, name, module, path, kind }) =>
        <li key={unitId + path}><Link to={path} onClick={() => setOpen(false)} className="president-welcome__choice">
          <PresidentPortalEmblem module={module} dashboard={kind === 'dashboard'} />
          <span className="president-welcome__copy">{name}<small>{kind === 'dashboard' ? 'Acompanhar os espaços da comissão' : 'Acessar meu módulo'}</small></span>
          <ArrowRight aria-hidden="true" />
        </Link></li>)}</ul>
      {retryDashboard && <p role="status">Não foi possível verificar a dashboard. <button className="underline min-h-11" onClick={retryDashboard}>Tentar novamente</button></p>}
      <button type="button" className="president-welcome__continue" onClick={() => setOpen(false)}>Continuar no portal</button>
    </DialogContent>
  </Dialog>;
}
