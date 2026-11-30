import { OrderDocumentsContext } from './OrderDocumentsContext';
import { useContext, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Ban, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import type { CommercialMapData } from '../../types';
import { scheduleCommercialMapRefresh } from '../../queries/commercialMapRefresh';
import { useSaleInspectionStore } from '../../state/useSaleInspectionStore';
import { useSalesStore } from '../../sales/useSalesSelection';
import { formatDashboardCurrency as money } from '../commercialDashboardFormatters';
import { candidateDisabledReason, scopeForLot } from './saleLotRevisionSelection';
import { cancelEntireOrder, describeReviseError, fetchSaleOrderDetail, relocateSignedModules, type SaleOrderDetail } from './salesOrdersService';
import './signed-sale.css';

type Inventory = Pick<CommercialMapData, 'lots' | 'entities'>;
type Action = 'swap' | 'cancel';

export function SignedSaleActions({ orderId, inventory }: { orderId: string; inventory: Inventory }) {
  const [mode, setMode] = useState<Action | null>(null);
  const openDocuments = useContext(OrderDocumentsContext);
  return <>
    <Button size="sm" variant="outline" onClick={() => setMode('swap')}><ArrowLeftRight aria-hidden="true" />Trocar módulos</Button>
    <Button size="sm" variant="outline" onClick={() => setMode('cancel')}><Ban aria-hidden="true" />Cancelar venda</Button>
    {openDocuments && <Button size="sm" variant="outline" onClick={() => openDocuments(orderId)}><Paperclip aria-hidden="true" />Anexos da venda</Button>}
    {mode && <LoadSignedSaleDialog orderId={orderId} inventory={inventory} mode={mode} close={() => setMode(null)} />}
  </>;
}

function LoadSignedSaleDialog(props: { orderId: string; inventory: Inventory; mode: Action; close: () => void }) {
  const { orderId } = props;
  const detail = useQuery({
    queryKey: ['commercial-sale-order-detail', orderId],
    queryFn: () => fetchSaleOrderDetail({ orderId, saleId: null }),
  });
  return <SignedSaleDialog key={detail.data?.header.updatedAt || orderId} {...props} detail={detail.data} loadingError={detail.error} />;
}

function SignedSaleDialog({ orderId, inventory, detail, loadingError, mode, close }: {
  orderId: string; inventory: Inventory; detail?: SaleOrderDetail; loadingError: unknown; mode: Action; close: () => void;
}) {
  const [selection, setSelection] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const client = useQueryClient();
  const options = useMemo(() => {
    const scoped = new Map(inventory.lots.map(lot => [lot.id, scopeForLot(lot, inventory.entities)]));
    const available = inventory.lots.filter(lot => {
      const price = detail?.header.stage === 'RENOVACAO' ? lot.officialPricing2028?.renovacaoTotal : lot.officialPricing2028?.segundaTotal;
      return !lot.archivedAt && lot.commercialUnit !== 'FOOD_POINT' && !candidateDisabledReason(lot, price ?? null);
    }).sort((a,b) => (a.lotNumber ?? '').localeCompare(b.lotNumber ?? '', 'pt-BR', { numeric: true }));
    return { scoped, available };
  }, [inventory.lots, inventory.entities, detail?.header.stage]);
  const active = detail?.items.filter(i => i.itemId && i.contractState !== 'CANCELLED') ?? [];
  const swappable = active.filter(i => i.contractState === 'SIGNED' && i.commercialUnit !== 'FOOD_POINT' && i.commercialUnit !== 'FIXED_PACKAGE');
  const swaps = swappable.flatMap(i => selection[i.itemId!] ? [{ item_id: i.itemId!, lot_id: selection[i.itemId!] }] : []);
  const cancel = mode === 'cancel';
  const canSubmit = !loadingError && detail?.header.updatedAt && active.length && reason.trim() && (cancel || swaps.length);
  const submit = async () => {
    if (submitting.current || !canSubmit || !detail) return;
    submitting.current = true; setBusy(true); setError('');
    try {
      if (cancel) await cancelEntireOrder(orderId, detail.header.updatedAt, active.map(i => i.itemId!), reason.trim());
      else await relocateSignedModules(orderId, detail.header.updatedAt, swaps, reason.trim());
      const inspection = useSaleInspectionStore.getState();
      if (inspection.context?.recordId === orderId) {
        if (cancel) inspection.clear();
        else inspection.start({ ...inspection.context, lotIds: active.map(i => selection[i.itemId!] || i.lotId) });
      }
      swaps.forEach(pair => useSalesStore.getState().removeLot(pair.lot_id));
      void client.invalidateQueries({ queryKey: ['commercial-sale-order-revisions', orderId] });
      void scheduleCommercialMapRefresh(client);
      toast({ title: cancel ? 'Venda cancelada' : 'Troca de módulos registrada' });
      close();
    } catch (failure) {
      setError(describeReviseError(failure));
    } finally { setBusy(false); submitting.current = false; }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="commercial-sale-dialog" viewportClassName="z-[81]" overlayClassName="z-[80]" closeDisabled={busy} onKeyDown={e => e.stopPropagation()}>
      <DialogHeader><DialogTitle>{cancel ? 'Cancelar venda' : 'Trocar módulos'}</DialogTitle>
        <DialogDescription>{detail ? `${detail.header.buyerTradeName || detail.header.buyerName} · ${detail.header.reference}` : 'Consultando o pedido…'}</DialogDescription></DialogHeader>
      {loadingError ? <p role="alert">{describeReviseError(loadingError)}</p> : detail && <form className="signed-sale-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <div className="signed-sale-fields">
          <p><strong>Total contratado · {money(detail.header.negotiatedTotal)}</strong></p>
          {cancel ? <>
            <p>Os espaços abaixo serão liberados. As parcelas pendentes serão canceladas e os pagamentos recebidos continuarão no histórico.</p>
            <ul>{active.map(i => <li key={i.itemId}>{i.displayName || i.publicIdentifier} · {options.scoped.get(i.lotId)?.label}</li>)}</ul>
          </> : <>
            <p>Escolha o destino de cada módulo que deseja trocar. A assinatura, o valor de cada item e as parcelas serão preservados.</p>
            {swappable.map(i => {
              const scope = options.scoped.get(i.lotId);
              return <label key={i.itemId}>{i.displayName || i.publicIdentifier} · {scope?.label} · {money(i.itemTotal)}
                <select disabled={busy} value={selection[i.itemId!] || ''} onChange={e => setSelection({ ...selection, [i.itemId!]: e.target.value })}>
                  <option value="">Manter neste local</option>
                  {options.available.filter(lot => scope && options.scoped.get(lot.id)?.key === scope.key && options.scoped.get(lot.id)?.projectId === scope.projectId)
                    .map(lot => <option key={lot.id} value={lot.id} disabled={Object.values(selection).includes(lot.id) && selection[i.itemId!] !== lot.id}>
                      {lot.displayName || lot.publicIdentifier}</option>)}
                </select></label>;
            })}
          </>}
          <label>Motivo da {cancel ? 'operação' : 'troca'}<textarea required disabled={busy} value={reason} onChange={e => setReason(e.target.value)} /></label>
          {error && <p role="alert">{error}</p>}
        </div>
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={close}>Voltar</Button>
          <Button variant={cancel ? 'destructive' : 'default'} disabled={busy || !canSubmit}>{busy ? 'Salvando…' : cancel ? 'Confirmar cancelamento' : 'Confirmar troca'}</Button></DialogFooter>
      </form>}
    </DialogContent>
  </Dialog>;
}
