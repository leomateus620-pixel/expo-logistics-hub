import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, Ellipsis, LogOut } from 'lucide-react';
import { Link, useNavigate } from '@/lib/app-router';
import { CronogramaGoogleStatusButton } from '@/components/cronograma-eventos/CronogramaGoogleStatusButton';
import { CronogramaHeaderSearch } from '@/components/cronograma-eventos/CronogramaHeaderSearch';
import { CronogramaPreparationPill } from '@/components/cronograma-eventos/CronogramaPreparationPill';
import { CronogramaPushStatusButton } from '@/components/cronograma-eventos/CronogramaPushStatusButton';
import { CronogramaSearchProvider } from '@/components/cronograma-eventos/CronogramaSearchContext';
import { CronogramaAgendaModeProvider } from '@/components/cronograma-eventos/CronogramaAgendaModeContext';
import { CronogramaAgendaModeControls } from '@/components/cronograma-eventos/CronogramaAgendaModeControls';
import { CronogramaTemporalControls } from '@/components/cronograma-eventos/CronogramaTemporalControls';
import { CronogramaShellProvider } from '@/components/cronograma-eventos/CronogramaShellContext';
import { WeeklySummaryPill } from '@/components/cronograma-eventos/WeeklySummaryPill';
import { MobileSearchToggle } from '@/components/cronograma-eventos/mobile/MobileSearchToggle';
import { useExclusiveMobileOverlay } from '@/components/cronograma-eventos/mobile/mobileOverlayStore';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import '@/styles/cronograma-command-layer.css';

function CronogramaCommandBar() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [searchFieldContainer, setSearchFieldContainer] = useState<HTMLDivElement | null>(null);
  const [searchOpen] = useExclusiveMobileOverlay('mobile-search');
  const [mobileModeContainer, setMobileModeContainer] = useState<HTMLDivElement | null>(null);
  const [moreOpen, setMoreOpen] = useExclusiveMobileOverlay('agenda-more');
  const moreButton = useRef<HTMLButtonElement>(null);
  const [compactHeader, setCompactHeader] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches,
  );
  const headerRef = useRef<HTMLElement>(null);
  const transferredFocus = useRef<string | null>(null);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => {
      const active = document.activeElement;
      transferredFocus.current = active?.matches('.cronograma-agenda-mode, .cronograma-module-signout')
        && headerRef.current?.contains(active) ? active.getAttribute('aria-label') : null;
      if (!media.matches) setMoreOpen(false);
      setCompactHeader(media.matches);
    };
    update();
    media.addEventListener('change', update);
    return () => {
      media.removeEventListener('change', update);
      setMoreOpen(false);
    };
  }, [setMoreOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && !headerRef.current?.contains(target)
        && !target.closest('[data-radix-popper-content-wrapper], [role="alertdialog"]')) setMoreOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [moreOpen, setMoreOpen]);

  useLayoutEffect(() => {
    if (!transferredFocus.current) return;
    const target = [...(headerRef.current?.querySelectorAll<HTMLElement>(
      '.cronograma-agenda-mode, .cronograma-module-signout',
    ) ?? [])].find(control => control.getAttribute('aria-label') === transferredFocus.current);
    const next = compactHeader && target?.matches('.cronograma-module-signout') ? moreButton.current : target;
    next?.focus({ preventScroll: true });
    transferredFocus.current = null;
  }, [compactHeader]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/portal', { replace: true });
  };

  const modes = <CronogramaAgendaModeControls />;
  const signOutButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleSignOut}
      className="cronograma-module-signout h-10 min-w-10 rounded-lg px-2.5 text-xs"
      aria-label="Sair do sistema"
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      <span className="lg:hidden">Sair</span>
    </Button>
  );

  return (
    <header
      ref={headerRef}
      className="cronograma-module-bar"
      data-layout="command"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented && moreOpen) {
          setMoreOpen(false);
          moreButton.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div className="cronograma-command-layer">
        <div className="cronograma-command-layer__left">
          <Link
            to="/portal"
            className="cronograma-module-back focus-ring"
            aria-label="Voltar ao portal de acesso"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Portal</span>
          </Link>

          <strong className="cronograma-mobile-title lg:hidden">Agenda</strong>
          <MobileSearchToggle className="lg:hidden" fieldContainer={searchFieldContainer} />
          {compactHeader && mobileModeContainer ? createPortal(modes, mobileModeContainer) : modes}

          <CronogramaHeaderSearch className="cronograma-command-search hidden lg:flex" />
          <WorkersLauncherSlot surface="agenda" />
          <button
            type="button"
            ref={moreButton}
            className="cronograma-mobile-more focus-ring lg:hidden"
            aria-controls="agenda-tools"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            <Ellipsis size={16} aria-hidden="true" />
            Mais
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>

        <div id="agenda-tools" className="cronograma-command-layer__right" data-open={moreOpen || undefined}>
          <div className="hidden lg:block">
            <WeeklySummaryPill />
          </div>
          <CronogramaPreparationPill />
          <div className="cronograma-command-layer__google">
            <CronogramaGoogleStatusButton />
          </div>

          <CronogramaPushStatusButton />

          <CronogramaTemporalControls className="cronograma-command-temporal--desktop hidden lg:inline-flex" />
          {signOutButton}
        </div>
      </div>

      <div className="cronograma-command-layer__mobile lg:hidden">
        <div ref={setMobileModeContainer} className="cronograma-command-layer__mobile-modes" />
        <div
          ref={setSearchFieldContainer}
          className="cronograma-command-summary-slot"
          data-search-open={searchOpen || undefined}
        >
          <div className="cronograma-command-summary-slot__summary" aria-hidden={searchOpen || undefined}>
            <WeeklySummaryPill presentation="mobile" />
          </div>
        </div>
        <CronogramaTemporalControls className="cronograma-command-temporal--intermediate" />
      </div>
    </header>
  );
}

export function CronogramaModuleShell({ children }: { children: ReactNode }) {
  return (
    <CronogramaAgendaModeProvider>
    <CronogramaSearchProvider>
      <CronogramaShellProvider>
        <div className="cronograma-module-shell min-h-screen">
          <a href="#cronograma-main" className="skip-to-content">
            Ir para o conteúdo do cronograma
          </a>

          <CronogramaCommandBar />

          {children}
        </div>
      </CronogramaShellProvider>
    </CronogramaSearchProvider>
    </CronogramaAgendaModeProvider>
  );
}
