import { Color, Mesh, ShaderMaterial, Vector3, type Camera, type DirectionalLight, type Scene } from 'three';
import type { CommercialMapQualityTier } from '../utils/viewport';

// References are borrowed. No ownership of sky textures, renderer state or
// camera projection. Hydrology and interiors retain their normal lights.
export function regionalLight(scene: Scene) {
  const sky = scene.getObjectByName('CommercialMapPhysicalSunriseSky') as Mesh;
  const sun = scene.getObjectByName('CommercialMapAuthoritativeSunLight') as DirectionalLight;
  if (!(sky?.material instanceof ShaderMaterial) || !sun?.isDirectionalLight) throw new Error('Iluminação ausente');
  const source = sky.material.uniforms;
  const uniforms = {
    ultraSun: { value: new Vector3() },
    ultraRain: source.rainBlend,
    ultraNight: source.nightBlend,
    ultraTwilight: source.twilight,
    ultraHorizon: source.finalSunriseHorizon,
    ultraClockHorizon: source.clock_horizonCool,
    ultraNightHorizon: source.nightHorizon,
    ultraClouds: source.cloudNoise,
    ultraCloudStrength: { value: .12 },
    ultraColor: { value: new Color() },
    ultraEnergy: { value: 1 },
    tail: { value: 112 },
  };
  return {
    uniforms,
    update(camera: Camera, tier: CommercialMapQualityTier) {
      uniforms.ultraSun.value.copy(source.sunPosition.value).normalize();
      uniforms.ultraColor.value.copy(sun.color);
      uniforms.ultraEnergy.value = sun.intensity / 2.26;
      uniforms.ultraCloudStrength.value = tier === 'LOW' ? 0 : tier === 'MEDIUM' ? .085 : .165;
      const far = camera.projectionMatrix.elements[14] / (camera.projectionMatrix.elements[10] + 1);
      uniforms.tail.value = Math.min(far * .74, camera.position.length() + 112);
    },
  };
}

export type RegionalLight = ReturnType<typeof regionalLight>;
