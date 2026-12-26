import { useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, ChevronDown, Handshake, ListPlus, Sprout, Tag, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import type { CommercialLot, MapEntity } from '../types';
import { buildCommercialMapSegmentIndex } from '../data/commercialMapSegments';
import { resolveLotIdentity } from '../utils/lotIdentity';
import { formatBrl, formatAreaSqmLabel } from '../utils/lotPricing2028';
import { ExhibitorBookDialog } from '../sales/components/ExhibitorBookDialog';
import { isSellableLot } from '../sales/salesEntry';
import { useLotEligibility } from '../sales/salesEligibility';
import { useSalesStore } from '../sales/useSalesSelection';
import { scheduleCommercialMapRefresh } from '../queries/commercialMapRefresh';
import { pendingCession, registerCession } from './cessionService';

type Scope = {
  lots: readonly CommercialLot[];
  entities: readonly MapEntity[];
  onRegistered: (id: string) => void;
};

function eligibleForCession(lot: CommercialLot, eligible: ReadonlySet<string> | null) {
  return (
    isSellableLot(lot, eligible) &&
    lot.status === 'AVAILABLE' &&
    !lot.cession &&
    !lot.commercialPackageRole &&
    (lot.commercialUnit ?? 'SQUARE_METER') === 'SQUARE_METER' &&
    !lot.currentBuyer &&
    !lot.activeContractNumber
  );
}

const eligibilityMessages: Record<string, string> = {
  VENDA_ATIVA: 'Há uma venda vinculada ao lote.',
  RESERVA_ATIVA: 'Há uma reserva ativa neste lote.',
  NEGOCIACAO_ATIVA: 'O lote está em negociação.',
  CONTRATO_ATIVO: 'Há um contrato vigente neste lote.',
  SEM_AREA_OFICIAL: 'Confira a área oficial antes de ceder o lote.',
  SEM_PRECO_2028: 'Confira o preço de tabela da edição 2028 antes de ceder.',
};

export function LotCessionAction({
  lot,
  projectId,
  ...scope
}: Scope & { lot: CommercialLot; projectId: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { query, eligible } = useLotEligibility(projectId, !!user && lot.status === 'AVAILABLE');
  if (!user) return null;
  const ready = eligibleForCession(lot, eligible);
  const pending = pendingCession(projectId, user.id);
  const restriction = query.data?.find((row) => row.lotId === lot.id)?.ineligibleReason;
  const reason =
    (restriction && eligibilityMessages[restriction]) ||
    (lot.status !== 'AVAILABLE'
      ? 'A cessão exige um lote disponível e sem vínculos comerciais.'
      : query.isError
        ? 'Não foi possível verificar a disponibilidade.'
        : query.isLoading
          ? 'Verificando disponibilidade…'
          : 'Cessão indisponível. Confira preço, contratos e vínculos comerciais.');
  return (
    <>
      {ready || pending ? (
        <Button ref={trigger} variant="outline" className="cession-start" onClick={() => setOpen(true)}>
          <Handshake aria-hidden="true" />
          {pending ? 'Conferir cessão pendente' : 'Ceder espaço'}
        </Button>
      ) : (
        <small className="cession-reason">{reason}</small>
      )}
      {open && (
        <CreateCession
          {...scope}
          key={user.id}
          projectId={projectId}
          operatorId={user.id}
          initialLotIds={[lot.id]}
          onClose={() => {
            setOpen(false);
            requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
          }}
          onRegistered={(id) => {
            setOpen(false);
            scope.onRegistered(id);
          }}
        />
      )}
    </>
  );
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function CreateCession({
  projectId,
  operatorId,
  lots,
  entities,
  initialLotIds,
  onClose,
  onRegistered,
}: Scope & {
  projectId: string;
  operatorId: string;
  initialLotIds: string[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const { eligible, query } = useLotEligibility(projectId, true);
  const [retry, setRetry] = useState(() => pendingCession(projectId, operatorId));
  const [selected, setSelected] = useState(() => new Set(retry?.lots ?? initialLotIds));
  const [beneficiary, setBeneficiary] = useState(retry?.beneficiary ?? '');
  const [exhibitor, setExhibitor] = useState<string | null>(retry?.exhibitor ?? null);
  const [purpose, setPurpose] = useState(retry?.purpose ?? '');
  const [fair, setFair] = useState(retry?.fair ?? false);
  const [search, setSearch] = useState('');
  const [book, setBook] = useState(false);
  const [review, setReview] = useState(!!retry);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const records = useMemo(() => {
    const index = buildCommercialMapSegmentIndex(entities, lots);
    const byId = new Map(entities.map((e) => [e.id, e]));
    return lots
      .flatMap((lot) => {
        const entity = byId.get(lot.entityId);
        if (!entity || entity.projectId !== projectId || entity.isArchived) return [];
        const identity = resolveLotIdentity(
          lot,
          entity,
          byId.get(entity.parentEntityId ?? ''),
          index.get(entity.id)?.name,
        );
        return [
          {
            lot,
            label: identity.full,
            available: eligibleForCession(lot, eligible),
          },
        ];
      })
      .sort((a, b) =>
        a.lot.publicIdentifier.localeCompare(b.lot.publicIdentifier, 'pt-BR', {
          numeric: true,
        }),
      );
  }, [entities, lots, eligible, projectId]);
  const chosen = records.filter(({ lot }) => selected.has(lot.id));
  const candidates = records.filter(
    ({ lot, label, available }) =>
      available &&
      !selected.has(lot.id) &&
      normalize(lot.publicIdentifier + ' ' + label + ' ' + lot.displayName).includes(normalize(search)),
  );
  const name = fair ? 'Fenasoja' : beneficiary.trim();
  const ready =
    name.length > 0 &&
    !!purpose.trim() &&
    chosen.length > 0 &&
    chosen.length === selected.size &&
    chosen.every((l) => l.available);
  const area = chosen.every(({ lot }) => lot.officialAreaSqm != null)
    ? formatAreaSqmLabel(chosen.reduce((total, { lot }) => total + lot.officialAreaSqm!, 0))
    : 'Área a conferir';
  function changeStep(next: boolean) {
    setError('');
    setReview(next);
    requestAnimationFrame(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: 'start' });
    });
  }
  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  async function confirm() {
    if ((!ready && !retry) || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const intent = retry ?? {
        id: crypto.randomUUID(),
        projectId,
        operatorId,
        fair,
        beneficiary: name,
        exhibitor: fair ? null : exhibitor,
        purpose: purpose.trim(),
        lots: [...selected],
      };
      const id = await registerCession(intent);
      intent.lots.forEach((lotId) => useSalesStore.getState().removeLot(lotId));
      void scheduleCommercialMapRefresh(client);
      onRegistered(id);
    } catch (reason) {
      const pending = pendingCession(projectId, operatorId);
      setRetry(pending);
      if (!pending) {
        void scheduleCommercialMapRefresh(client);
        setError(reason instanceof Error ? reason.message : 'Não foi possível registrar a cessão.');
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting.current) onClose();
      }}
    >
      <DialogContent
        className="cession-dialog"
        closeDisabled={busy}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle ref={heading} tabIndex={-1}>
            {review ? 'Revisar cessão de espaços' : 'Venda não comercializável'}
          </DialogTitle>
          <DialogDescription>
            {review
              ? 'Estes lotes sairão da oferta comercial.'
              : 'Defina a destinação e confira os lotes antes de registrar.'}
          </DialogDescription>
        </DialogHeader>
        {review && (
          <section className="cession-document">
            <h3>{name}</h3>
            <p>{purpose}</p>
            <small>{fair ? 'Uso FENASOJA' : 'Espaço cedido a empresa ou instituição'}</small>
          </section>
        )}
        <section>
          <h3 aria-live="polite">
            {chosen.length} {chosen.length === 1 ? 'lote' : 'lotes'} · {area}
          </h3>
          <ul className="cession-lines">
            {chosen.map(({ lot, label, available }) => (
              <li key={lot.id}>
                <div>
                  <strong>{lot.publicIdentifier}</strong>
                  <small>{label}</small>
                  <small>
                    {formatAreaSqmLabel(lot.officialAreaSqm)} ·{' '}
                    {available ? 'Disponível' : retry ? 'Em conferência' : 'Indisponível'}
                  </small>
                </div>
                {review ? (
                  <span>R$ 0,00</span>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={'Remover ' + lot.publicIdentifier}
                    onClick={() => toggle(lot.id)}
                  >
                    <X />
                  </Button>
                )}
              </li>
            ))}
            {[...selected]
              .filter((id) => !chosen.some(({ lot }) => lot.id === id))
              .map((id) => (
                <li key={id}>
                  Lote fora do escopo atual
                  {!review && (
                    <Button variant="outline" onClick={() => toggle(id)}>
                      Remover
                    </Button>
                  )}
                </li>
              ))}
          </ul>
          {!review && (
            <details className="cession-expand" open={selected.size === 0 || undefined}>
              <summary>
                <ListPlus />
                Adicionar lotes
                <ChevronDown />
              </summary>
              <Input
                aria-label="Buscar lotes"
                placeholder="Quadra, lote ou código"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="cession-picker">
                {candidates.slice(0, 80).map(({ lot, label }) => (
                  <button type="button" key={lot.id} onClick={() => toggle(lot.id)}>
                    <strong>{lot.publicIdentifier}</strong>
                    <span>
                      {label} · {formatAreaSqmLabel(lot.officialAreaSqm)}
                    </span>
                  </button>
                ))}
                {!candidates.length && (
                  <p>
                    {query.isError ? 'Falha ao conferir lotes.' : 'Nenhum outro lote disponível nessa busca.'}
                  </p>
                )}
                {candidates.length > 80 && <small>Exibindo 80 de {candidates.length}. Refine a busca.</small>}
              </div>
            </details>
          )}
        </section>
        {review ? (
          <>
            <details className="cession-expand">
              <summary>
                <Tag />
                Valor original de tabela
                <ChevronDown />
              </summary>
              {chosen.map(({ lot: l }) => (
                <p key={l.id}>
                  <b>{l.publicIdentifier}</b> · Renovação{' '}
                  {formatBrl(l.originalCessionPricing?.renewal ?? l.officialPricing2028?.renovacaoTotal) ??
                    'Sob consulta'}{' '}
                  · 2ª etapa{' '}
                  {formatBrl(l.originalCessionPricing?.second ?? l.officialPricing2028?.segundaTotal) ??
                    'Sob consulta'}
                </p>
              ))}
            </details>
            <strong className="cession-total">Valor da cessão · R$ 0,00</strong>
            {retry ? (
              <p role="alert">
                Registro sem confirmação. Repita a mesma tentativa para conferir o resultado antes de editar.
              </p>
            ) : (
              !ready && <p role="alert">A disponibilidade mudou. Revise a seleção de lotes.</p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="cession-actions">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => (retry ? onClose() : changeStep(false))}
              >
                {retry ? 'Fechar' : 'Editar'}
              </Button>
              <Button disabled={busy || (!retry && !ready)} onClick={confirm}>
                {busy ? 'Registrando…' : retry ? 'Conferir registro' : 'Registrar e abrir contrato'}
              </Button>
            </div>
          </>
        ) : (
          <>
            <fieldset className="cession-mode">
              <legend>Destinação</legend>
              <label>
                <input type="radio" name="destination" checked={!fair} onChange={() => setFair(false)} />
                <Building2 />
                Espaço cedido a empresa ou instituição
              </label>
              <label>
                <input type="radio" name="destination" checked={fair} onChange={() => setFair(true)} />
                <Sprout />
                Uso FENASOJA
              </label>
            </fieldset>
            {fair ? (
              <p>
                Beneficiário · <strong>FENASOJA</strong>
              </p>
            ) : (
              <>
                <label>
                  Beneficiário
                  <Input
                    value={beneficiary}
                    maxLength={200}
                    onChange={(e) => {
                      setBeneficiary(e.target.value);
                      setExhibitor(null);
                    }}
                    placeholder="Nome da empresa ou instituição"
                  />
                </label>
                <Button variant="outline" onClick={() => setBook(true)}>
                  Selecionar do cadastro
                </Button>
                <ExhibitorBookDialog
                  open={book}
                  onOpenChange={setBook}
                  onSelect={(item) => {
                    setBeneficiary(item.tradeName || item.name);
                    setExhibitor(item.id);
                  }}
                />
              </>
            )}
            <label>
              Finalidade
              <Input
                required
                value={purpose}
                maxLength={500}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Nome do espaço, projeto ou atividade"
              />
            </label>
            <div className="cession-actions">
              <Button variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button disabled={!ready} onClick={() => changeStep(true)}>
                Revisar cessão · {chosen.length} lote
                {chosen.length === 1 ? '' : 's'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
