import { useState } from 'react';
import { useMapFeatures } from '../../preferences/mapPreferences';
import { LIGHT_LABELS, nextLight, visibleLight } from '../../state/lightClock';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import { FenasojaLightClockIcon } from './FenasojaMapIcons';
import './map-light-clock.css';

export function MapLightClock({
  compact = false,
  parkOwnsLight = false,
}: {
  compact?: boolean;
  parkOwnsLight?: boolean;
}) {
  const { night_enabled: nightEnabled } = useMapFeatures();
  const step = useCommercialMapStore((state) => state.lightStep);
  const advance = useCommercialMapStore((state) => state.advanceLight);
  const hydro = useCommercialMapStore((state) => state.hydrologicalModeActive);
  const [pulse, setPulse] = useState(0);
  const light = visibleLight(step);
  const current = `Luz: ${LIGHT_LABELS[light]}`;
  const next = `Próximo: ${LIGHT_LABELS[nextLight(step, nightEnabled)]}`;
  const owner = parkOwnsLight ? 'Parque de Diversões' : hydro ? 'Rede Hidrológica' : null;
  const label = owner ? `${current}. Relógio indisponível durante ${owner}. ${next}` : `${current}. ${next}`;

  return (
    <>
      <button
        type="button"
        className="map-light-clock"
        data-commercial-map-control="light-clock"
        data-light={light}
        data-night-enabled={nightEnabled}
        aria-label={label}
        title={compact ? label : undefined}
        aria-disabled={Boolean(owner)}
        onClick={() => {
          if (!owner) advance(nightEnabled);
          setPulse((n) => n + 1);
        }}
      >
        <FenasojaLightClockIcon light={light} pulse={owner ? 0 : pulse} />
        {!compact && (
          <span className="map-light-clock__copy" aria-hidden="true">
            <strong>{owner ? 'Luz em pausa' : current}</strong>
            <span>{owner ?? next}</span>
          </span>
        )}
      </button>
      <span className="sr-only" role="status" aria-atomic="true">
        {label}
      </span>
      {compact && pulse > 0 && (
        <span key={pulse} aria-hidden="true" className="map-light-clock__notice">
          {owner ? `Luz em pausa · ${owner}` : `${current} · ${next}`}
        </span>
      )}
    </>
  );
}
