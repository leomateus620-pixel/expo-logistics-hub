import { statSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EARTH_RADIUS } from '@/features/alvorada/geo';
import { sampleOrbitalCamera } from '@/features/alvorada/orbitalCamera';
import { placeOrbitalRocket } from '@/features/alvorada/orbitalFlight';
import { getEarthTextureUrls } from '@/features/alvorada/earthAssets';

describe('passagem orbital da FENASOJA', () => {
  it.each([
    [1178, 429], [362, 350], [296, 352], [640, 220],
  ])('preserva a composição e a oclusão em %i × %i', (width, height) => {
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.08, 900);
    const ship = new THREE.Group();
    const target = new THREE.Vector3();
    const point = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const earth = new THREE.Sphere(new THREE.Vector3(), EARTH_RADIUS);
    const ray = new THREE.Ray();
    const phases = new Set<string>();
    let initialDistance = 0;
    for (let frame = 0; frame <= 330; frame++) {
      const time = frame / 100;
      camera.fov = sampleOrbitalCamera(time, width < 760, camera.position, target, camera.aspect);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      placeOrbitalRocket(ship, camera, time);
      if (!frame) initialDistance = camera.position.length();
      if (frame === 30) expect(initialDistance - camera.position.length()).toBeGreaterThan(0.2);
      if (time <= 0.5 || time >= 3.1) expect(ship.visible).toBe(false);
      if (!ship.visible) continue;

      const visible = [-0.5, 0, 0.5].map(x => {
        ship.localToWorld(point.set(x, 0, 0));
        // No nose or nozzle can cross the planet's surface.
        expect(point.length()).toBeGreaterThan(EARTH_RADIUS);
        direction.copy(point).sub(camera.position).normalize();
        ray.set(camera.position, direction);
        const blocked = ray.intersectsSphere(earth);
        point.project(camera);
        if (Math.max(Math.abs(point.x), Math.abs(point.y)) > 1) return 'outside';
        if (blocked) return 'hidden';
        return point.x < 0 ? 'left' : 'right';
      });
      if (visible.every(value => value === visible[0]) && visible[0] !== 'outside') {
        phases.add(visible[0]);
      }
    }
    expect([...phases]).toEqual(['left', 'hidden', 'right']);
  });

  it.each([true, false])('limita o peso do céu e do planeta, móvel=%s', (mobile) => {
    const urls = getEarthTextureUrls(mobile);
    const total = urls.reduce((sum, url) => sum + statSync('public' + url).size, 0);
    expect(new Set(urls).size).toBe(urls.length);
    expect(total).toBeLessThan(mobile ? 800_000 : 1_650_000);
  });
});
