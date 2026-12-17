import { memo } from 'react';
import { Link } from '@/lib/app-router';
import { ArrowRight, Building2, Loader2, LockKeyhole, LogIn } from 'lucide-react';
import {
  statusLabels,
  type CommissionModule,
  type CommissionStatus,
} from '@/modules/commissions/commissionRegistry';
import type { PortalAccessPresentation } from '@/components/portal/portalTypes';
import CommissionPeopleStack, {
  CommissionPersonAvatar,
  type CommissionPerson,
} from '@/components/commissions/CommissionPeopleStack';

interface CommissionCardProps {
  access: PortalAccessPresentation;
  module: CommissionModule;
  onSelect: (moduleSlug: string) => void;
  /** Responsável oficial da frente (fonte: Agenda Fenasoja). */
  responsible?: CommissionPerson;
  /** Todos os responsáveis principais (assessorias compartilhadas têm mais de um). */
  leads?: CommissionPerson[];
  /** Demais integrantes vinculados à frente. */
  members?: CommissionPerson[];
}


function AccessIcon({ state }: Pick<PortalAccessPresentation, 'state'>) {
  if (state === 'loading') return <Loader2 className="portal-access-icon--loading" aria-hidden="true" />;
  if (state === 'denied') return <LockKeyhole aria-hidden="true" />;
  if (state === 'login') return <LogIn aria-hidden="true" />;
  if (state === 'setup') return <Building2 aria-hidden="true" />;
  return <ArrowRight aria-hidden="true" />;
}

function getCommissionActionLabel(access: PortalAccessPresentation) {
  if (access.state === 'allowed') return 'Abrir frente';
  if (access.state === 'loading') return 'Verificando acesso';
  if (access.state === 'denied') return access.viewOnly ? 'Somente visualização' : 'Perfil sem acesso';
  if (access.state === 'login') return 'Entrar para acessar';
  if (access.state === 'setup') return 'Configurar organização';
  return access.label;
}

function getCommissionVisualActionLabel(access: PortalAccessPresentation) {
  if (access.state === 'allowed') return 'Abrir frente';
  if (access.state === 'loading') return 'Verificando';
  if (access.state === 'denied') return access.viewOnly ? 'Somente visualização' : 'Sem acesso';
  if (access.state === 'login') return 'Entrar';
  if (access.state === 'setup') return 'Configurar';
  return access.label;
}

function CommissionCard({ access, module, onSelect, responsible, leads, members = [] }: CommissionCardProps) {
  const leadList = leads && leads.length > 0 ? leads : responsible ? [responsible] : [];
  const isShared = leadList.length > 1;
  const Icon = module.icon;
  const status = module.status as CommissionStatus;
  const actionLabel = getCommissionActionLabel(access);
  const visualActionLabel = getCommissionVisualActionLabel(access);
  const showModuleStatus = status !== 'active';
  const statusId = `commission-access-status-${module.slug}`;
  const statusDescription = showModuleStatus ? `${statusLabels[status]}. ` : '';
  const accessDescription = access.detail ?? `${access.label}.`;
  const stateDescription = access.target
    ? accessDescription
    : `${statusDescription}${accessDescription}`;
  const content = (
    <>
      <span className="commission-access-card__icon" aria-hidden="true">
        <Icon />
      </span>
      <span className="commission-access-card__copy">
        <span className="commission-access-card__heading">
          <span className="commission-access-card__name">{module.name}</span>
          {showModuleStatus && (
            <span className="commission-access-card__status" data-status={status}>
              {statusLabels[status]}
            </span>
          )}
        </span>
        {leadList.length > 0 && (
          <span className="commission-access-card__people" data-shared={isShared ? 'true' : undefined}>
            <span className="commission-access-card__leads">
              {leadList.map((person) => (
                <span className="commission-access-card__lead-row" key={person.id}>
                  <CommissionPersonAvatar person={person} variant="lead" />
                  <span className="commission-access-card__lead">
                    <span className="commission-access-card__lead-name">{person.name}</span>
                    <span className="commission-access-card__lead-role">{person.role ?? 'Responsável'}</span>
                  </span>
                </span>
              ))}
            </span>
            <CommissionPeopleStack people={members} />
          </span>
        )}
        <span className="commission-access-card__footer">
          <span className="commission-access-card__action" data-state={access.state} aria-hidden="true">
            <span>{visualActionLabel}</span>
            <span className="commission-access-card__direction">
              {access.target ? <ArrowRight /> : <AccessIcon state={access.state} />}
            </span>
          </span>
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


  if (access.target) {
    return (
      <Link
        to={access.target}
        onClick={() => onSelect(module.slug)}
        className="commission-access-card"
        data-status={status}
        data-access-state={access.state}
        data-module={module.slug}
        aria-label={`${actionLabel}: ${module.name}${showModuleStatus ? `. ${statusLabels[status]}` : ''}`}
        aria-describedby={statusId}
      >
        {content}
      </Link>
    );
  }

  return (
    <article
      className="commission-access-card commission-access-card--static"
      data-status={status}
      data-access-state={access.state}
      data-module={module.slug}
      aria-label={`${actionLabel}: ${module.name}`}
      aria-describedby={statusId}
      aria-disabled="true"
      aria-busy={access.state === 'loading' ? 'true' : undefined}
    >
      {content}
    </article>
  );
}

export default memo(
  CommissionCard,
  (previous, next) => (
    previous.module === next.module
    && previous.onSelect === next.onSelect
    && previous.responsible === next.responsible
    && previous.leads === next.leads
    && previous.members === next.members
    && previous.access.state === next.access.state
    && previous.access.label === next.access.label
    && previous.access.detail === next.access.detail
    && previous.access.target === next.access.target
    && previous.access.viewOnly === next.access.viewOnly
  ),
);
