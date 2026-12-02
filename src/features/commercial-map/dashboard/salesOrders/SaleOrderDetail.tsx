import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Loader2, MapPinned, Paperclip, Pencil, ShieldAlert, Wallet } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { paymentMethodLabel } from '../../sales/salesTypes';
import { formatDashboardCurrency } from '../commercialDashboardFormatters';
import type { CommercialSalesOrdersSectionProps } from './CommercialSalesOrdersSection';
import { AttachOrderContractDialog } from './AttachOrderContractDialog';
import { PackageOrderRevision } from './PackageOrderRevision';
import { ReviseSaleOrderDialog } from './ReviseSaleOrderDialog';
import { SignedSaleActions } from './SignedSaleActions';
import { SaleOrderContract } from './SaleOrderContracts';
import { SaleOrderHistory } from './SaleOrderHistory';
import { describeSalesError, fetchSaleOrderDetail, uniqueContracts, type SaleContract, type SaleOrderSummary } from './salesOrdersService';
import { documentSummary, fmtSaleArea, fmtSaleDate, receiptSummary, saleDetailSummary, saleName, saleStateLabel, signatureSummary } from './salesOrdersPresentation';
import { useSalesOrdersUiStore, type SalesOrdersDetailTab, type SalesOrdersRecordIdentity } from './useSalesOrdersUiStore';
import { refreshLotContractHistory, scheduleCommercialMapRefresh } from '../../queries/commercialMapRefresh';
import { foodPointQuantityLabel } from '../../utils/lotPricing2028';
import { packageIncludedPoints } from '../../utils/commercialPackage';
import { PixContractPayment } from './PixContractPayment';

const ITEM_STATE_LABEL: Record<string, string> = {
  PENDING_SIGNATURE: 'Venda em aberto', SIGNED: 'Vendido · assinatura confirmada',
  CANCELLED: 'Cancelado', LEGACY_UNVERIFIED: 'Legado sem comprovação',
};
const INSTALLMENTS_PER_PAGE = 8;
const moneyValue = (value: unknown) => value == null || value === '' ? null : Number(value);

// A troca de aba atualiza o contexto do Radix sem reconstruir os dados e o JSX do pedido.
function SaleOrderDetailTabs({ children, onReady, readyData }: { children: ReactNode; onReady: () => void; readyData: object }) {
  const detailTab = useSalesOrdersUiStore((state) => state.detailTab);
  const setDetailTab = useSalesOrdersUiStore((state) => state.setDetailTab);
  // Só restaura a origem quando a aba e os controles do detalhe já existem no DOM.
  useLayoutEffect(() => { onReady(); }, [detailTab, onReady, readyData]);
  return <Tabs className="cso-detail-tabs" value={detailTab} onValueChange={(value) => setDetailTab(value as SalesOrdersDetailTab)}>{children}</Tabs>;
}

export function SaleOrderDetail({ record, data, orgId, canManageContracts, canManageSales, onViewSale, scrollContainer, onReady }: CommercialSalesOrdersSectionProps & {
  record: SaleOrderSummary | SalesOrdersRecordIdentity; onReady: () => void;
}) {
  const queryClient = useQueryClient();
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState<{ contract: SaleContract | null } | null>(null);
  const [installmentPage, setInstallmentPage] = useState(0);
  const detail = useQuery({
    queryKey: ['commercial-sale-order-detail', record.recordId],
    queryFn: () => fetchSaleOrderDetail(record),
    staleTime: 30_000,
  });
  const lotIndex = useMemo(() => new Map(data.lots.map((lot) => [lot.id, lot])), [data.lots]);
  const entityIndex = useMemo(() => new Map(data.entities.map((entity) => [entity.id, entity])), [data.entities]);
  const locationOf = useCallback((lotId: string) => {
    const lot = lotIndex.get(lotId);
    const entity = lot ? entityIndex.get(lot.entityId) : undefined;
    if (!lot || !entity) return 'Fora do inventário carregado';
    if (lot.commercialPackageAnchorEntityId) {
      const anchor = entityIndex.get(lot.commercialPackageAnchorEntityId);
      return ['Gastronomia', anchor?.name].filter(Boolean).join(' · ');
    }
    const parent = entity.parentEntityId ? entityIndex.get(entity.parentEntityId) : null;
    if (parent) return parent.name || parent.publicIdentifier;
    return lot.block ? `Quadra ${lot.block}` : 'Área externa';
  }, [lotIndex, entityIndex]);
  const itemRows = detail.data?.items;
  const itemLocation = useCallback((item: NonNullable<typeof itemRows>[number]) => item.commercialUnit === 'FOOD_POINT'
    ? ['Gastronomia', item.structureName, item.structureIdentifier].filter(Boolean).join(' · ')
    : locationOf(item.lotId), [locationOf]);
  const itemPresentation = useMemo(() => {
    if (!itemRows) return null;
    const activeItems = itemRows.filter((item) => item.contractState !== 'CANCELLED');
    const groupedItems = new Map<string, typeof itemRows>();
    const itemIndex = new Map<string, (typeof itemRows)[number]>();
    itemRows.forEach((item) => {
      const location = itemLocation(item);
      const group = groupedItems.get(location) ?? [];
      group.push(item);
      groupedItems.set(location, group);
      if (!itemIndex.has(item.lotId) || item.contractState !== 'CANCELLED') itemIndex.set(item.lotId, item);
    });
    return {
      activeItems, groupedItems, itemIndex,
      activeSubtotal: activeItems.some((item) => item.itemTotal === null) ? null : activeItems.reduce((sum, item) => sum + (item.itemTotal ?? 0), 0),
      hasCancelled: activeItems.length !== itemRows.length,
      attachmentItems: activeItems.map((item) => ({ lotId: item.lotId,
        saleId: item.contractState === 'SIGNED' ? item.saleId : null, commercialUnit: item.commercialUnit,
        includedPoints: item.commercialUnit === 'FIXED_PACKAGE' ? packageIncludedPoints({ id: item.lotId }, data.lots) : undefined,
        label: `${item.displayName || item.publicIdentifier} · ${itemLocation(item)}` })),
    };
  }, [itemRows, itemLocation, data.lots]);
  const contractRows = detail.data?.contracts;
  const contracts = useMemo(() => contractRows ? uniqueContracts(contractRows) : null, [contractRows]);
  const installmentRows = detail.data?.installments;
  const receipts = useMemo(() => {
    const paid = installmentRows?.filter((item) => item.paidAt || item.paymentStatus === 'PAID') ?? [];
    return { count: paid.length, total: paid.reduce((sum, item) => sum + item.amount, 0) };
  }, [installmentRows]);
  const { recordId, orderId, saleId } = record;
  const currentRecord = useMemo(() => detail.data ? saleDetailSummary({ recordId, orderId, saleId }, detail.data) : null,
    [detail.data, recordId, orderId, saleId]);
  const labelOf = useCallback((lotId: string) => {
    const item = itemPresentation?.itemIndex.get(lotId);
    const label = item ? (item.displayName || item.publicIdentifier) : (lotIndex.get(lotId)?.displayName ?? 'Espaço');
    return `${label} · ${item ? itemLocation(item) : locationOf(lotId)}`;
  }, [itemPresentation, itemLocation, lotIndex, locationOf]);

  if (detail.isLoading) return <p className="cso-state" role="status"><Loader2 className="is-spinning" aria-hidden="true" />Carregando detalhes…</p>;
  if (detail.error) return <p className="cso-state is-error" role="alert">{describeSalesError(detail.error)}
    <button type="button" className="cso-link" onClick={() => detail.refetch()}>Tentar novamente</button></p>;
  if (!detail.data || !itemPresentation || !currentRecord) return null;
  const d = detail.data;
  const h = d.header;
  const pixTerms = Number(h.pixDiscountRate) === 10 && h.kind === 'ORDER' ? {
    reference: currentRecord.reference,
    gross: Number(h.spacesSubtotal) + Number(h.feesTotal),
    discount: Number(h.pixDiscountAmount),
    net: Number(h.negotiatedTotal),
  } : null;
  const { activeItems, activeSubtotal, hasCancelled, groupedItems, attachmentItems } = itemPresentation;
  const hasFood = d.items.some((item) => item.commercialUnit === 'FOOD_POINT');
  const onlyFood = activeItems.length > 0 && activeItems.every((item) => item.commercialUnit === 'FOOD_POINT');
  const hasPackage = activeItems.some((item) => item.commercialUnit === 'FIXED_PACKAGE');
  const hasPackageComponents = activeItems.some((item) => lotIndex.get(item.lotId)?.commercialPackageRole === 'COMPONENT');
  const principal = lotIndex.get(lotIndex.get(activeItems[0]?.lotId)?.commercialPackagePrincipalLotId ?? '');
  const canReconcile = canManageSales && canManageContracts && orgId && h.orderId && principal?.commercialPackageReconciliationPending
    && activeItems.length === 3 && activeItems.every((i) => i.contractState === 'SIGNED'
      && lotIndex.get(i.lotId)?.commercialPackagePrincipalLotId === principal.id);
  const installmentPages = Math.max(1, Math.ceil(d.installments.length / INSTALLMENTS_PER_PAGE));
  const currentInstallmentPage = Math.min(installmentPage, installmentPages - 1);
  const installments = d.installments.slice(currentInstallmentPage * INSTALLMENTS_PER_PAGE, (currentInstallmentPage + 1) * INSTALLMENTS_PER_PAGE);

  return <div className="cso-detail" data-sale-detail={record.recordId}>
    <header className="cso-detail-summary">
      <div className="cso-detail-identity"><h3 tabIndex={-1}>{saleName(currentRecord)}</h3><div className="cso-reference"><strong>{currentRecord.reference}</strong><span>{fmtSaleDate(currentRecord.createdAt)}</span><span>{saleStateLabel(currentRecord)}</span></div>
        <p className={`cso-summary-signature ${currentRecord.pendingCount > 0 ? 'is-wait' : ''}`}>{signatureSummary(currentRecord)}</p>
      </div>
      <div className="cso-detail-summary-numbers"><div><span>{onlyFood ? 'Pontos ativos' : 'Espaços ativos'}</span><strong>{activeItems.length}</strong></div><div className="cso-value"><span>Valor negociado</span><strong>{formatDashboardCurrency(moneyValue(h.negotiatedTotal))}</strong></div></div>
    </header>
    {canManageSales && h.orderId && !hasPackage && !hasPackageComponents && activeItems.some(i => i.contractState === 'SIGNED' && i.commercialUnit !== 'FOOD_POINT') &&
      <div className="cso-space-actions"><SignedSaleActions orderId={h.orderId} inventory={data} /></div>}
    <SaleOrderDetailTabs onReady={onReady} readyData={d}>
      <TabsList className="cso-tabs-list" aria-label="Assuntos da venda">
        <TabsTrigger className="cso-tab" value="overview">Visão geral</TabsTrigger>
        <TabsTrigger className="cso-tab" value="spaces">Espaços</TabsTrigger>
        <TabsTrigger className="cso-tab" value="finance">Financeiro</TabsTrigger>
        <TabsTrigger className="cso-tab" value="contracts">Contratos</TabsTrigger>
        <TabsTrigger className="cso-tab" value="history">Histórico</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="cso-tab-content">
        <div className="cso-overview-states">
          <div><FileText aria-hidden="true" /><span>Documentação</span><strong>{documentSummary(currentRecord)}</strong></div>
          <div><Wallet aria-hidden="true" /><span>Recebimentos</span><strong>{currentRecord.kind === 'ORDER' ? receiptSummary(currentRecord) : 'Consultar registro legado'}</strong></div>
        </div>
        <section className="cso-block"><h3>Dados da venda</h3><dl className="cso-exhibitor-data">
          <div><dt>Expositor</dt><dd>{h.buyerTradeName?.trim() || h.buyerName || '—'}</dd></div>
          {h.buyerTradeName?.trim() && <div><dt>Razão social</dt><dd>{h.buyerName || '—'}</dd></div>}
          {h.documentNumber && <div><dt>Documento</dt><dd>{h.documentNumber}</dd></div>}
          {h.email && <div><dt>E-mail</dt><dd>{h.email}</dd></div>}
          {h.phone && <div><dt>Telefone</dt><dd>{h.phone}</dd></div>}
          <div><dt>Forma de pagamento</dt><dd>{h.kind === 'ORDER' ? paymentMethodLabel(h.paymentMethod) : 'Registro legado'}</dd></div>
          <div><dt>Data do registro</dt><dd>{fmtSaleDate(currentRecord.createdAt)}</dd></div>
          {hasCancelled && <div><dt>Espaços cancelados</dt><dd>{d.items.length - activeItems.length} · preservados no histórico</dd></div>}
        </dl><p className="cso-note">Valor negociado, assinatura, documento anexado e recebimento são informações independentes.</p></section>
      </TabsContent>
      <TabsContent value="spaces" className="cso-tab-content">
        <section className="cso-block">
          <div className="cso-block-head"><h3>Espaços <span className="cso-count">{d.items.length}</span></h3><div className="cso-space-actions">
            <button type="button" className="cso-secondary" data-view-sale={record.recordId} disabled={currentRecord.lotIds.length === 0} onClick={() => {
              useSalesOrdersUiStore.getState().rememberOrigin(record.recordId, scrollContainer()?.scrollTop ?? 0);
              onViewSale(currentRecord, currentRecord.lotIds);
            }}><MapPinned aria-hidden="true" />{hasFood ? 'Ver espaços no mapa' : 'Ver lotes no mapa'}</button>
            {canReconcile && <button type="button" className="cso-view" onClick={() => setReconcileOpen(true)}>Conciliar contrato do parque</button>}
            {canManageSales && h.kind === 'ORDER' && h.orderId && activeItems.length > 0 && !hasPackage && !hasPackageComponents && <button type="button" className="cso-view cso-edit-lots" onClick={() => setReviseOpen(true)}><Pencil aria-hidden="true" />{hasFood ? 'Editar espaços' : 'Editar lotes'}</button>}
          </div></div>
          {Array.from(groupedItems, ([location, items]) => <div className="cso-space-group" key={location}>
            <h4>{location}<span>{items.every((item) => item.commercialUnit === 'FOOD_POINT')
              ? foodPointQuantityLabel(items.length) : `${items.length} ${items.length === 1 ? 'espaço' : 'espaços'}`}</span></h4>
            <ul className="cso-items">{items.map((item) => <li key={item.itemId ?? item.lotId} className={item.contractState === 'CANCELLED' ? 'is-cancelled' : ''}>
              <span className="cso-strong">{item.displayName || item.publicIdentifier}
                {item.commercialUnit === 'FIXED_PACKAGE' && <small className="cso-included-points">{packageIncludedPoints({ id: item.lotId }, data.lots).map((point) => point.label).join(' · ')}</small>}
              </span>
              {item.commercialUnit === 'FOOD_POINT'
                ? <span className="cso-item-area">{foodPointQuantityLabel(item.unitQuantity ?? 1)}</span>
                : item.commercialUnit === 'FIXED_PACKAGE' ? <span className="cso-item-area">1 pacote</span>
                  : <span className="cso-item-area" aria-label={`Área: ${fmtSaleArea(item.areaSnapshot)}`}>{fmtSaleArea(item.areaSnapshot)}</span>}
              <span className="cso-item-value" aria-label={`Valor registrado: ${formatDashboardCurrency(item.itemTotal)}`}>{formatDashboardCurrency(item.itemTotal)}</span>
              <span className={`cso-item-state ${item.contractState === 'PENDING_SIGNATURE' ? 'is-wait' : ''}`}>{ITEM_STATE_LABEL[item.contractState] ?? item.contractState}</span>
            </li>)}</ul>
          </div>)}
        </section>
      </TabsContent>
      <TabsContent value="finance" className="cso-tab-content">
        <div className="cso-detail-grid">
          <section className="cso-block"><h3>Valores e taxas</h3>
            {h.kind === 'ORDER' ? <dl className="cso-kv">
              <div><dt>Subtotal original dos espaços</dt><dd>{formatDashboardCurrency(moneyValue(h.spacesSubtotal))}</dd></div>
              <div><dt>Taxa administrativa</dt><dd>{formatDashboardCurrency(moneyValue(h.feeAdmin))}</dd></div>
              <div><dt>PPCI</dt><dd>{formatDashboardCurrency(moneyValue(h.feePpci))}</dd></div>
              <div><dt>Limpeza / licença</dt><dd>{formatDashboardCurrency(moneyValue(h.feeCleaning))}</dd></div>
              {pixTerms && <>
                <div><dt>Total antes do desconto</dt><dd>{formatDashboardCurrency(pixTerms.gross)}</dd></div>
                <div><dt>Desconto Pix à vista (10%)</dt><dd>{formatDashboardCurrency(-pixTerms.discount)}</dd></div>
              </>}
              <div className="is-total"><dt>{pixTerms ? 'Total líquido registrado' : 'Total registrado'}</dt><dd>{formatDashboardCurrency(moneyValue(h.negotiatedTotal))}</dd></div>
              {hasCancelled && <div><dt>Subtotal dos espaços ativos</dt><dd>{formatDashboardCurrency(activeSubtotal)}</dd></div>}
            </dl> : <dl className="cso-kv"><div className="is-total"><dt>Valor negociado (legado)</dt><dd>{formatDashboardCurrency(moneyValue(h.negotiatedTotal))}</dd></div><div><dt>Data da venda</dt><dd>{fmtSaleDate(h.saleDate)}</dd></div></dl>}
            {hasCancelled && <p className="cso-note">O total original e os espaços cancelados permanecem registrados. Alterações de lotes ficam disponíveis na aba Espaços.</p>}
          </section>
          <section className="cso-block"><h3>Parcelas e recebimentos</h3>
            {h.kind === 'ORDER' ? <>
              <dl className="cso-receipts"><div><dt>Recebido em parcelas</dt><dd>{formatDashboardCurrency(receipts.total)}</dd></div><div><dt>Parcelas recebidas</dt><dd>{receipts.count} de {d.installments.length}</dd></div></dl>
              <p className="cso-payment-method">{paymentMethodLabel(h.paymentMethod)} · {d.installments.length} parcela(s)</p>
              {d.installments.length > 0 && <div className="cso-installments-head" aria-hidden="true"><span>Nº</span><span>Vencimento</span><span>Valor</span><span>Situação</span></div>}
              <ol className="cso-installments" start={currentInstallmentPage * INSTALLMENTS_PER_PAGE + 1}>{installments.map((item) => <li key={item.number}>
                <span>{item.number}ª</span><span>{fmtSaleDate(item.dueDate)}</span><span>{formatDashboardCurrency(item.amount)}</span>
                <span className={`cso-payment-state ${item.paidAt || item.paymentStatus === 'PAID' ? 'is-paid' : ''}`}>{item.paidAt || item.paymentStatus === 'PAID' ? 'Recebida' : item.paymentStatus === 'CANCELLED' ? 'Cancelada' : 'Pendente'}{item.paidAt && <small>{fmtSaleDate(item.paidAt)}</small>}</span>
              </li>)}</ol>
              {d.installments.length === 0 && <p className="cso-note">Nenhuma parcela registrada neste pedido.</p>}
              {installmentPages > 1 && <nav className="cso-pager cso-installments-pager" aria-label="Páginas de parcelas"><span>{currentInstallmentPage * INSTALLMENTS_PER_PAGE + 1}–{Math.min((currentInstallmentPage + 1) * INSTALLMENTS_PER_PAGE, d.installments.length)} de {d.installments.length} parcelas</span><div>
                <button type="button" aria-label="Parcelas anteriores" disabled={currentInstallmentPage === 0} onClick={() => setInstallmentPage(currentInstallmentPage - 1)}>Anterior</button>
                <button type="button" aria-label="Próximas parcelas" disabled={currentInstallmentPage + 1 >= installmentPages} onClick={() => setInstallmentPage(currentInstallmentPage + 1)}>Próxima</button>
              </div></nav>}
              <p className="cso-note">Recebimentos acima consideram somente as parcelas registradas como recebidas.</p>
            </> : <p>Situação registrada: {h.paymentStatus ?? '—'} (venda legada sem parcelas)</p>}
          </section>
        </div>
      </TabsContent>
      <TabsContent value="contracts" className="cso-tab-content">
        <section className="cso-block"><div className="cso-block-head"><h3>Contratos {contracts && <span className="cso-count">{contracts.filter(c => c.isActive !== false).length}</span>}</h3>
          {canManageContracts && h.kind === 'ORDER' && orgId && activeItems.length > 0 && !hasPackageComponents && (!hasPackage || !contracts?.length) && <button type="button" className="cso-view" onClick={() => setAttachOpen({ contract: null })}><Paperclip aria-hidden="true" />Adicionar anexos</button>}
        </div>
          <p className="cso-contract-signature"><span>Assinatura dos espaços</span><strong>{signatureSummary(currentRecord)}</strong></p>
          {hasPackageComponents && <p className="cso-note">Os três pontos pertencem ao Parque Stallonne.</p>}
          {canReconcile && <button type="button" className="cso-view" onClick={() => setReconcileOpen(true)}>Conciliar contrato do parque</button>}
          {pixTerms && contracts !== null && <PixContractPayment terms={pixTerms} allowCopy={canManageContracts && h.status === 'CONFIRMED'} />}
          {contracts === null ? <p className="cso-state"><ShieldAlert aria-hidden="true" />Consulta de documentos restrita ao seu perfil.</p>
            : contracts.every(c => c.isActive === false) ? <p className="cso-state">Sem arquivo anexado.</p>
              : <ul className="cso-docs">{contracts.filter(c => c.isActive !== false).map((contract) => <SaleOrderContract key={contract.contractId} contract={contract}
                labelOf={labelOf} archiveOrderId={canManageContracts && !hasPackageComponents && !hasPackage ? h.orderId : null} showIdentifier={hasPackage} canReplace={canManageContracts && activeItems.length > 0 && !hasPackageComponents && contract.lotIds.length > 0 && (contract.scope === 'ORDER_ITEMS'
                  || activeItems.some((item) => item.commercialUnit === 'FOOD_POINT' && item.contractState === 'SIGNED'
                    && contract.lotIds.includes(item.lotId)))} onReplace={() => setAttachOpen({ contract })} />)}</ul>}
          <p className="cso-note">Arquivo anexado não comprova assinatura ou recebimento.</p>
        </section>
      </TabsContent>
      <TabsContent value="history" className="cso-tab-content">
        {contracts?.some(c => c.isActive === false) && <section className="cso-block"><h3>Anexos arquivados</h3>
          <ul className="cso-docs">{contracts.filter(c => c.isActive === false).map(c =>
            <SaleOrderContract key={c.contractId} contract={c} labelOf={labelOf} canReplace={false} onReplace={() => {}} />)}</ul></section>}
        {h.kind === 'ORDER' && h.orderId && canManageSales ? <SaleOrderHistory orderId={h.orderId} /> : <p className="cso-state">Registro legado: o histórico de revisões de pedidos não se aplica a esta venda.</p>}
      </TabsContent>
    </SaleOrderDetailTabs>
    {reconcileOpen && canReconcile && <PackageOrderRevision orgId={orgId} orderId={h.orderId}
      detail={d} onClose={() => setReconcileOpen(false)} onSaved={async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['commercial-sale-order-detail', record.recordId] }),
          queryClient.invalidateQueries({ queryKey: ['commercial-sale-orders'] }),
          queryClient.invalidateQueries({ queryKey: ['commercial-sale-order-revisions', h.orderId] }),
          refreshLotContractHistory(queryClient),
          scheduleCommercialMapRefresh(queryClient),
        ]);
      }} />}
    {reviseOpen && h.orderId && <ReviseSaleOrderDialog orderId={h.orderId} detail={d} lots={data.lots} entities={data.entities} locationOf={locationOf} onClose={() => setReviseOpen(false)} onSaved={async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-order-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-orders'] }),
        scheduleCommercialMapRefresh(queryClient),
      ]);
    }} />}
    {attachOpen && orgId && h.orderId && <AttachOrderContractDialog orgId={orgId} orderId={h.orderId} items={attachmentItems} contract={attachOpen.contract} pixTerms={pixTerms} onClose={() => setAttachOpen(null)} onAttached={async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-order-detail', record.recordId] }),
        queryClient.invalidateQueries({ queryKey: ['commercial-sale-orders'] }),
        refreshLotContractHistory(queryClient),
        scheduleCommercialMapRefresh(queryClient),
      ]);
    }} />}
  </div>;
}
