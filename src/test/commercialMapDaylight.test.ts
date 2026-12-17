import { describe, expect, it } from 'vitest';
import { DirectionalLight, Vector3 } from 'three';
import { resolveCommercialMapSunriseFrame, resolveCommercialMapShadowFrustum } from '@/features/commercial-map/data/commercialMapEnvironment';
import { setSolarDirection } from '@/features/commercial-map/components/canvas/parkTwilight';

describe('park daylight', () => {
  it('uses one oblique key after opening, clock transitions and hydrology', () => {
    const day = new Vector3(...resolveCommercialMapSunriseFrame(1).direction);
    expect(day.length()).toBeCloseTo(1, 8);
    expect(day.x).toBeGreaterThan(.3);
    expect(day.z).toBeLessThan(-.5);
    expect(3 * Math.hypot(day.x, day.z) / day.y).toBeCloseTo(2.5173, 4);
    expect(resolveCommercialMapSunriseFrame(1, 'hydrological').direction).toEqual(day.toArray());
    expect(setSolarDirection(new Vector3(), 0, 0).distanceTo(day)).toBeLessThan(1e-8);
    expect(setSolarDirection(new Vector3(), 0, .00001).distanceTo(day)).toBeLessThan(.0001);
    expect(setSolarDirection(new Vector3(), .00001, 0).distanceTo(day)).toBeLessThan(.0001);
    expect(resolveCommercialMapSunriseFrame(0).direction[0]).toBe(0);
  });
  it('contains all corners throughout the turning sunrise, even on a long site', () => {
    const bounds = { width: 178, depth: 86, maxHeight: 12, centerX: 0, centerZ: 0 };
    const fit = resolveCommercialMapShadowFrustum(bounds);
    const camera = new DirectionalLight().shadow.camera;
    Object.assign(camera, {left:-fit.halfWidth, right:fit.halfWidth, top:fit.halfHeight,
      bottom:-fit.halfHeight, near:fit.near, far:fit.far});
    camera.updateProjectionMatrix();
    for (let i=0; i<=100; i++) {
      camera.position.set(...resolveCommercialMapSunriseFrame(i/100).direction).multiplyScalar(fit.distance);
      camera.lookAt(0,0,0);
      camera.updateMatrixWorld();
      for (const x of [-89,89]) for (const y of [0,12]) for (const z of [-43,43]) {
        const p = new Vector3(x,y,z).project(camera);
        expect(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))).toBeLessThan(1);
      }
    }
  });
});
