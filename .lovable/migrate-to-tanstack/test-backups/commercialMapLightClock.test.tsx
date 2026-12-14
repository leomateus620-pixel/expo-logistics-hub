import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Color, DirectionalLight, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { MapLightClock } from '@/features/commercial-map/components/controls/MapLightClock';
import {
  blendLightColor,
  fitClockShadow,
  setSolarDirection,
} from '@/features/commercial-map/components/canvas/parkTwilight';
import {
  PARK_TWILIGHT,
  resolveCommercialMapShadowFrustum,
} from '@/features/commercial-map/data/commercialMapEnvironment';
import { DEFAULT_MAP_PREFERENCES, MapPreferencesContext } from '@/features/commercial-map/preferences/mapPreferences';
import { useCommercialMapStore as store } from '@/features/commercial-map/state/useCommercialMapStore';
import {
  advanceLightBlend,
  createLightBlend,
  lightBlendPending,
} from '@/features/commercial-map/utils/lightingTransition';

afterEach(() => {
  cleanup();
  store.setState(store.getInitialState(), true);
});

describe('Relógio de luz da Gestão', () => {
  it('distingue os dois Padrões, mantém foco e anuncia cada escolha', async () => {
    const user = userEvent.setup();
    render(<MapLightClock />);
    const clock = screen.getByRole('button', { name: 'Luz: Padrão. Próximo: Amanhecer' });
    await user.tab();
    for (const [key, current, next] of [
      ['{Enter}', 'Amanhecer', 'Padrão'],
      [' ', 'Padrão', 'Entardecer'],
      ['{Enter}', 'Entardecer', 'Noite'],
      [' ', 'Noite', 'Amanhecer'],
      [' ', 'Amanhecer', 'Padrão'],
    ]) {
      await user.keyboard(key);
      const name = `Luz: ${current}. Próximo: ${next}`;
      expect(clock).toHaveFocus();
      expect(clock).toHaveAccessibleName(name);
      expect(screen.getByRole('status')).toHaveTextContent(name);
      expect(store.getState().nightModeActive).toBe(current === 'Noite');
    }
  });

  it('pula Noite desabilitada mesmo com quatro cliques no mesmo lote de eventos', () => {
    render(
      <MapPreferencesContext.Provider value={{ ...DEFAULT_MAP_PREFERENCES, night_enabled: false }}>
        <MapLightClock compact />
      </MapPreferencesContext.Provider>,
    );
    const clock = screen.getByRole('button');
    act(() => {
      for (let i = 0; i < 3; i++) clock.click();
    });
    expect(clock).toHaveAccessibleName('Luz: Entardecer. Próximo: Amanhecer');
    act(() => clock.click());
    expect(store.getState()).toMatchObject({ nightModeActive: false, lightStep: 'dawn' });
  });

  it('reserva o controle durante a apresentação local e a leitura técnica', () => {
    const view = render(<MapLightClock parkOwnsLight />);
    const clock = screen.getByRole('button');
    act(() => clock.click());
    expect(clock).toHaveAccessibleName(/indisponível durante Parque de Diversões/);
    view.rerender(<MapLightClock />);
    act(() => store.getState().setHydrologicalModeActive(true));
    act(() => clock.click());
    expect(clock).toHaveAttribute('aria-disabled', 'true');
    expect(store.getState().lightStep).toBe('opening');
  });

  it('preserva seleção, câmera, chuva e posição no ciclo por escopo, interior e callback atrasado', () => {
    const s = store.getState();
    s.requestSunrise();
    const old = store.getState().sunriseSequence;
    s.setRainModeActive(true);
    s.setSelectedEntityId('Q-D-01');
    const before = store.getState();
    s.advanceLight(true);
    s.completeSunrise(old);
    expect(store.getState()).toMatchObject({
      lightStep: 'dawn',
      sunrisePhase: 'complete',
      rainModeActive: true,
      selectedEntityId: 'Q-D-01',
      cameraSequence: before.cameraSequence,
      sunriseSequence: old,
    });
    s.enterInterior('B1');
    s.advanceLight(true);
    s.switchInterior('B6');
    s.exitInterior();
    s.activateScope('another', null);
    expect(store.getState().lightStep).toBe('dawn');
    s.advanceLight(true);
    expect(store.getState().lightStep).toBe('day');
    s.toggleNightMode();
    expect(store.getState().lightStep).toBe('night');
    s.advanceLight(true);
    expect(store.getState().lightStep).toBe('dawn');
  });

  it('interrompe na cor visível, ignora tempo oculto e estaciona sem erro acumulado', () => {
    const b = createLightBlend('day');
    advanceLightBlend(b, 'dawn', 20, false);
    expect(b.elapsed).toBe(0.05);
    const partial = b.dawn;
    advanceLightBlend(b, 'dusk', 0, false);
    expect(b.dawn).toBe(partial);
    expect(b.dusk).toBe(0);
    for (let i = 0; i < 50; i++) advanceLightBlend(b, 'dusk', 1 / 60, false);
    expect(b).toMatchObject({ dawn: 0, dusk: 1 });
    expect(lightBlendPending(b)).toBe(false);
    expect(advanceLightBlend(b, 'dusk', 1, false)).toBe(false);
    advanceLightBlend(b, 'day', 0, true);
    expect(b).toMatchObject({ dawn: 0, dusk: 0 });
    const mixed = blendLightColor(new Color(0), 'sun', 0.5, 0.5);
    expect(mixed.r).toBeCloseTo(1);
    expect(mixed.g).toBeCloseTo((new Color(PARK_TWILIGHT.dawn.sun).g + new Color(PARK_TWILIGHT.dusk.sun).g) / 2);
  });

  it('inverte o lado do sol e mantém os oito cantos do parque dentro da sombra durante a troca', () => {
    const bounds = { centerX: 0, centerZ: 0, width: 176, depth: 106, maxHeight: 14, diagonal: 206 };
    const base = resolveCommercialMapShadowFrustum(bounds);
    const sun = new DirectionalLight();
    const c = sun.shadow.camera;
    const first = setSolarDirection(new Vector3(), 1, 0);
    const last = setSolarDirection(new Vector3(), 0, 1);
    expect(first.clone().setY(0).normalize().dot(last.clone().setY(0).normalize())).toBeCloseTo(-1);
    for (let i = 0; i <= 30; i++) {
      const dir = setSolarDirection(new Vector3(), 1 - i / 30, i / 30);
      expect(dir.length()).toBeCloseTo(1);
      expect(dir.y).toBeGreaterThan(0.12);
      fitClockShadow(sun, dir, bounds, base, 1);
      c.position.copy(dir).multiplyScalar(base.distance);
      c.lookAt(0, 0, 0);
      c.updateMatrixWorld();
      for (const x of [-88, 88])
        for (const z of [-53, 53])
          for (const y of [0, 14]) {
            const point = new Vector3(x, y, z).project(c);
            expect(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))).toBeLessThan(1);
          }
    }
    fitClockShadow(sun, setSolarDirection(new Vector3(), 0, 0), bounds, base, 0);
    expect([c.right, c.top, c.near, c.far]).toEqual([base.halfWidth, base.halfHeight, base.near, base.far]);
  });
});
