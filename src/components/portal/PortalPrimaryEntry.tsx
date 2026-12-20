import type { ReactNode, Ref } from 'react';
import { Link } from '@/lib/app-router';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Loader2,
  LockKeyhole,
  LogIn,
} from 'lucide-react';
import type { PortalPrimaryEntry as PortalPrimaryEntryConfig } from '@/modules/portal/portalRegistry';
import type { PortalAccessPresentation } from '@/components/portal/portalTypes';
import { PortalModuleEmblem } from '@/components/portal/emblems/PortalModuleEmblem';
import { getPortalModuleTone } from '@/components/portal/emblems/portalModuleTone';
import { PortalActionPhrase } from '@/components/portal/actions/PortalActionPhrase';
import { resolvePortalActionPhrases } from '@/components/portal/actions/portalActionPhrases';

interface PortalPrimaryEntryProps {
  access: PortalAccessPresentation;
  children?: ReactNode;
  settings?: ReactNode;
  controlRef?: Ref<HTMLButtonElement>;
  entry: PortalPrimaryEntryConfig | {
    id: 'dashboard-presidencia'; kind: 'direct'; title: string; description: string; emblem: ReactNode; commissionId: string;
  };
  expanded?: boolean;
  index: number;
  onSelect?: () => void;
  onIntent?: () => void;
  onToggle?: () => void;
}

function AccessIcon({ state }: Pick<PortalAccessPresentation, 'state'>) {
  if (state === 'loading') return <Loader2 className="portal-access-icon--loading" aria-hidden="true" />;
  if (state === 'denied') return <LockKeyhole aria-hidden="true" />;
  if (state === 'login') return <LogIn aria-hidden="true" />;
  if (state === 'setup') return <Building2 aria-hidden="true" />;
  return <ArrowRight aria-hidden="true" />;
}

function getActionLabel(
  entry: PortalPrimaryEntryProps['entry'],
  access: PortalAccessPresentation,
  expanded: boolean,
) {
  if (entry.kind === 'expandable') {
    return expanded ? 'Recolher comissões' : 'Ver comissões';
  }

  if (access.state === 'allowed') {
    if (entry.id === 'dashboard-presidencia') return 'Abrir dashboard';
    if (entry.id === 'mapa-comercial') return 'Abrir mapa';
    if (entry.id === 'financeiro') return 'Abrir financeiro';
    if (entry.id === 'administrador') return 'Abrir administração';
    return 'Abrir agenda';
  }
  if (access.state === 'loading') return 'Verificando acesso';
  if (access.state === 'denied') {
    return entry.id === 'financeiro' ? 'Restrito ao perfil' : 'Perfil sem acesso';
  }
  if (access.state === 'login') return 'Entrar para acessar';
  if (access.state === 'setup') return 'Configurar organização';
  return access.label;
}


export function PortalPrimaryEntry({
  access,
  children,
  settings,
  controlRef,
  entry,
  expanded = false,
  index,
  onSelect,
  onIntent,
  onToggle,
}: PortalPrimaryEntryProps) {
  const dashboard = entry.id === 'dashboard-presidencia';
  const id = dashboard ? entry.id + '-' + entry.commissionId : entry.id;
  const panelId = `portal-entry-panel-${id}`;
  const statusId = `portal-entry-status-${id}`;
  const isExpandable = entry.kind === 'expandable';
  const actionLabel = getActionLabel(entry, access, expanded);
  const stateDescription = access.detail ?? access.label;
  const phrases = dashboard ? [actionLabel] : resolvePortalActionPhrases(entry.id, access.state, expanded, actionLabel);

  const content = (
    <>
      <span className="portal-primary-entry__index" aria-hidden="true">
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="portal-primary-entry__icon" aria-hidden="true">
        {dashboard ? entry.emblem : <PortalModuleEmblem
          module={entry.id}
          active={expanded}
          muted={access.state === 'denied'}
        />}
      </span>
      <span className="portal-primary-entry__copy">
        <span className="portal-primary-entry__title" data-testid="portal-primary-title">
          {entry.title}
        </span>

        <span className="portal-primary-entry__description">{entry.description}</span>
      </span>
      <span className="portal-primary-entry__action" aria-hidden="true">
        <span className="portal-primary-entry__action-label">
          <PortalActionPhrase phrases={phrases} order={index} />
          {settings && (
            <span className="portal-primary-entry__short-action">
              {actionLabel}
            </span>
          )}
        </span>
        <span className="portal-primary-entry__direction">
          {isExpandable ? <ChevronDown /> : access.target ? <ArrowRight /> : <AccessIcon state={access.state} />}
        </span>
      </span>
      <span
        id={statusId}
        className="portal-access-sr-only"
      >
        {stateDescription}
      </span>
    </>
  );

  return (
    <article
      className="portal-primary-entry portal-tone"
      {...getPortalModuleTone(dashboard ? 'mapa-comercial' : entry.id)}
      data-commercial-entry={dashboard || entry.id === 'mapa-comercial' || undefined}
      data-expanded={expanded}
      data-kind={entry.kind}
      data-access-state={access.state}
      aria-busy={access.state === 'loading' ? 'true' : undefined}
    >
      {settings}
      {isExpandable ? (
        <button
          ref={controlRef}
          type="button"
          className="portal-primary-entry__control portal-emblem-host"
          onClick={onToggle}
          aria-label={`${actionLabel}: ${entry.title}`}
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-describedby={statusId}
        >
          {content}
        </button>
      ) : access.target ? (
        <Link
          to={access.target}
          className="portal-primary-entry__control portal-emblem-host"
          onClick={onSelect}
          onFocus={access.state === 'allowed' ? onIntent : undefined}
          onPointerEnter={access.state === 'allowed' ? onIntent : undefined}
          onTouchStart={access.state === 'allowed' ? onIntent : undefined}
          aria-label={`${actionLabel}: ${entry.title}`}
          aria-describedby={statusId}
        >
          {content}
        </Link>
      ) : (
        <div
          className="portal-primary-entry__control portal-primary-entry__control--static"
          role="group"
          aria-label={`${actionLabel}: ${entry.title}`}
          aria-describedby={statusId}
          aria-disabled="true"
        >
          {content}
        </div>
      )}

      {isExpandable && (
        <div
          id={panelId}
          className="portal-primary-entry__panel"
          aria-hidden={!expanded}
          {...(!expanded ? ({ inert: true }) : {})}
        >
          <div className="portal-primary-entry__panel-clip">
            <div className="portal-primary-entry__panel-content">{children}</div>
          </div>
        </div>
      )}
    </article>
  );
}
