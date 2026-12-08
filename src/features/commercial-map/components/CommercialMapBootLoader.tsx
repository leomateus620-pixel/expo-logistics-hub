import { useSyncExternalStore } from 'react';
import { List } from 'lucide-react';
import { getCommercialMapBootSnapshot, subscribeCommercialMapBoot, type CommercialMapBootSnapshot } from '../utils/performanceDiagnostics';
import { useCommercialMapBootWait } from '../hooks/useCommercialMapBootWait';
import './commercial-map-boot-loader.css';

const milestones = [
  { label: 'Dados comerciais', weight: 23, keys: ['essential-data:ok', 'essential-data:cached', 'fixture-data-ready'] },
  { label: 'Estrutura do parque', weight: 32, keys: ['critical-scene:end'] },
  { label: 'Preparando visualização', weight: 30, keys: ['essential-scene:prepared'] },
  { label: 'Controles e navegação', weight: 15, keys: ['commercial-map-ready'] },
] as const;

export function commercialMapBootProgress(boot: CommercialMapBootSnapshot) {
  const done = milestones.map((stage) => stage.keys.some((key) => boot.marks[key] !== undefined));
  const progress = milestones.reduce((total, stage, index) => total + (done[index] ? stage.weight : 0), 0);
  return { done, progress, current: Math.max(0, done.indexOf(false)) };
}

/** CSS/SVG only. Percentages advance exclusively when the renderer/data report completion. */
export function CommercialMapBootLoader({ force = false, active = true, error, recovering = false, onRetry, onOpenList }: {
  force?: boolean; active?: boolean; error?: string; recovering?: boolean; onRetry?: () => void; onOpenList?: () => void;
}) {
  const boot = useSyncExternalStore(subscribeCommercialMapBoot, getCommercialMapBootSnapshot, getCommercialMapBootSnapshot);
  const { done, progress, current } = commercialMapBootProgress(boot);
  const failed = error || (boot.failed ? 'Não foi possível preparar o mapa. Tente novamente.' : null);
  const waiting = !boot.commercialMapReady || force;
  const stalled = useCommercialMapBootWait(`${boot.startedAt}:${boot.preparationAttempt}:${current}`,
    milestones[current].label, waiting && !failed && !recovering, active);
  if (!waiting && !error) return null;
  const canRetry = Boolean(failed || stalled);
  const showList = Boolean(onOpenList) && (done[0] || canRetry);
  let phase: string = milestones[current].label;
  if (current === 1 && boot.marks['critical-scene:start'] !== undefined) phase = 'Montando terreno, vias e lotes';
  if (current === 2 && boot.marks['texture-upload:start'] !== undefined) phase = 'Preparando as texturas do parque';
  return <section className="commercial-map-boot" aria-label="Carregamento do Mapa Comercial"
    data-map-boot={failed ? 'failed' : recovering ? 'recovering' : stalled ? 'slow' : 'loading'} data-map-boot-wait={stalled ? JSON.stringify(stalled) : undefined}>
    <div className="commercial-map-boot__glow" aria-hidden="true" />
    <div className="commercial-map-boot__content">
      <span className="commercial-map-boot__brand">FENASOJA <b>2028</b></span>
      <svg className="commercial-map-boot__map" viewBox="0 0 360 148" fill="none" aria-hidden="true">
        <path d="M26 115 72 34 158 20 240 31 334 93 265 135 125 129Z" />
        <path d="m61 91 221 20M84 48l205 45M115 33l-15 80M169 29l-13 90M219 38l-9 86M261 63l-6 57" />
        <path d="m114 54 33-3-4 31-34-2Zm57-7 35 4-4 33-35-3Zm53 16 25 8-3 18-25-3Z" className="commercial-map-boot__plots" />
        <circle cx="74" cy="111" r="4" /><circle cx="279" cy="93" r="4" />
      </svg>
      <span className="commercial-map-boot__eyebrow">GESTÃO TERRITORIAL</span>
      <h1>{failed ? 'Vamos tentar novamente' : 'Preparando o Mapa Comercial'}</h1>
      <p role="status" aria-live="polite">{failed || (recovering
        ? `Reconectando ao servidor… ${milestones[current].label}`
        : stalled
        ? 'O mapa está demorando mais que o esperado neste dispositivo. Você pode tentar novamente ou consultar a lista.'
        : phase)}</p>
      <div className="commercial-map-boot__meter" role="progressbar" aria-label="Preparação do mapa" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="commercial-map-boot__percentage">{progress}%</div>
      <ol>{milestones.map((stage, index) => <li key={stage.label} data-state={done[index] ? 'done' : current === index ? 'active' : 'pending'}>
        <span aria-hidden="true">{done[index] ? '✓' : current === index ? '●' : '○'}</span>{stage.label}
      </li>)}</ol>
      {(canRetry || showList) && <div className="commercial-map-boot__actions">
        {canRetry && <button type="button" onClick={onRetry ?? (() => window.location.reload())}>Tentar novamente</button>}
        {showList && <button type="button" onClick={onOpenList}><List aria-hidden="true" size={16} />Abrir lista</button>}
      </div>}
    </div>
  </section>;
}
