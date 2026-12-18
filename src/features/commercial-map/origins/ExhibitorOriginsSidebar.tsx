import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  Lock,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { formatCnpj } from './cnpj';
import { ORIGINS_DETAIL_PAGE_SIZE } from './originsService';
import type {
  MunicipalityDetailPayload,
  MunicipalityOriginSummary,
  OriginsConnectionMethod,
} from './types';

export interface ExhibitorOriginsSidebarProps {
  municipalities: readonly MunicipalityOriginSummary[];
  selectedMunicipality: MunicipalityOriginSummary | null;
  hoveredIbgeCode: string | null;
  connectionMethod: OriginsConnectionMethod;
  onSelectMunicipality: (ibgeCode: string | null) => void;
  onHoverMunicipality: (ibgeCode: string | null) => void;
  canViewDetails: boolean;
  canOpenSaleLinks: boolean;
  detailSearch: string;
  onDetailSearchChange: (value: string) => void;
  detailPage: number;
  onDetailPageChange: (page: number) => void;
  detailData?: MunicipalityDetailPayload;
  detailLoading: boolean;
  detailError: string | null;
  onRetryDetail: () => void;
  onOpenSaleOrder?: (orderId: string) => void;
  totalMunicipalitiesCount: number;
  isFiltered: boolean;
  onClearFilters: () => void;
}

function formatInt(n: number): string {
  return new Intl.NumberFormat('pt-BR').format(n);
}

function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km)) return '—';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(km)} km`;
}

export function ExhibitorOriginsSidebar({
  municipalities,
  selectedMunicipality,
  hoveredIbgeCode,
  connectionMethod,
  onSelectMunicipality,
  onHoverMunicipality,
  canViewDetails,
  canOpenSaleLinks,
  detailSearch,
  onDetailSearchChange,
  detailPage,
  onDetailPageChange,
  detailData,
  detailLoading,
  detailError,
  onRetryDetail,
  onOpenSaleOrder,
  totalMunicipalitiesCount,
  isFiltered,
  onClearFilters,
}: ExhibitorOriginsSidebarProps) {
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (selectedMunicipality) {
      detailHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [selectedMunicipality?.ibgeCode]);

  const maxCnpjs = municipalities.reduce((acc, m) => Math.max(acc, m.cnpjCount), 1);

  if (selectedMunicipality) {
    const totalRows = detailData?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalRows / ORIGINS_DETAIL_PAGE_SIZE));
    const currentPage = Math.min(detailPage, totalPages - 1);

    return (
      <section
        className="origins-panel origins-panel--detail"
        aria-label={`Detalhes de ${selectedMunicipality.name}/${selectedMunicipality.uf}`}
      >
        <div className="origins-detail-header">
          <button
            type="button"
            className="origins-detail-back"
            onClick={() => onSelectMunicipality(null)}
          >
            <ArrowLeft aria-hidden="true" />
            <span>Todos os municípios</span>
          </button>

          <div className="origins-detail-title-row">
            <h2 ref={detailHeadingRef} tabIndex={-1} className="origins-detail-title">
              {selectedMunicipality.name}/{selectedMunicipality.uf}
            </h2>
            {selectedMunicipality.isHeadquarters && (
              <span className="origins-hq-badge">Sede · Fenasoja</span>
            )}
          </div>

          <div className="origins-detail-chips">
            <span className="origins-detail-chip origins-detail-chip--primary">
              <strong>{formatInt(selectedMunicipality.cnpjCount)}</strong>{' '}
              {selectedMunicipality.cnpjCount === 1 ? 'CNPJ' : 'CNPJs'}
            </span>
            <span className="origins-detail-chip">
              <strong>{formatInt(selectedMunicipality.lotCount)}</strong>{' '}
              {selectedMunicipality.lotCount === 1 ? 'lote' : 'lotes'}
            </span>
            <span className="origins-detail-chip">
              <strong>{formatInt(selectedMunicipality.orderCount)}</strong>{' '}
              {selectedMunicipality.orderCount === 1 ? 'pedido' : 'pedidos'}
            </span>
            {!selectedMunicipality.isHeadquarters && (
              <span className="origins-detail-chip">
                {selectedMunicipality.roadDistanceKm !== null
                  ? `${formatKm(selectedMunicipality.roadDistanceKm)} rod. · ${formatKm(selectedMunicipality.geodesicDistanceKm)} reta`
                  : `${formatKm(selectedMunicipality.geodesicDistanceKm)} linha reta`}
              </span>
            )}
          </div>
        </div>

        {!canViewDetails ? (
          <div className="origins-detail-restricted" role="status">
            <Lock aria-hidden="true" />
            <div>
              <strong>Detalhe de CNPJs restrito</strong>
              <p>
                A relação de CNPJs e empresas que compõem este município exige permissão de Vendas e contratos. Os
                totais agregados seguem disponíveis no mapa.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="origins-detail-search">
              <Search className="origins-detail-search__icon" aria-hidden="true" />
              <input
                type="search"
                value={detailSearch}
                onChange={(e) => onDetailSearchChange(e.target.value)}
                placeholder="Filtrar por nome fantasia, razão social ou CNPJ"
                aria-label={`Buscar CNPJs em ${selectedMunicipality.name}/${selectedMunicipality.uf}`}
              />
              {detailSearch && (
                <button
                  type="button"
                  className="origins-detail-search__clear"
                  onClick={() => onDetailSearchChange('')}
                  aria-label="Limpar busca de CNPJ"
                >
                  <X aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="origins-detail-body">
              {detailLoading && !detailData ? (
                <div className="origins-detail-loading" role="status" aria-live="polite">
                  <div className="origins-skeleton-card" />
                  <div className="origins-skeleton-card" />
                  <div className="origins-skeleton-card" />
                  <span className="sr-only">Carregando CNPJs do município…</span>
                </div>
              ) : detailError ? (
                <div className="origins-detail-error" role="alert">
                  <p>{detailError}</p>
                  <button type="button" onClick={onRetryDetail}>
                    Tentar novamente
                  </button>
                </div>
              ) : !detailData || detailData.rows.length === 0 ? (
                <div className="origins-empty-state" role="status">
                  <Building2 aria-hidden="true" />
                  <p>
                    {detailSearch
                      ? 'Nenhum CNPJ encontrado para esse termo neste município.'
                      : 'Nenhum CNPJ confirmado encontrado para este município.'}
                  </p>
                </div>
              ) : (
                <ul className="origins-cnpj-list" aria-label={`CNPJs confirmados em ${selectedMunicipality.name}/${selectedMunicipality.uf}`}>
                  {detailData.rows.map((row) => {
                    const hasDistinctTrade =
                      Boolean(row.tradeName) &&
                      Boolean(row.legalName) &&
                      row.tradeName!.trim().toLowerCase() !== row.legalName!.trim().toLowerCase();
                    const primaryName = row.tradeName || row.legalName || row.displayName;

                    return (
                      <li key={row.cnpj} className="origins-cnpj-card">
                        <div className="origins-cnpj-card__top">
                          <div className="origins-cnpj-card__names">
                            <div className="origins-cnpj-card__trade-row">
                              <strong className="origins-cnpj-card__primary-name">{primaryName}</strong>
                              {row.tradeName && (
                                <span className="origins-cnpj-card__fantasy-tag">Nome fantasia</span>
                              )}
                            </div>
                            {hasDistinctTrade && (
                              <span className="origins-cnpj-card__legal-name">{row.legalName}</span>
                            )}
                          </div>
                          <span className="origins-cnpj-card__lots" title="Lotes confirmados vinculados a este CNPJ">
                            <strong>{formatInt(row.lotCount)}</strong>{' '}
                            {row.lotCount === 1 ? 'lote' : 'lotes'}
                          </span>
                        </div>

                        <div className="origins-cnpj-card__meta">
                          <code className="origins-cnpj-card__doc">{formatCnpj(row.cnpj)}</code>
                          <span className="origins-cnpj-card__orders-count">
                            {formatInt(row.orderCount)}{' '}
                            {row.orderCount === 1 ? 'pedido' : 'pedidos'}
                          </span>
                        </div>

                        {row.exhibitorDocumentDivergence && (
                          <div className="origins-cnpj-card__audit-flag" role="note">
                            <AlertTriangle aria-hidden="true" />
                            <span>CNPJ da contratação preservado · conferir divergência no cadastro do expositor</span>
                          </div>
                        )}

                        {canOpenSaleLinks && onOpenSaleOrder && row.orders.length > 0 && (
                          <div className="origins-cnpj-card__links">
                            {row.orders.slice(0, 3).map((ord) => (
                              <button
                                key={ord.orderId}
                                type="button"
                                className="origins-cnpj-card__sale-link"
                                onClick={() => onOpenSaleOrder(ord.orderId)}
                                aria-label={`Abrir venda ${ord.reference} (${ord.lotCount} ${ord.lotCount === 1 ? 'lote' : 'lotes'})`}
                              >
                                <span>{ord.reference}</span>
                                <ArrowUpRight aria-hidden="true" />
                              </button>
                            ))}
                            {row.orders.length > 3 && (
                              <span className="origins-cnpj-card__more-orders">
                                +{row.orders.length - 3} pedidos
                              </span>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {detailData && totalRows > ORIGINS_DETAIL_PAGE_SIZE && (
              <div className="origins-detail-pagination" aria-label="Paginação de CNPJs">
                <span className="origins-detail-pagination__info">
                  Página <strong>{currentPage + 1}</strong> de <strong>{totalPages}</strong> ·{' '}
                  {formatInt(totalRows)} CNPJs
                </span>
                <div className="origins-detail-pagination__actions">
                  <button
                    type="button"
                    disabled={currentPage <= 0}
                    onClick={() => onDetailPageChange(currentPage - 1)}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages - 1}
                    onClick={() => onDetailPageChange(currentPage + 1)}
                    aria-label="Próxima página"
                  >
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="origins-panel origins-panel--list" aria-label="Ranking de municípios expositores">
      <header className="origins-list-header">
        <div>
          <h2>Municípios de origem</h2>
          <p>
            {isFiltered ? (
              <>
                <strong>{formatInt(municipalities.length)}</strong> de {formatInt(totalMunicipalitiesCount)} no recorte
              </>
            ) : (
              <>
                <strong>{formatInt(municipalities.length)}</strong>{' '}
                {municipalities.length === 1 ? 'município localizado' : 'municípios localizados'} · ordem por CNPJs
              </>
            )}
          </p>
        </div>
        {isFiltered && (
          <button type="button" className="origins-list-clear" onClick={onClearFilters}>
            Limpar filtros
          </button>
        )}
      </header>

      {municipalities.length === 0 ? (
        <div className="origins-empty-state" role="status">
          <MapPin aria-hidden="true" />
          <p>
            {isFiltered
              ? 'Nenhum município corresponde aos filtros atuais.'
              : 'Nenhum município com CNPJ confirmado e endereço validado até o momento.'}
          </p>
          {isFiltered && (
            <button type="button" className="origins-empty-state__action" onClick={onClearFilters}>
              Mostrar todos os municípios
            </button>
          )}
        </div>
      ) : (
        <ul className="origins-municipality-list">
          {municipalities.map((mun, index) => {
            const sharePct = Math.max(4, Math.round((mun.cnpjCount / maxCnpjs) * 100));
            const isHovered = hoveredIbgeCode === mun.ibgeCode;
            const distanceValue =
              mun.isHeadquarters
                ? 'Sede'
                : connectionMethod === 'road' && mun.roadDistanceKm !== null
                  ? formatKm(mun.roadDistanceKm)
                  : formatKm(mun.geodesicDistanceKm);

            return (
              <li key={mun.ibgeCode}>
                <button
                  type="button"
                  className={`origins-municipality-row${mun.isHeadquarters ? ' is-hq' : ''}${isHovered ? ' is-hovered' : ''}`}
                  onClick={() => onSelectMunicipality(mun.ibgeCode)}
                  onMouseEnter={() => onHoverMunicipality(mun.ibgeCode)}
                  onMouseLeave={() => onHoverMunicipality(null)}
                  onFocus={() => onHoverMunicipality(mun.ibgeCode)}
                  onBlur={() => onHoverMunicipality(null)}
                >
                  <span className="origins-municipality-row__rank" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="origins-municipality-row__main">
                    <div className="origins-municipality-row__head">
                      <span className="origins-municipality-row__name">
                        {mun.name}
                        <span className="origins-municipality-row__uf">/{mun.uf}</span>
                      </span>
                      <strong className="origins-municipality-row__cnpjs">
                        {formatInt(mun.cnpjCount)}
                        <span> {mun.cnpjCount === 1 ? 'CNPJ' : 'CNPJs'}</span>
                      </strong>
                    </div>
                    <div className="origins-municipality-row__bar-row">
                      <span className="origins-municipality-row__bar-track" aria-hidden="true">
                        <span
                          className="origins-municipality-row__bar-fill"
                          style={{ width: `${sharePct}%` }}
                        />
                      </span>
                      <span className="origins-municipality-row__sub">
                        {formatInt(mun.lotCount)} {mun.lotCount === 1 ? 'lote' : 'lotes'} · {distanceValue}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
