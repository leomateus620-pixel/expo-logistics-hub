/** Two positions share the same daylight. The entry position is visit-local. */
export type LightStep = 'opening' | 'dawn' | 'day' | 'dusk' | 'night';
export type ParkLight = Exclude<LightStep, 'opening'>;

export const LIGHT_LABELS = {
  dawn: 'Amanhecer',
  day: 'Padrão',
  dusk: 'Entardecer',
  night: 'Noite',
} as const satisfies Record<ParkLight, string>;

export function visibleLight(step: LightStep): ParkLight {
  return step === 'opening' ? 'day' : step;
}

export function nextLight(step: LightStep, nightEnabled: boolean): ParkLight {
  switch (step) {
    case 'opening':
    case 'night':
      return 'dawn';
    case 'dawn':
      return 'day';
    case 'day':
      return 'dusk';
    case 'dusk':
      return nightEnabled ? 'night' : 'dawn';
  }
}

/** Keep the existing subscribers (poles, signs and buildings) in the same commit. */
export function lightSelection(lightStep: LightStep) {
  return {
    lightStep,
    nightModeActive: lightStep === 'night',
    sunrisePhase: 'complete' as const,
    sunriseStartedAt: null,
  };
}
