import { matchesBuyerNames } from '../utils/buyerDisplayName';
import { memo, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { formatAreaSqmLabel, formatBrl } from '../utils/lotPricing2028';
import type { PublicLot } from './publicMapTypes';
import { resolveLotIdentity } from '../utils/lotIdentity';
import { publicAvailability, publicAvailabilityLabel, publicSecondStageOffer } from './publicAvailability';
import { STALLONNE_INCLUDED_LABEL } from '../utils/commercialPackage';
import type { PublicSoldCompanyGroup } from './publicSoldCompanies';

/** Lista acessível do mesmo escopo — nunca amplia para o parque inteiro. */
export const PublicLotList = memo(function PublicLotList({
  lots,
  selectedLotId,
  onSelect,
  areaName,
  companiesByEntityId,
  pricingInSheet = false,
}: {
  lots: PublicLot[];
  selectedLotId: string | null;
  onSelect: (lot: PublicLot, trigger: HTMLButtonElement) => void;
  areaName?: string | null;
  pricingInSheet?: boolean;
  companiesByEntityId?: ReadonlyMap<string, PublicSoldCompanyGroup>;
}) {
  const [term, setTerm] = useState('');
  const searchLabel = companiesByEntityId || lots.some((lot) => lot.availability === 'SOLD' && lot.buyerName) ? 'Buscar lote ou empresa nesta área' : 'Buscar lote nesta área';
  const filtered = useMemo(() => {
    if (!term.trim()) return lots;
    // Índice público: identificadores do lote + nome de exibição autorizado (já resolvido no servidor).
    return lots.filter((lot) => matchesBuyerNames(term, lot.displayName, lot.publicIdentifier, lot.lotNumber, lot.block, lot.cession?.beneficiary, lot.cession?.purpose,
      companiesByEntityId ? companiesByEntityId.get(lot.entityId)?.tradeName : lot.buyerName));
  }, [companiesByEntityId, lots, term]);

  return (
    <div className="public-map-list">
      <label className="public-map-list-search">
        <Search aria-hidden="true" />
        <input
          type="search"
          value={term}
          placeholder={searchLabel}
          aria-label={searchLabel}
          onChange={(event) => setTerm(event.target.value.toLocaleUpperCase('pt-BR'))}
        />
      </label>
      <ul>
        {filtered.map((lot) => {
          const company = lot.availability === 'SOLD' && !lot.packageRole && !lot.cession
            ? (companiesByEntityId ? companiesByEntityId.get(lot.entityId)?.tradeName : lot.buyerName) : null;
          const identity = resolveLotIdentity(lot, null, null, areaName);
          const offer = pricingInSheet ? null : publicSecondStageOffer(lot);
          const cession = [lot.cession?.beneficiary, lot.cession?.purpose].filter(Boolean).join(' · ');
          return <li key={lot.id}>
            <button
              type="button"
              aria-pressed={selectedLotId === lot.id}
              className={selectedLotId === lot.id ? 'is-selected' : ''}
              onClick={(event) => onSelect(lot, event.currentTarget)}
            >
              <span className="public-map-list-identity">
                <strong>{identity.title}</strong>
                {identity.location && <span>{identity.location}</span>}
              </span>
              <span className="public-map-details-badge" data-availability={publicAvailability(lot.availability, lot.cession)}
                data-fair-use={lot.cession?.marker === 'FENASOJA' || undefined}>{publicAvailabilityLabel(lot)}</span>
              <span className="public-map-list-size">{formatAreaSqmLabel(lot.officialAreaSqm) ?? 'Metragem não informada'}</span>
              {lot.packageRole === 'COMPONENT' && <small>{STALLONNE_INCLUDED_LABEL}</small>}
              {cession && <small>{cession}</small>}
              {offer && <small>{formatBrl(offer.total)} · Segunda Etapa</small>}
              {company && <small className="public-map-list-company">{company}</small>}
            </button>
          </li>;
        })}
        {filtered.length === 0 && <li className="public-map-list-empty">Nenhum lote encontrado nesta área.</li>}
      </ul>
    </div>
  );
});
