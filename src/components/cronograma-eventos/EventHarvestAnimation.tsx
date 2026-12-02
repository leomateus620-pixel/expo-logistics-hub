import { memo } from 'react';
import { Check, Wheat } from 'lucide-react';
import type { HarvestCompletionPhase } from '@/hooks/useEventHarvestCompletion';

export const EventHarvestAnimation = memo(function EventHarvestAnimation({
  phase = 'harvesting', reducedMotion = false, compact = false,
}: { phase?: HarvestCompletionPhase; reducedMotion?: boolean; compact?: boolean }) {
  const saved = phase === 'harvesting';
  return (
    <span className="cronograma-harvest-animation" data-phase={phase} data-compact={compact || undefined}
      data-reduced-motion={reducedMotion || undefined} aria-hidden="true">
      {saved ? <Wheat aria-hidden="true" /> : <span className="cronograma-harvest-pending" />}
      <strong>{saved ? 'Concluído' : 'Salvando conclusão…'}</strong>
      {saved && <Check aria-hidden="true" />}
    </span>
  );
});
