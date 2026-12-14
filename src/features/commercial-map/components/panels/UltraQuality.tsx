import { lazy, Suspense, useId } from 'react';
import { Gauge } from 'lucide-react';
import { PARK_QUALITY_CHOICES, type ParkQualityPreference } from '../../state/parkAppearance';
import { requested, useUltraStatus, type UltraStatus } from '../../state/parkSession';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';

const HorizonTools = lazy(() => import('../../ultra-realistic/ultraPark')
  .then(module => ({ default: module.HorizonTools })));

function message(status: UltraStatus) {
  switch (status.phase) {
    case 'preparing':
      return { park: 'Preparando o parque', city: 'Carregando Santa Rosa', light: 'Preparando a iluminação' }[status.step];
    case 'refining': return 'Refinando o horizonte';
    case 'active':
      if (status.suspended) return 'Cenário pronto para a vista externa.';
      return status.degraded ? 'Alguns setores estão em resolução reduzida.' : 'Parque, cidade e horizonte em alta definição';
    case 'recovery': return {
      asset: 'Não foi possível carregar o cenário. O mapa continua disponível.',
      device: 'O dispositivo não conseguiu manter a qualidade Ultra Realista.',
      context: 'A conexão com a placa gráfica foi interrompida. Aguarde a recuperação do mapa.',
    }[status.reason];
    default: return '';
  }
}

export function ParkQualitySelector() {
  const quality = useCommercialMapStore(state => state.qualityPreference);
  const setQuality = useCommercialMapStore(state => state.setQualityPreference);
  const { session, status } = useUltraStatus();
  const id = useId();

  function change(value: string) {
    if (value === 'ultra-realistic') session?.start();
    else if (Object.prototype.hasOwnProperty.call(PARK_QUALITY_CHOICES, value)) {
      session?.stop();
      if (quality !== value) setQuality(value as ParkQualityPreference);
    }
  }

  return <>
    <label>
      <Gauge aria-hidden="true" />
      <span>Qualidade</span>
      <select value={requested(status) ? 'ultra-realistic' : quality} onChange={event => change(event.target.value)}
        aria-describedby={session && status.phase !== 'inactive' ? id : undefined}>
        {Object.entries(PARK_QUALITY_CHOICES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        {session && <option value="ultra-realistic">Ultra Realista</option>}
      </select>
    </label>
    {session && <div className="commercial-map-ultra-progress" data-phase={status.phase}>
      <span id={id} role="status" aria-atomic="true">{message(status)}
        {status.phase === 'preparing' && <small>Exibindo {PARK_QUALITY_CHOICES[quality]}</small>}
      </span>
      {(status.phase === 'preparing' || status.phase === 'refining') &&
        <button type="button" onClick={session.stop}>Cancelar</button>}
      {status.phase === 'recovery' && <button type="button" onClick={session.start}>Tentar novamente</button>}
    </div>}
    {session && (status.phase === 'refining' || (status.phase === 'active' && !status.suspended)) &&
      <Suspense fallback={null}><HorizonTools session={session} /></Suspense>}
  </>;
}

export function MapSourceCredit() {
  const { status } = useUltraStatus();
  const active = status.phase === 'refining' || status.phase === 'active';
  return <div className="commercial-map-source-credit">
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">Entorno © OpenStreetMap</a>
    {active && <> · <a href="/maps/ultra-realistic/creditos.html" target="_blank" rel="noreferrer">Fontes e licenças</a></>}
  </div>;
}
