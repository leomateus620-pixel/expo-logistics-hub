import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  COMMERCIAL_MAP_QUALITY_SCENE_COMMIT_IDLE_MS,
  createCommercialMapFrameTimeWindow,
  createCommercialMapPixelRatioState,
  isCommercialMapAdaptiveQualitySamplingActive,
  isCommercialMapHeavyQualityGestureActive,
  recordCommercialMapAdaptiveFrame,
  resolveCommercialMapEffectQualityTier,
  shouldApplyCommercialMapPixelRatioNow,
  shouldDeferCommercialMapSceneQuality,
  updateCommercialMapPixelRatioState,
} from '@/features/commercial-map/utils/adaptiveQualityRuntime';
import { COMMERCIAL_MAP_ADAPTIVE_QUALITY_MIN_SAMPLED_FRAMES } from '@/features/commercial-map/utils/viewport';

const read = (path: string) => readFileSync(resolve(path), 'utf8');

describe('runtime de qualidade adaptativa do Mapa Comercial', () => {
  it('aplica o orçamento barato imediatamente ao reduzir e aguarda o tier de cena ao recuperar', () => {
    expect(resolveCommercialMapEffectQualityTier('MEDIUM', 'HIGH')).toBe('MEDIUM');
    expect(resolveCommercialMapEffectQualityTier('LOW', 'HIGH')).toBe('LOW');
    expect(resolveCommercialMapEffectQualityTier('HIGH', 'MEDIUM')).toBe('MEDIUM');
    expect(resolveCommercialMapEffectQualityTier('HIGH', 'HIGH')).toBe('HIGH');
  });
  it('fecha uma janela somente após frames suficientes e calcula a média real', () => {
    const window = createCommercialMapFrameTimeWindow();
    for (let frame = 1; frame < COMMERCIAL_MAP_ADAPTIVE_QUALITY_MIN_SAMPLED_FRAMES; frame += 1) {
      expect(recordCommercialMapAdaptiveFrame(window, 16)).toBeNull();
    }

    expect(recordCommercialMapAdaptiveFrame(window, 20)).toEqual({
      averageFrameTimeMs: (
        16 * (COMMERCIAL_MAP_ADAPTIVE_QUALITY_MIN_SAMPLED_FRAMES - 1) + 20
      ) / COMMERCIAL_MAP_ADAPTIVE_QUALITY_MIN_SAMPLED_FRAMES,
      sampledFrames: COMMERCIAL_MAP_ADAPTIVE_QUALITY_MIN_SAMPLED_FRAMES,
      p95FrameTimeMs: 16,
    });
    expect(window.elapsedMs).toBe(0);
    expect(window.sampledFrames).toBe(0);
  });

  it('preserva stalls ativos acima de 250 ms e rejeita apenas intervalos inválidos', () => {
    const window = createCommercialMapFrameTimeWindow();
    recordCommercialMapAdaptiveFrame(window, 17);
    recordCommercialMapAdaptiveFrame(window, 18);

    expect(recordCommercialMapAdaptiveFrame(
      window,
      500,
    )).toBeNull();
    expect(window.elapsedMs).toBe(535);
    expect(window.sampledFrames).toBe(3);
    expect(recordCommercialMapAdaptiveFrame(window, Number.NaN)).toBeNull();
    expect(recordCommercialMapAdaptiveFrame(window, 0)).toBeNull();
  });

  it('mede apenas quando mapa, documento e renderização contínua estão ativos', () => {
    expect(isCommercialMapAdaptiveQualitySamplingActive({
      mapActive: true,
      reducedGraphics: false,
      documentVisibilityState: 'visible',
      continuousRendering: true,
    })).toBe(true);

    for (const inactive of [
      { mapActive: false, reducedGraphics: false, documentVisibilityState: 'visible' as const, continuousRendering: true },
      { mapActive: true, reducedGraphics: false, documentVisibilityState: 'hidden' as const, continuousRendering: true },
      { mapActive: true, reducedGraphics: false, documentVisibilityState: 'visible' as const, continuousRendering: false },
    ]) {
      expect(isCommercialMapAdaptiveQualitySamplingActive(inactive)).toBe(false);
    }
    expect(isCommercialMapAdaptiveQualitySamplingActive({ mapActive: true, reducedGraphics: true, documentVisibilityState: 'visible', continuousRendering: true })).toBe(true);
  });

  it('integra pelo estado do R3F sem remount, timer paralelo ou reduced-motion', () => {
    const page = read('src/features/commercial-map/CommercialMapPage.tsx');
    const canvas = read('src/features/commercial-map/components/canvas/CommercialMapCanvas.tsx');
    const controller = read(
      'src/features/commercial-map/components/canvas/CommercialMapAdaptiveQuality.tsx',
    );

    expect(page).toContain("const show3D = workspaceMode === '3d' || Boolean(replay)");
    expect(page).toContain("active={show3D}");
    expect(canvas).toContain('<CommercialMapAdaptiveQualityController');
    expect(canvas).toContain("frameloop={presentationVisible ? 'demand' : 'never'}");
    expect(canvas).toContain('dpr={canvasState.current?.().viewport.dpr ?? initialPixelRatio}');
    expect(controller).toContain('const setDpr = useThree((state) => state.setDpr)');
    expect(controller).toContain('setDpr(nextDpr)');
    expect(controller).toContain('useFrame((_frameState, deltaSeconds) =>');
    expect(controller).toContain('sceneTier');
    expect(controller).toContain('idle-scene-commit');
    expect(controller).toContain(`setTimeout(() => {`);
    expect(controller).not.toMatch(/setInterval|requestAnimationFrame|prefers-reduced-motion|reducedMotion/);
  });

  it('adia alterações de DPR durante navegação e rebuild de cena para idle real', () => {
    expect(COMMERCIAL_MAP_QUALITY_SCENE_COMMIT_IDLE_MS).toBe(650);
    expect(isCommercialMapHeavyQualityGestureActive({
      cameraNavigating: true,
      lunarLaunchPhase: 'idle',
      lunarLaunchReturning: false,
    })).toBe(true);
    expect(isCommercialMapHeavyQualityGestureActive({
      cameraNavigating: false,
      lunarLaunchPhase: 'idle',
      lunarLaunchReturning: false,
    })).toBe(false);

    expect(shouldApplyCommercialMapPixelRatioNow({
      currentDpr: 1.75,
      nextDpr: 1.35,
      gestureActive: true,
    })).toBe(false);

    expect(shouldApplyCommercialMapPixelRatioNow({
      currentDpr: 1.35,
      nextDpr: 1.75,
      gestureActive: true,
    })).toBe(false);
    expect(shouldApplyCommercialMapPixelRatioNow({
      currentDpr: 1.35,
      nextDpr: 1.75,
      gestureActive: false,
    })).toBe(true);
    expect(shouldApplyCommercialMapPixelRatioNow({
      currentDpr: 1.35,
      nextDpr: 1.352,
      gestureActive: true,
    })).toBe(true);

    expect(shouldDeferCommercialMapSceneQuality({
      fromTier: 'HIGH',
      toTier: 'MEDIUM',
      gestureActive: true,
    })).toBe(true);
    expect(shouldDeferCommercialMapSceneQuality({
      fromTier: 'HIGH',
      toTier: 'ULTRA',
      gestureActive: true,
    })).toBe(true);
    expect(shouldDeferCommercialMapSceneQuality({
      fromTier: 'HIGH',
      toTier: 'MEDIUM',
      gestureActive: false,
    })).toBe(false);
  });

  it('mantém a resolução durante o gesto e aplica somente a base mais recente ao parar', () => {
    const state = createCommercialMapPixelRatioState(1.5);
    expect(updateCommercialMapPixelRatioState(state, true)).toBeNull();
    expect(updateCommercialMapPixelRatioState(state, true)).toBeNull();
    expect(updateCommercialMapPixelRatioState(state, true, 1.35)).toBeNull();
    expect(updateCommercialMapPixelRatioState(state, true, 1.2)).toBeNull();
    expect(state.baseDpr).toBe(1.2);
    expect(state.effectiveDpr).toBe(1.5);
    expect(updateCommercialMapPixelRatioState(state, false)).toBe(1.2);
    expect(updateCommercialMapPixelRatioState(state, false)).toBeNull();
  });

  it('retém mudanças de viewport e reduced graphics sem redimensionar por bordas de gestos repetidos', () => {
    const state = createCommercialMapPixelRatioState(1.25);
    for (let cycle = 0; cycle < 20; cycle += 1) {
      expect(updateCommercialMapPixelRatioState(state, true)).toBeNull();
      expect(updateCommercialMapPixelRatioState(state, true, 0.8)).toBeNull();
      expect(updateCommercialMapPixelRatioState(state, true, 1.25)).toBeNull();
      expect(updateCommercialMapPixelRatioState(state, false)).toBeNull();
    }
    expect(state).toEqual({ baseDpr: 1.25, effectiveDpr: 1.25, gestureActive: false });
  });

  it('preserva os diferentes orçamentos de resolução no início, durante e no fim do movimento', () => {
    for (const baseDpr of [0.65, 0.85, 1, 1.35, 1.75, 2]) {
      const state = createCommercialMapPixelRatioState(baseDpr);
      const changes: Array<number | null> = [];
      for (let cycle = 0; cycle < 20; cycle += 1) {
        changes.push(
          updateCommercialMapPixelRatioState(state, true),
          updateCommercialMapPixelRatioState(state, true),
          updateCommercialMapPixelRatioState(state, false),
        );
      }
      expect(changes).toEqual(Array(60).fill(null));
      expect(state).toEqual({ baseDpr, effectiveDpr: baseDpr, gestureActive: false });
    }
  });

  it('aplica a base diretamente em repouso, ignora valores inválidos e não faz writes redundantes', () => {
    const state = createCommercialMapPixelRatioState(1.5);
    expect(updateCommercialMapPixelRatioState(state, false, 0.8)).toBe(0.8);
    expect(updateCommercialMapPixelRatioState(state, false, Number.NaN)).toBeNull();
    expect(updateCommercialMapPixelRatioState(state, false, 0)).toBeNull();
    expect(updateCommercialMapPixelRatioState(state, false, 0.802)).toBeNull();
    expect(state.effectiveDpr).toBe(0.8);
    expect(state.baseDpr).toBe(0.802);
  });
});
