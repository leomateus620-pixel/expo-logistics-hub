import { WorkersLauncherSlot } from '@/components/WorkersLauncherSlot';
import { useMemo, useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgendaLoadState, CommissionUnitViewModel, DocumentViewModel } from '../types';
import { normalizeSearch } from '../lib/agenda-presentation';
import { unitArticleLabel } from '../lib/workspace-navigation';
import { AgendaSearch } from './AgendaControls';
import { DocumentCard } from './DocumentCard';
import { DocumentsSkeleton } from './AgendaSkeleton';
import { AgendaEmptyState, AgendaErrorState, DocumentsEmptyState } from './AgendaStates';
import { WorkspaceButton } from './primitives';

export interface CommissionDocumentsPageProps {
  unit: CommissionUnitViewModel;
  documents: DocumentViewModel[];
  state?: AgendaLoadState;
  onOpenDocument?: (document: DocumentViewModel) => void;
  onDownloadDocument?: (document: DocumentViewModel) => void;
  /** Só é informado quando o usuário pode gerenciar documentos da frente. */
  onDeleteDocument?: (document: DocumentViewModel) => void;
  onAddDocument?: () => void;
  onRetry?: () => void;
  className?: string;
  standalone?: boolean;
}

type DocumentScope = 'all' | 'unit' | 'events';

const SCOPE_LABELS: Record<DocumentScope, string> = {
  all: 'Todos',
  unit: 'Da frente',
  events: 'De eventos',
};

export function CommissionDocumentsPage({ unit, documents, state = 'ready', onOpenDocument, onDownloadDocument, onDeleteDocument, onAddDocument, onRetry, className, standalone = false }: CommissionDocumentsPageProps) {
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<DocumentScope>('all');
  const unitLabel = unitArticleLabel(unit.type);
  const Title = standalone ? 'h1' : 'h2';

  const sorted = useMemo(() => [...documents].sort((a, b) => b.date.localeCompare(a.date)), [documents]);
  const counts = useMemo(
    () => ({
      all: sorted.length,
      unit: sorted.filter((document) => !document.eventId).length,
      events: sorted.filter((document) => Boolean(document.eventId)).length,
    }),
    [sorted],
  );
  const visible = useMemo(() => {
    const term = normalizeSearch(search);
    return sorted.filter((document) => {
      if (scope === 'unit' && document.eventId) return false;
      if (scope === 'events' && !document.eventId) return false;
      if (!term) return true;
      return normalizeSearch(`${document.name} ${document.category ?? ''} ${document.eventTitle ?? ''} ${document.uploadedBy?.name ?? ''}`).includes(term);
    });
  }, [sorted, scope, search]);

  const grouped = useMemo(() => {
    const unitDocs = visible.filter((document) => !document.eventId);
    const eventDocs = visible.filter((document) => Boolean(document.eventId));
    const groups: Array<[string, DocumentViewModel[]]> = [];
    if (unitDocs.length > 0) groups.push([`Documentos ${unitLabel}`, unitDocs]);
    if (eventDocs.length > 0) groups.push(['Documentos de eventos', eventDocs]);
    return groups;
  }, [visible, unitLabel]);

  if (state === 'error') {
    return <div className={cn('ua-page', className)}>
      {standalone && <header className="ua-header"><h1 className="ua-header__title ws-title">Documentos</h1><WorkersLauncherSlot /></header>}
      <AgendaErrorState onRetry={onRetry} label="os documentos" />
    </div>;
  }

  return (
    <div className={cn('ua-page', className)}>
      <header className="ua-header">
        <div className="min-w-0">
          <Title className="ua-header__title ws-title">Documentos</Title>
          {documents.length > 0 && <p className="ua-header__meta ws-meta-secondary">
            {`${documents.length} ${documents.length === 1 ? 'documento publicado' : 'documentos publicados'}`}
          </p>}
        </div>
        {standalone && <WorkersLauncherSlot />}
        {onAddDocument && documents.length > 0 && (
          <WorkspaceButton variant="primary" icon={Plus} onClick={onAddDocument}>Adicionar documento</WorkspaceButton>
        )}
      </header>

      {state === 'loading' ? (
        <section className="ws-panel ua-section"><DocumentsSkeleton rows={5} /></section>
      ) : documents.length === 0 ? (
        <DocumentsEmptyState unitLabel={unitLabel} onAddDocument={onAddDocument} />
      ) : (
        <>
          <div className="ua-toolbar">
            <AgendaSearch value={search} onChange={setSearch} placeholder="Buscar documento, evento ou autor…" />
            <div className="ua-toolbar__controls">
              <div className="ua-segmented ua-segmented--compact" role="tablist" aria-label="Origem dos documentos">
                {(Object.keys(SCOPE_LABELS) as DocumentScope[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={scope === option}
                    className="ua-segmented__item ws-focus"
                    onClick={() => setScope(option)}
                  >
                    {SCOPE_LABELS[option]}
                    {counts[option] > 0 && <span className="ua-control__count">{counts[option]}</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {visible.length === 0 ? (
            <AgendaEmptyState
              icon={FileText}
              title="Nenhum documento encontrado"
              detail="Tente alterar a busca ou a origem selecionada."
              actions={<WorkspaceButton onClick={() => { setSearch(''); setScope('all'); }}>Limpar filtros</WorkspaceButton>}
            />
          ) : (
            <div className="grid gap-4">
              {grouped.map(([group, items]) => (
                <section key={group} className="ws-panel ua-section" aria-label={group}>
                  <header className="ua-section__header">
                    <h3 className="ua-section__title ws-section-title">
                      <FileText aria-hidden="true" />
                      <span className="truncate">{group}</span>
                    </h3>
                    <span className="ws-meta-secondary">{items.length}</span>
                  </header>
                  <div className="ua-documents">
                    {items.map((document) => (
                      <DocumentCard key={document.id} document={document} onOpen={onOpenDocument} onDownload={onDownloadDocument} onDelete={onDeleteDocument} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
