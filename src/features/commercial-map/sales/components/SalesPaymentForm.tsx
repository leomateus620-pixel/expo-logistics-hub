import { useRef, useState } from 'react';
import { CalendarDays, Check, RefreshCw, Undo2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCents, salePaymentAmounts } from '../salesMoney';
import {
  buildMonthlyDraftSchedule, conflictingDueDates, DEFAULT_INSTALLMENT_START, draftsSumCents, dueDateSnapshot,
  formatIsoDateBr, isValidIsoDate, redistribute, rescheduleMonthlyDates, resizeMonthlySchedule,
} from '../salesInstallments';
import type { SalesFeesDraft, SalesInstallmentDraft, SalesPaymentDraft, SalesPaymentMethod } from '../salesTypes';
import { MAX_INSTALLMENTS, SALES_PAYMENT_METHODS, SALES_PAYMENT_METHOD_LABELS, feesTotalCents } from '../salesTypes';
import { MoneyInput } from './MoneyInput';

interface Props {
  value: SalesPaymentDraft;
  onChange: (value: SalesPaymentDraft) => void;
  fees: SalesFeesDraft;
  onFeesChange: (fees: SalesFeesDraft) => void;
  spacesCents: number;
  showErrors: boolean;
  fixedPackage?: boolean;
  manualScheduleOnly?: boolean;
}

const DATE_CONFLICT = 'Ajuste as parcelas em conflito. Cada vencimento deve ser posterior ao da parcela anterior.';

export function paymentErrors(value: SalesPaymentDraft, totalCents: number, manualScheduleOnly = false) {
  const n = value.installments.length;
  const diff = totalCents - draftsSumCents(value.installments);
  const monthly = value.paymentMethod === 'BOLETO_PARCELADO' && !manualScheduleOnly;
  let dates = null;
  if ((monthly && value.firstDueDateInput !== undefined) || value.installments.some((item) => !isValidIsoDate(item.dueDate))) {
    dates = 'Informe todos os vencimentos válidos.';
  } else if (monthly && conflictingDueDates(value.installments).size > 0) {
    dates = DATE_CONFLICT;
  }
  return {
    count: value.paymentMethod === 'BOLETO_PARCELADO'
      ? (n < 2 ? 'Informe a quantidade (mínimo 2) e toque em "Aplicar parcelas".' : n > MAX_INSTALLMENTS ? `O limite é de ${MAX_INSTALLMENTS} parcelas.` : null)
      : (n !== 1 ? 'Este método tem exatamente 1 parcela.' : null),
    dates,
    amounts: value.installments.every((item) => item.amountCents > 0) ? null : 'Cada parcela precisa ter valor maior que zero.',
    sum: diff === 0 ? null : diff > 0 ? `Faltam ${formatCents(diff)} para fechar o total.` : `As parcelas excedem o total em ${formatCents(-diff)}.`,
  };
}

const plural = (n: number) => `${n} parcela${n === 1 ? '' : 's'}`;
type ScheduleConfirmation = { restore: 'all' | number } | { method: SalesPaymentMethod };

export function SalesPaymentForm({ value, onChange, fees, onFeesChange, spacesCents, showErrors, fixedPackage, manualScheduleOnly }: Props) {
  const { installments, previousDueDates } = value;
  const single = value.paymentMethod !== 'BOLETO_PARCELADO';
  const monthly = !single && !manualScheduleOnly;
  const firstDueDate = installments[0]?.dueDate ?? '';
  const firstDateInput = value.firstDueDateInput ?? firstDueDate;
  const firstDateValid = isValidIsoDate(firstDateInput);
  const firstDateReady = value.firstDueDateInput === undefined && firstDateValid;
  const grossCents = spacesCents + feesTotalCents(fees);
  const isPix = value.paymentMethod === 'PIX';
  const { discountCents, totalCents } = salePaymentAmounts(grossCents, isPix);
  const errors = paymentErrors(value, totalCents, manualScheduleOnly);
  const sumCents = draftsSumCents(installments);
  const diff = totalCents - sumCents;
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [confirmation, setConfirmation] = useState<ScheduleConfirmation | null>(null);
  const confirmationFocus = useRef<{ trigger: HTMLElement; dateId?: string } | null>(null);
  const firstDueDateRef = useRef<HTMLInputElement>(null);
  const typingFirstDueDate = useRef(false);
  const [undoMessage, setUndoMessage] = useState('');
  const conflicts = monthly ? conflictingDueDates(installments) : new Set<number>();
  const retainedCount = installments.slice(1).filter((item) => item.dueDateMode !== 'MONTHLY').length;
  const updatedCount = previousDueDates ? installments.slice(1).filter((item, index) => item.dueDate !== previousDueDates[index + 1]?.dueDate).length : 0;
  const preservedCount = previousDueDates ? installments.slice(1).filter((item, index) => item.dueDateMode === 'CUSTOM'
    && item.dueDate === previousDueDates[index + 1]?.dueDate && previousDueDates[index + 1]?.dueDateMode === 'CUSTOM').length : 0;
  const restoresAll = confirmation && 'restore' in confirmation && confirmation.restore === 'all';
  const set = (patch: Partial<SalesPaymentDraft>) => onChange({ ...value, ...patch });

  const selectMethod = (method: SalesPaymentMethod) => {
    if (method === value.paymentMethod) return;
    setConfirmReplace(false);
    setUndoMessage('');
    const { totalCents: nextTotal } = salePaymentAmounts(grossCents, method === 'PIX');
    const dueDate = value.firstDueDateInput ?? installments[0]?.dueDate ?? DEFAULT_INSTALLMENT_START;
    if (method === 'BOLETO_PARCELADO') {
      const count = Math.min(MAX_INSTALLMENTS, Math.max(2, Math.floor(Number(value.countInput)) || 3));
      onChange({ paymentMethod: method, countInput: String(count), installments: buildMonthlyDraftSchedule(nextTotal, count, dueDate), manualAmounts: false });
      return;
    }
    // Consolida em uma única parcela (sem sobras no estado nem no envio).
    onChange({ paymentMethod: method, countInput: value.countInput, installments: [{ dueDate, amountCents: nextTotal }], manualAmounts: false });
  };

  const parsedCount = Math.floor(Number(value.countInput));
  const countValid = Number.isFinite(parsedCount) && parsedCount >= 2 && parsedCount <= MAX_INSTALLMENTS;
  const losesDates = countValid && installments.slice(parsedCount).some((item) => item.dueDateMode !== 'MONTHLY');
  const canApplyCount = countValid && parsedCount !== installments.length && (parsedCount < installments.length || firstDateReady);

  const applyCount = () => {
    if (!canApplyCount) return;
    if ((value.manualAmounts || losesDates) && !confirmReplace) { setConfirmReplace(true); return; }
    setConfirmReplace(false);
    setUndoMessage('');
    set({ installments: resizeMonthlySchedule(totalCents, installments, parsedCount), manualAmounts: false, previousDueDates: undefined });
  };

  const applyDates = (next: SalesInstallmentDraft[], firstDueDateInput?: string) => {
    setConfirmReplace(false);
    setUndoMessage('');
    set({ installments: next, firstDueDateInput, previousDueDates: dueDateSnapshot(installments) });
  };

  const editDate = (index: number, dueDate: string) => {
    if (monthly && index === 0) {
      setConfirmReplace(false);
      if (!isValidIsoDate(dueDate)) {
        set({ firstDueDateInput: dueDate });
      } else if (dueDate === firstDueDate) {
        set({ firstDueDateInput: undefined });
      } else {
        applyDates(rescheduleMonthlyDates(installments, dueDate));
      }
      return;
    }
    const next = installments.map((item, position) => position === index
      ? { ...item, dueDate, ...(monthly && { dueDateMode: 'CUSTOM' as const }) } : item);
    if (monthly) applyDates(next, value.firstDueDateInput);
    else set({ installments: next });
  };

  const editAmount = (index: number, amountCents: number) => {
    setConfirmReplace(false);
    set({ installments: installments.map((item, position) => position === index ? { ...item, amountCents, manualAmount: true } : item), manualAmounts: true });
  };

  const undoDates = () => {
    if (!previousDueDates) return;
    setConfirmReplace(false);
    set({ installments: installments.map((item, index) => ({ ...item, ...previousDueDates[index] })), previousDueDates: undefined, firstDueDateInput: undefined });
    setUndoMessage('Vencimentos anteriores restaurados. Valores mantidos.');
    firstDueDateRef.current?.focus({ preventScroll: true });
  };

  const requestRestore = (target: 'all' | number, trigger: HTMLElement) => {
    confirmationFocus.current = { trigger, dateId: `sales-due-${target === 'all' ? 0 : target}` };
    setConfirmation({ restore: target });
  };

  const lastDueDate = installments[installments.length - 1]?.dueDate ?? '';
  const dateUpdate = updatedCount === 0
    ? (previousDueDates?.[0]?.dueDate !== firstDueDate ? 'Primeiro vencimento atualizado.' : 'Sequência mensal atualizada.')
    : updatedCount === 1 ? '1 vencimento atualizado.' : `${updatedCount} vencimentos atualizados.`;

  return (
    <div className="sales-sheet-body">
      {!fixedPackage && <section className="sales-block" aria-labelledby="sales-fees-title">
        <h3 id="sales-fees-title">Taxas da venda</h3>
        <p className="sales-block__hint">Cobradas uma única vez nesta venda, independente da quantidade de espaços.</p>
        <div className="sales-fees-grid">
          <div className="sales-field">
            <label htmlFor="sales-fee-admin">Taxa administrativa</label>
            <MoneyInput id="sales-fee-admin" mode="reais" valueCents={fees.adminCents} onChange={(adminCents) => onFeesChange({ ...fees, adminCents })} />
          </div>
          <div className="sales-field">
            <label htmlFor="sales-fee-ppci">PPCI</label>
            <MoneyInput id="sales-fee-ppci" mode="reais" valueCents={fees.ppciCents} onChange={(ppciCents) => onFeesChange({ ...fees, ppciCents })} />
          </div>
          <div className="sales-field">
            <label htmlFor="sales-fee-cleaning">Limpeza ou licença</label>
            <MoneyInput id="sales-fee-cleaning" mode="reais" valueCents={fees.cleaningCents} onChange={(cleaningCents) => onFeesChange({ ...fees, cleaningCents })} />
          </div>
        </div>
        <dl className="sales-totals">
          <div><dt>Espaços</dt><dd>{formatCents(spacesCents)}</dd></div>
          <div><dt>Taxas</dt><dd>{formatCents(feesTotalCents(fees))}</dd></div>
        </dl>
      </section>}

      {!manualScheduleOnly && <section className="sales-block" aria-labelledby="sales-method-title">
        <h3 id="sales-method-title">Forma de pagamento</h3>
        <div className="sales-method-row">
          <div className="sales-segmented" role="radiogroup" aria-label="Forma de pagamento">
            {SALES_PAYMENT_METHODS.map((method) => (
              <button
                key={method}
                type="button"
                role="radio"
                aria-checked={value.paymentMethod === method}
                className={value.paymentMethod === method ? 'is-active' : ''}
                onClick={(event) => {
                  if (monthly && method !== value.paymentMethod && retainedCount > 0) {
                    confirmationFocus.current = { trigger: event.currentTarget };
                    setConfirmation({ method });
                  } else {
                    selectMethod(method);
                  }
                }}
              >
                {SALES_PAYMENT_METHOD_LABELS[method]}
              </button>
            ))}
          </div>
          {!single && (
            <div className="sales-count">
              <label htmlFor="sales-installment-count">Quantidade de parcelas</label>
              <div className="sales-count__row">
                <Input
                  id="sales-installment-count"
                  inputMode="numeric"
                  value={value.countInput}
                  onChange={(event) => { setConfirmReplace(false); set({ countInput: event.target.value.replace(/\D+/g, '').slice(0, 2) }); }}
                  onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyCount(); } }}
                />
                <Button type="button" variant="outline" className="h-10 rounded-lg" disabled={!canApplyCount} onClick={applyCount}>
                  {confirmReplace ? 'Substituir ajustes' : 'Aplicar parcelas'}
                </Button>
              </div>
              {!countValid && value.countInput !== '' && <span className="sales-field__error">Use de 2 a {MAX_INSTALLMENTS} parcelas.</span>}
              {confirmReplace && <span className="sales-field__warn" role="status">
                {value.manualAmounts && 'Os valores serão redistribuídos, incluindo os editados à mão. '}
                {losesDates && 'Vencimentos ajustados nas parcelas retiradas serão removidos. '}
                Toque de novo para confirmar.
              </span>}
            </div>
          )}
        </div>
        {isPix && <p className="sales-block__hint">10% de desconto sobre o valor dos espaços e das taxas.</p>}
      </section>}

      <section className="sales-block" aria-labelledby="sales-schedule-title">
        <div className="sales-installments-header">
          <h3 id="sales-schedule-title">{single ? 'Vencimento' : 'Parcelas'}</h3>
          {!monthly && <span>{plural(installments.length)}</span>}
        </div>
        <ol className={`sales-installments${monthly ? ' sales-installments--monthly' : ''}`} aria-label="Cronograma de parcelas">
          {installments.map((item, index) => {
            const first = monthly && index === 0;
            const conflict = conflicts.has(index);
            const invalid = first ? !firstDateValid : showErrors && !isValidIsoDate(item.dueDate);
            const updated = monthly && previousDueDates && item.dueDate !== previousDueDates[index]?.dueDate;
            const dateId = `sales-due-${index}`;
            return (
              <li className={`sales-installment-card${first ? ' sales-installment-card--first' : ''}${conflict ? ' has-date-conflict' : ''}`} key={index}>
                <span className="sales-installment-card__num">Parcela {String(index + 1).padStart(2, '0')}</span>
                <div className="sales-field">
                  <label className="sales-date-label" htmlFor={dateId}>
                    {first ? 'Primeiro vencimento' : 'Vencimento'}
                    {updated && <Check key={item.dueDate} className="sales-date-updated" aria-hidden="true" />}
                  </label>
                  <Input
                    ref={first ? firstDueDateRef : undefined}
                    id={dateId}
                    type="date"
                    value={first ? firstDateInput : item.dueDate}
                    aria-invalid={conflict || invalid || undefined}
                    aria-describedby={conflict ? 'sales-date-conflict' : first && !firstDateReady ? 'sales-first-date-message' : undefined}
                    onChange={(event) => {
                      if (first && typingFirstDueDate.current) {
                        set({ firstDueDateInput: event.target.value });
                      } else {
                        editDate(index, event.target.value);
                      }
                    }}
                    onKeyDown={first ? (event) => {
                      // O campo nativo pode informar um ano válido antes da digitação do último dígito.
                      if (/^\d$/.test(event.key) || event.key === 'Backspace' || event.key === 'Delete') {
                        typingFirstDueDate.current = true;
                      } else if (event.key === 'Enter' && value.firstDueDateInput !== undefined) {
                        event.preventDefault();
                        typingFirstDueDate.current = false;
                        editDate(0, event.currentTarget.value);
                      }
                    } : undefined}
                    onPointerDown={first ? () => { typingFirstDueDate.current = false; } : undefined}
                    onBlur={first ? (event) => {
                      typingFirstDueDate.current = false;
                      if (value.firstDueDateInput !== undefined) editDate(0, event.currentTarget.value);
                    } : undefined}
                  />
                </div>
                <div className="sales-field">
                  <label htmlFor={`sales-amount-${index}`}>Valor</label>
                  {single ? (
                    <output id={`sales-amount-${index}`} className="sales-installment-card__amount">{formatCents(item.amountCents)}</output>
                  ) : (
                    <MoneyInput id={`sales-amount-${index}`} valueCents={item.amountCents} onChange={(amountCents) => editAmount(index, amountCents)} />
                  )}
                </div>
                {first && <div className="sales-schedule-details">
                  <div className="sales-schedule-details__summary">
                    <span className="sales-schedule-mode"><CalendarDays size={14} aria-hidden="true" />Mensal automático</span>
                    <p>{plural(installments.length)}{firstDateReady && isValidIsoDate(lastDueDate) && ` · de ${formatIsoDateBr(firstDueDate)} a ${formatIsoDateBr(lastDueDate)}`}</p>
                  </div>
                  {!firstDateReady && <p className={invalid ? 'sales-field__error' : undefined} id="sales-first-date-message">
                    {invalid ? 'Informe um primeiro vencimento válido.' : 'Pressione Enter ou saia do campo para aplicar a data digitada.'}
                  </p>}
                  {conflicts.size > 0 && <p className="sales-field__error" id="sales-date-conflict" role="alert">{DATE_CONFLICT}</p>}
                  <div className="sales-schedule-details__actions">
                    <p role="status">
                      {previousDueDates && `${dateUpdate} Valores mantidos.`}
                      {preservedCount > 0 && (preservedCount === 1 ? ' 1 data personalizada preservada.' : ` ${preservedCount} datas personalizadas preservadas.`)}
                      {undoMessage}
                    </p>
                    {previousDueDates && <Button type="button" variant="ghost" className="sales-link" onClick={undoDates}>
                      <Undo2 size={14} aria-hidden="true" />Desfazer
                    </Button>}
                    {retainedCount > 0 && <Button type="button" variant="ghost" className="sales-link" disabled={!firstDateReady}
                      onClick={(event) => requestRestore('all', event.currentTarget)}>
                      <RefreshCw size={14} aria-hidden="true" />Restaurar sequência mensal
                    </Button>}
                  </div>
                </div>}
                {monthly && !first && (item.dueDateMode !== 'MONTHLY' || conflict) && <div className="sales-date-exception">
                  {conflict && <span className="sales-field__error">Vencimento em conflito</span>}
                  {item.dueDateMode !== 'MONTHLY' && <>
                    <span>{item.dueDateMode === 'CUSTOM' ? 'Personalizada' : 'Data mantida'}</span>
                    <Button type="button" variant="ghost" className="sales-link" disabled={!firstDateReady}
                      onClick={(event) => requestRestore(index, event.currentTarget)}>Voltar ao mensal</Button>
                  </>}
                </div>}
              </li>
            );
          })}
        </ol>
        <dl className="sales-totals" aria-live={isPix ? 'polite' : undefined}>
          {isPix && <>
            <div><dt>Total antes do desconto</dt><dd>{formatCents(grossCents)}</dd></div>
            <div><dt>Desconto Pix à vista (10%)</dt><dd>{formatCents(-discountCents)}</dd></div>
          </>}
          <div className="is-strong is-final"><dt>{isPix ? 'Total a pagar no Pix' : 'Total da venda'}</dt><dd>{formatCents(totalCents)}</dd></div>
          {!single && <div><dt>Soma das parcelas</dt><dd>{formatCents(sumCents)}</dd></div>}
          {diff !== 0 && (
            <div className="is-alert"><dt>{diff > 0 ? 'Falta ajustar' : 'Excedente'}</dt><dd>{formatCents(Math.abs(diff))}</dd></div>
          )}
        </dl>
        {!manualScheduleOnly && !single && diff !== 0 && (
          <Button type="button" variant="outline" className="h-10 rounded-lg" onClick={() => {
            setConfirmReplace(false);
            set({ installments: redistribute(totalCents, installments), manualAmounts: false });
          }}>
            <RefreshCw className="h-4 w-4" />Redistribuir valores
          </Button>
        )}
        {showErrors && Object.values(errors).filter((message) => message && message !== DATE_CONFLICT).map((message) => (
          <span key={message} className="sales-field__error">{message}</span>
        ))}
      </section>
      <AlertDialog open={confirmation !== null} onOpenChange={(next) => { if (!next) setConfirmation(null); }}>
        <AlertDialogContent onCloseAutoFocus={(event) => {
          const focus = confirmationFocus.current;
          if (!focus) return;
          event.preventDefault();
          const target = focus.trigger.isConnected ? focus.trigger : document.getElementById(focus.dateId ?? '');
          target?.focus({ preventScroll: true });
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmation && 'method' in confirmation ? 'Trocar forma de pagamento?' : 'Restaurar vencimentos mensais?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmation && 'method' in confirmation ? 'A troca mantém um único vencimento e remove os ajustes de data das outras parcelas.'
                : restoresAll ? 'As datas ajustadas serão substituídas pela sequência mensal do primeiro vencimento. Os valores serão mantidos.'
                  : 'A data desta parcela será substituída pelo vencimento mensal. O valor será mantido.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (!confirmation) return;
              if ('method' in confirmation) selectMethod(confirmation.method);
              else applyDates(rescheduleMonthlyDates(installments, firstDueDate, confirmation.restore));
            }}>{confirmation && 'method' in confirmation ? 'Trocar pagamento' : 'Restaurar'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
