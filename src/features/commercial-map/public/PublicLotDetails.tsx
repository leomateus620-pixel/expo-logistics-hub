import { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, Crosshair, List, Sprout, X } from 'lucide-react';
import { formatAreaSqmLabel, formatBrl, formatPricePerSqm } from '../utils/lotPricing2028';
import type { PublicLot } from './publicMapTypes';
import { resolveLotIdentity } from '../utils/lotIdentity';
import { publicAvailability, publicAvailabilityLabel, publicSecondStageOffer } from './publicAvailability';
import type { PublicSoldCompanyGroup } from './publicSoldCompanies';
import { STALLONNE_INCLUDED_LABEL } from '../utils/commercialPackage';

export const PublicLotDetails = memo(function PublicLotDetails({
  lot,
  onClose,
  compact = false,
  areaName,
  useCompanyIdentity = false,
  company,
  companyLogoUrl,
  onFocusCompany,
}: {
  lot: PublicLot;
  onClose: () => void;
  compact?: boolean;
  areaName?: string | null;
  useCompanyIdentity?: boolean;
  company?: PublicSoldCompanyGroup;
  companyLogoUrl?: string;
  onFocusCompany?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const detailsPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    setExpanded(false);
    closeButton.current?.focus({ preventScroll: true });
  }, [lot.id]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);

  const status = publicAvailability(lot.availability, lot.cession);
  const offer = publicSecondStageOffer(lot);
  const rate = offer?.perSqm == null ? null : formatPricePerSqm(offer.perSqm);
  const area = formatAreaSqmLabel(lot.officialAreaSqm) ?? 'Metragem não informada';
  const identity = resolveLotIdentity(lot, null, null, areaName);
  const location = [identity.location, identity.area].filter(Boolean).join(' · ');
  const cession = [lot.cession?.beneficiary, lot.cession?.purpose].filter(Boolean).join(' · ');
  const confirmedSale = lot.availability === 'SOLD' && !lot.packageRole && !lot.cession;
  const buyer = confirmedSale ? (useCompanyIdentity ? company?.tradeName : lot.buyerName)?.trim() : null;
  const logo = confirmedSale ? companyLogoUrl : undefined;
  const focusCompany = () => {
    if (expanded) {
      setExpanded(false);
      if (detailsPanel.current) detailsPanel.current.scrollTop = 0;
      expandButton.current?.focus({ preventScroll: true });
    }
    onFocusCompany?.();
  };

  return (
    <aside ref={detailsPanel} className={`public-map-details${compact ? ' is-compact' : ''}${expanded ? ' is-expanded' : ''}`} aria-label={identity.full}>
      <header>
        <div className="public-map-details-heading">
          <strong>{identity.title}</strong>
          <span className="public-map-details-badge" data-availability={status} data-fair-use={lot.cession?.marker === 'FENASOJA' || undefined}>
            {lot.cession?.marker === 'FENASOJA' && <Sprout aria-hidden="true" />}{publicAvailabilityLabel(lot)}</span>
          {location && <small>{location}</small>}
        </div>
        <button ref={closeButton} type="button" onClick={onClose} aria-label="Fechar ficha do lote">
          <X aria-hidden="true" />
        </button>
      </header>

      {status === 'AVAILABLE' && !lot.packageRole && <section className="public-map-details-offer" aria-label="Oferta da Segunda Etapa">
        {offer ? <div><small>Segunda Etapa</small><strong>{formatBrl(offer.total)}</strong>{rate && <small>{rate}</small>}</div>
          : <strong>Valor sob consulta</strong>}
        <div><small>Metragem oficial</small><strong>{area}</strong></div>
      </section>}

      {(status !== 'AVAILABLE' || lot.packageRole) && <dl className="public-map-details-size">
        <dt>Metragem oficial</dt><dd>{area}</dd>
      </dl>}

      {confirmedSale && (buyer || logo || company) && <section className="public-map-details-company" aria-label="Empresa">
        <h3>{logo && <img src={logo} alt={buyer ? '' : 'Marca da empresa'} />}
          {(buyer || company) && <span>{buyer || 'Empresa não informada'}</span>}</h3>
        {company && <ul aria-label="Lotes vinculados">
          {company.lots.map(member => {
            const linked = resolveLotIdentity(member, null, null, areaName);
            return <li key={member.id}>{[linked.title, linked.location].filter(Boolean).join(' · ')}</li>;
          })}
        </ul>}
        {company && onFocusCompany && <button type="button" onClick={focusCompany}>
          <Crosshair aria-hidden="true" />Enquadrar {company.lots.length === 1 ? 'lote' : 'lotes vinculados'}
        </button>}
      </section>}

      {compact && <button ref={expandButton} type="button" className="public-map-details-expand" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        <List aria-hidden="true" />{expanded ? 'Recolher ficha' : 'Expandir ficha'}<ChevronDown aria-hidden="true" />
      </button>}
      {lot.packageRole === 'COMPONENT' && <p className="public-map-details-note">{STALLONNE_INCLUDED_LABEL}</p>}
      {cession && <p className="public-map-details-note">{cession}</p>}
      <dl className="public-map-details-grid">
        {lot.isCovered != null && <div><dt>Coberto</dt><dd>{lot.isCovered ? 'Sim' : 'Não'}</dd></div>}
        {lot.isCorner != null && <div><dt>Esquina</dt><dd>{lot.isCorner ? 'Sim' : 'Não'}</dd></div>}
      </dl>

      {(lot.hasElectricity || lot.hasWater || lot.hasInternet || Boolean(lot.infrastructure?.length)) && (
        <section className="public-map-details-infra" aria-label="Infraestrutura">
          <h3>Infraestrutura</h3>
          <ul>
            {lot.hasElectricity && <li>Energia elétrica</li>}
            {lot.hasWater && <li>Água</li>}
            {lot.hasInternet && <li>Internet</li>}
            {lot.infrastructure?.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      )}
    </aside>
  );
});
