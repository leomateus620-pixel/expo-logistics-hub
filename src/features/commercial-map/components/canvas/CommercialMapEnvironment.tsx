import { useParkStore } from "../../state/useCommercialMapStore";
import { duskHorizon, duskProjection, duskSky } from "./duskSky";
import {
  clockCloudProjection,
  clockCloudScattering,
  daylightClouds,
} from "./clockClouds";
import { useSceneResource } from "../../hooks/useSceneResource";
import { useNightMotion } from './useNightMotion';
import { useMapFeatures } from '../../preferences/mapPreferences';
import { blendLightColor, blendLightLevel, fitClockShadow, setSolarDirection } from './parkTwilight';
import { syncDaylightShadowWindow } from './daylightShadowWindow';
import { advanceLightBlend, createLightBlend, lightBlendPending, advanceSunrisePlayback, hasSunrisePlaybackFinished, updateSolarShadow } from '../../utils/lightingTransition';
import { commercialMapDiagnosticsEnabled } from '../../utils/performanceDiagnostics';
import { COMMERCIAL_MAP_CANONICAL_CONTENT, resolveCommercialMapExecutionPolicy, resolveCommercialMapPostProcessingExecutionBudget } from '../../utils/executionPolicy';
import { COMMERCIAL_MAP_QUALITY_EVENT } from '../../utils/adaptiveQualityRuntime';
import { isCommercialMapPostReady, isCommercialSceneCompiling } from '../../utils/sceneShaderWarmup';
import { advanceRainBlend, commercialRainRuntime } from '../../utils/rainRuntime';
import { markCommercialMapStage } from '../../utils/performanceDiagnostics';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { commercialMapFrameActivity, COMMERCIAL_MAP_ANIMATION, markCommercialMapPresentedFrame, requestCommercialMapAnimationFrame } from '../../utils/frameActivity';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import * as THREE from 'three';
import { COMMERCIAL_MAP_GROUND_ELEVATION } from '../../constants';
import { groundNoiseForMaterial } from './groundNoiseTexture';
import { useWarmParkTexture } from './warmParkTextures';
import { setParkGroundAppearance } from './parkGroundAppearance';
import { applyInteriorGroundMaterial } from './interiorGroundMaterial';
import { publishContinuousGround } from '../../utils/continuousGroundMaterial';
import {
  COMMERCIAL_MAP_ENVIRONMENT_CONFIG,
  COMMERCIAL_MAP_NIGHT_ATMOSPHERE,
  commercialMapSunriseDirection,
  resolveCommercialMapEnvironmentLayout,
  resolveCommercialMapShadowFrustum,
  resolveCommercialMapSunriseFrame,
  type CommercialMapEnvironmentExtent,
  type CommercialMapShadowFrustum,
  type CommercialMapEnvironmentMode,
  type CommercialMapSunriseFrame,
  type CommercialMapSunriseQualityTier,
} from '../../data/commercialMapEnvironment';
import {
  resolveCommercialMapCameraDistanceBounds,
  resolveCommercialMapEnvironmentQualityTier,
  type CommercialMapQualityTier,
} from '../../utils/viewport';
import {
  bindCommercialMapScreen,
  collectCommercialMapRenderTargets,
  validateCommercialMapRenderTargets,
} from '../../utils/renderingPresentation';
import {
  COMMERCIAL_MAP_RENDER_RETRY_EVENT,
  publishCommercialMapRenderHealth,
} from '../../utils/renderingHealth';
import {
  beginCommercialMapRenderTiming,
  endCommercialMapRenderTiming,
  disposeCommercialMapRenderTiming,
} from '../../utils/renderingTiming';
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import { useParkAppearance } from '../../state/parkAppearance';
import {
  openGroundTextureBundleForEntity,
  type OpenGroundSurfaceProfile,
} from './openGroundTextures';
import {
  applyTerrainMultiscaleDetail,
  resolveTerrainMultiscaleQualityOptions,
} from './terrainMaterial';
import { TerritorialEnvironment } from './TerritorialEnvironment';
import { EssentialSceneLayer } from './EssentialSceneLayer';
import type { UbiretamaRoadPresentation } from '../../utils/ubiretamaRoadPresentation';

interface CommercialMapEnvironmentProps {
  staticDaylight?: boolean;
  active?: boolean;
  extent: CommercialMapEnvironmentExtent;
  ubiretamaPresentation?: UbiretamaRoadPresentation | null;
  /**
   * Park-only box (no regional highways) that the shadow camera is fitted to.
   * Defaults to `extent` for callers that have no wider scene reach.
   */
  shadowExtent?: CommercialMapEnvironmentExtent;
  hydrologicalModeActive: boolean;
  reducedGraphics: boolean;
  adaptiveQualityTier?: CommercialMapQualityTier;
  /**
   * Target of the night blend. Global Night Mode and the amusement-park focus
   * both drive it; the environment eases towards the target instead of
   * switching, so sky, fog and lights darken together over ~1.5 s.
   */
  nightMode?: boolean;
}

const DAY_AMBIENT_COLOR = '#dbeaf2';
const SUNRISE_COLORS = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.colors;
const DAY_DISC = {
  core: new THREE.Color(SUNRISE_COLORS.sunCore),
  edge: new THREE.Color(SUNRISE_COLORS.sunEdge),
  corona: new THREE.Color(SUNRISE_COLORS.corona),
};
const CLASSIC_DAYLIGHT = {
  sun: new THREE.Color(COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.color),
  horizon: new THREE.Color(SUNRISE_COLORS.finalHorizon),
  upper: new THREE.Color(SUNRISE_COLORS.finalUpper),
};
const NATURAL_DAYLIGHT = {
  sun: new THREE.Color('#fff1d9'),
  horizon: new THREE.Color('#adc7ce'),
  upper: new THREE.Color('#4d97ce'),
  skyFill: new THREE.Color('#c2dcf5'),
  groundFill: new THREE.Color('#918576'),
};

type EnvironmentPalette = typeof COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.normal
  | typeof COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.hydrological;

type SunriseSky = Sky & {
  material: THREE.ShaderMaterial & {
    uniforms: Record<string, THREE.IUniform>;
  };
};

type CelestialSun = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

const NO_RAYCAST = () => undefined;
const CELESTIAL_SUN_PLANE_NORMAL = new THREE.Vector3(0, 0, 1);
const ACTIVE_GROUND_PROFILE: Readonly<OpenGroundSurfaceProfile> = Object.freeze({
  surface: 'landscapeGrass',
  // A broader camera-safe tile keeps the 256px source detailed near the park
  // while avoiding a visible checkerboard at the responsive zoom-out limit.
  tileWorldSize: 48,
  baseColor: '#b8c9b0',
  roughness: 0.99,
});
const ACTIVE_GROUND_NORMAL_SCALE = new THREE.Vector2(0.12, 0.12);

function colorWithAlpha(hex: string, alpha: number) {
  const color = new THREE.Color(hex);
  return color.getStyle().replace('rgb(', 'rgba(').replace(')', `,${alpha})`);
}

function createReflectionTexture(
  width: number,
  palette: EnvironmentPalette,
  sunDirection: THREE.Vector3,
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(16, Math.floor(width / 2));
  const context = canvas.getContext('2d');
  if (!context) return new THREE.CanvasTexture(canvas);

  const sunrise = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise;
  const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, sunrise.colors.finalZenith);
  gradient.addColorStop(0.4, sunrise.colors.finalUpper);
  gradient.addColorStop(0.53, sunrise.colors.finalHorizonCool);
  gradient.addColorStop(0.61, sunrise.colors.finalHorizon);
  gradient.addColorStop(0.72, palette.outerGroundNear);
  gradient.addColorStop(1, palette.outerGroundFar);
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const longitude = Math.atan2(sunDirection.z, sunDirection.x);
  // Follow equirectUv() in r170, including the half-turn offset.
  const sunX = (longitude / (Math.PI * 2) + 0.5) * canvas.width;
  const sunY = canvas.height * (0.5 - Math.asin(sunDirection.y) / Math.PI);
  const sunRadius = canvas.width * 0.085;
  const sunGlow = context.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunRadius);
  sunGlow.addColorStop(0, colorWithAlpha(sunrise.colors.sunCore, 0.95));
  sunGlow.addColorStop(0.18, colorWithAlpha(sunrise.colors.sunEdge, 0.68));
  sunGlow.addColorStop(0.48, colorWithAlpha(sunrise.colors.corona, 0.2));
  sunGlow.addColorStop(1, colorWithAlpha(sunrise.colors.corona, 0));
  context.fillStyle = sunGlow;
  context.fillRect(sunX - sunRadius, sunY - sunRadius, sunRadius * 2, sunRadius * 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'CommercialMapStableSunriseReflection';
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

function createSky(
  scale: number,
  centerX: number,
  centerZ: number,
  initialFrame: CommercialMapSunriseFrame,
  mode: CommercialMapEnvironmentMode,
  palette: EnvironmentPalette,
  cloudOpacity: number,
) {
  const sky = new Sky() as SunriseSky;
  const material = sky.material;
  const sunrise = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise;
  sky.name = 'CommercialMapPhysicalSunriseSky';
  sky.scale.setScalar(scale);
  sky.position.set(centerX, 0, centerZ);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  material.depthWrite = false;
  material.uniforms.turbidity.value = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sky.turbidity
    + (mode === 'hydrological' ? 0.35 : 0);
  material.uniforms.rayleigh.value = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sky.rayleigh
    - (mode === 'hydrological' ? 0.3 : 0);
  material.uniforms.mieCoefficient.value = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sky.mieCoefficient;
  material.uniforms.mieDirectionalG.value = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sky.mieDirectionalG;
  material.uniforms.sunPosition.value.set(...initialFrame.direction);
  material.uniforms.sunriseProgress = { value: initialFrame.easedProgress };
  material.uniforms.preSunriseZenith = { value: new THREE.Color(sunrise.colors.preSunriseZenith) };
  material.uniforms.preSunriseUpper = { value: new THREE.Color(sunrise.colors.preSunriseUpper) };
  material.uniforms.preSunriseHorizon = { value: new THREE.Color(sunrise.colors.preSunriseHorizon) };
  material.uniforms.finalSunriseZenith = { value: new THREE.Color(sunrise.colors.finalZenith) };
  material.uniforms.finalSunriseUpper = { value: new THREE.Color(sunrise.colors.finalUpper) };
  material.uniforms.finalSunriseHorizon = { value: new THREE.Color(sunrise.colors.finalHorizon) };
  material.uniforms.finalSunriseHorizonCool = { value: new THREE.Color(sunrise.colors.finalHorizonCool) };
  material.uniforms.twilight = { value: new THREE.Vector3() };
  for (const key of ['zenith', 'upper', 'horizon', 'horizonCool', 'cloudShade', 'cloudEdge']) {
    material.uniforms['clock_' + key] = { value: new THREE.Color() };
  }
  material.uniforms.cloudNoise = { value: groundNoiseForMaterial(material) };
  material.uniforms.cloudFieldMap = { value: material.uniforms.cloudNoise.value };
  material.uniforms.cloudFieldWeight = { value: 0 };
  material.uniforms.duskField = { value: material.uniforms.cloudNoise.value };
  material.uniforms.duskDetail = { value: 0 };
  material.uniforms.authoredCloudCool = { value: new THREE.Color(palette.cloud) };
  material.uniforms.authoredCloudShade = { value: new THREE.Color(palette.cloudShade) };
  material.uniforms.authoredCloudWarm = { value: new THREE.Color(sunrise.colors.warmCloud) };
  material.uniforms.authoredCloudOpacity = { value: cloudOpacity };
  material.uniforms.authoredGroundFar = {
    value: new THREE.Color(mode === 'hydrological' ? palette.activeGround : palette.outerGroundFar),
  };
  const night = COMMERCIAL_MAP_NIGHT_ATMOSPHERE.sky;
  material.uniforms.nightBlend = { value: 0 };
  material.uniforms.rainBlend = { value: 0 };
  material.uniforms.nightZenith = { value: new THREE.Color(night.zenith) };
  material.uniforms.nightUpper = { value: new THREE.Color(night.upper) };
  material.uniforms.nightHorizon = { value: new THREE.Color(night.horizon) };
  material.uniforms.nightHorizonGlow = { value: new THREE.Color(night.horizonGlow) };
  material.uniforms.nightGroundFar = { value: new THREE.Color(night.groundFar) };
  material.uniforms.nightStarIntensity = { value: night.starIntensity };
  material.fragmentShader = material.fragmentShader
    .replace(
      'uniform vec3 up;',
      `uniform vec3 up;
      uniform float sunriseProgress;
      uniform vec3 preSunriseZenith;
      uniform vec3 preSunriseUpper;
      uniform vec3 preSunriseHorizon;
      uniform vec3 finalSunriseZenith;
      uniform vec3 finalSunriseUpper;
      uniform vec3 finalSunriseHorizon;
      uniform vec3 finalSunriseHorizonCool;
      uniform vec3 twilight; // coverage, evening fraction, cloud opacity
      uniform vec3 clock_zenith;
      uniform vec3 clock_upper;
      uniform vec3 clock_horizon;
      uniform vec3 clock_horizonCool;
      uniform vec3 clock_cloudShade;
      uniform vec3 clock_cloudEdge;
      ${clockCloudProjection}
      uniform sampler2D cloudNoise;
      uniform vec3 authoredCloudCool;
      uniform vec3 authoredCloudShade;
      uniform vec3 authoredCloudWarm;
      uniform float authoredCloudOpacity;
      uniform vec3 authoredGroundFar;
      ${duskHorizon}
      ${duskProjection}
      ${duskSky}
      uniform float nightBlend;
      uniform float rainBlend;
      uniform vec3 nightZenith;
      uniform vec3 nightUpper;
      uniform vec3 nightHorizon;
      uniform vec3 nightHorizonGlow;
      uniform vec3 nightGroundFar;
      uniform float nightStarIntensity;

      float nightStarField(vec3 dir) {
        // World-locked, hash-placed points: stable under camera motion and
        // wide enough (smoothstep) to avoid single-pixel shimmer while orbiting.
        vec3 cell = floor(dir * 190.0);
        float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 jitter = vec3(h, fract(h * 7.13), fract(h * 3.71)) - 0.5;
        vec3 center = normalize((cell + 0.5 + jitter * 0.72) / 190.0);
        float d = length(dir - center);
        float present = step(0.9935, h);
        float size = mix(0.0016, 0.0032, fract(h * 11.7));
        float brightness = 0.45 + 0.55 * fract(h * 5.3);
        return present * brightness * smoothstep(size, size * 0.15, d);
      }`,
    )
    .replace(
      'gl_FragColor = vec4( retColor, 1.0 );',
      `float altitude = direction.y;
      float skyHeight = clamp(altitude * 1.35 + 0.018, 0.0, 1.0);
      vec3 preGradient = mix(
        preSunriseHorizon,
        preSunriseUpper,
        smoothstep(0.015, 0.4, skyHeight)
      );
      preGradient = mix(
        preGradient,
        preSunriseZenith,
        smoothstep(0.36, 0.96, skyHeight)
      );
      vec3 finalGradient = mix(
        finalSunriseHorizon,
        finalSunriseUpper,
        smoothstep(0.02, 0.42, skyHeight)
      );
      finalGradient = mix(
        finalGradient,
        finalSunriseZenith,
        smoothstep(0.4, 0.97, skyHeight)
      );
      finalGradient = mix(
        finalGradient,
        finalSunriseHorizonCool,
        exp(-abs(altitude) * 11.0) * 0.16
      );
      vec3 authoredSky = mix(preGradient, finalGradient, sunriseProgress);
      vec3 balancedPhysicalSky = retColor
        / (vec3(1.0) + max(retColor, vec3(0.0)) * 0.48);
      // Preserve the fog seam and the authored colours at dawn. The projected
      // cloud plane is continuous across the azimuth seam and at the zenith.
      float skyRelief = smoothstep(0.006, 0.19, altitude) * sunriseProgress;
      vec3 composedSky = mix(balancedPhysicalSky, authoredSky, 0.92 - 0.26 * skyRelief);
      // The low camera sees mostly the first ten degrees above the horizon.
      // Increase blue separation there, without tinting the fog or the terrain.
      composedSky = mix(composedSky, finalSunriseUpper, 0.68 * skyRelief * (1.0 - smoothstep(0.22, 0.54, altitude)));
      float cloudBand = smoothstep(0.012, 0.097, altitude);
      ${daylightClouds}
      vec3 lowerHorizon = mix(
        authoredGroundFar,
        authoredSky,
        smoothstep(-0.14, 0.012, altitude)
      );
      float belowHorizon = 1.0 - smoothstep(-0.075, 0.008, altitude);
      composedSky = mix(composedSky, lowerHorizon, belowHorizon);
      if (twilight.x > 0.0) {
        // Preserve the original dawn projection. Cross-fade two world-fixed skies.
        float evening = twilight.y;
        vec3 twilightSky = vec3(0.);
        if (evening < 1.) {
          float azimuthLight = max(dot(direction.xz, solarDirection), 0.0);
          float facing = pow(azimuthLight, 3.0);
          float proximity = max(dot(direction, vSunDirection), 0.0);
          float aureole = exp(-max(0.0, 1.0 - proximity) * 385.0);
          float high = smoothstep(0.075, 0.345, altitude);
          vec3 blue = mix(clock_upper, clock_zenith, high);
          float mist = 1.0 - smoothstep(0.0, 0.185, altitude);
          float belt = 1.0 - smoothstep(0.024, mix(0.21, 0.28, evening), altitude);
          twilightSky = mix(blue, clock_horizonCool, mist * 0.74);
          vec3 warmBand = clock_horizon * mix(vec3(1.55, .82, .25), vec3(1.20, .83, .66), evening);
          twilightSky = mix(twilightSky, warmBand, belt * (0.1 + 0.9 * facing));
          twilightSky = mix(twilightSky, warmBand * 1.8, aureole * .79);
          twilightSky += warmBand * (.7 * aureole * aureole + solarAlignment * mist * .14);
          twilightSky = mix(twilightSky, clock_horizonCool, .38 * (1. - smoothstep(0., .016, altitude)));
          // Soft, bright fallback also covers low bandwidth and decode failure.
          float layers = mix(cloudField, .43 * body + .39 * fringe + .18 * wisps, evening);
          float coverage = smoothstep(.46, .75, layers) * cloudBand * twilight.z;
          vec3 veilColor = mix(clock_upper + .4, clock_cloudEdge, facing);
          vec3 analyticClouds = mix(twilightSky, twilightSky * .72 + veilColor * (.28 + .31 * rim), coverage);
          ${clockCloudScattering}
          twilightSky = mix(twilightSky, mix(authoredGroundFar, twilightSky,
            smoothstep(-.14, .012, altitude)), belowHorizon);
        }
        if (evening > 0.) twilightSky = mix(twilightSky, parkDusk(direction), evening);
        composedSky = mix(composedSky, twilightSky, twilight.x);
      }
      if (nightBlend > 0.0005) {
        vec3 nightSky = mix(nightHorizon, nightUpper, smoothstep(0.0, 0.34, skyHeight));
        nightSky = mix(nightSky, nightZenith, smoothstep(0.3, 0.95, skyHeight));
        // Faint warm glow just above the horizon: the park's own lighting
        // scattered in the air, so the night never reads as a black void.
        nightSky = mix(nightSky, nightHorizonGlow, exp(-max(altitude, 0.0) * 22.0) * 0.55);
        float starVisibility = smoothstep(0.03, 0.22, altitude);
        nightSky += vec3(0.86, 0.9, 1.0) * nightStarField(normalize(direction))
          * starVisibility * nightStarIntensity;
        vec3 nightLower = mix(nightGroundFar, nightSky, smoothstep(-0.14, 0.012, altitude));
        nightSky = mix(nightSky, nightLower, belowHorizon);
        composedSky = mix(composedSky, nightSky, nightBlend);
      }
      // Cloud coverage and horizon haze are part of the existing sky program.
      // Fixed world-space cloud coordinates keep weather stable during orbit.
      float rainCloud = (cloudField - 0.5) * .38;
      vec3 rainSky = mix(vec3(.42,.49,.54), vec3(.20,.27,.33), smoothstep(0.0,.8,skyHeight));
      rainSky += rainCloud * smoothstep(-.05,.2,altitude);
      rainSky = mix(rainSky, vec3(.035,.050,.074) + rainCloud * .08, nightBlend);
      rainSky = mix(rainSky, mix(authoredGroundFar * .77, nightGroundFar, nightBlend), belowHorizon);
      composedSky = mix(composedSky, rainSky, rainBlend * .9);
      float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor = vec4(max(composedSky + dither / 720.0, vec3(0.0)), 1.0);`,
    );
  // Mode changes uniforms only; both palettes intentionally share one program.
  material.customProgramCacheKey = () =>
    "commercial-map-camera-safe-sunrise-sky-v12-santa-rosa";
  material.needsUpdate = true;
  return sky;
}

function createCelestialSun(
  sceneAnchor: THREE.Vector3,
  celestialDistance: number,
  initialFrame: CommercialMapSunriseFrame,
  sky: SunriseSky,
) {
  const sunrise = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise;
  const discRadiusRatio = Math.tan(THREE.MathUtils.degToRad(
    sunrise.apparentDiscDiameterDegrees / 2,
  )) / Math.tan(THREE.MathUtils.degToRad(sunrise.coronaDiameterDegrees / 2));
  const planeSize = celestialDistance * Math.tan(THREE.MathUtils.degToRad(
    sunrise.coronaDiameterDegrees / 2,
  )) * 2;
  const geometry = new THREE.PlaneGeometry(planeSize, planeSize, 1, 1);
  const material = new THREE.ShaderMaterial({
    name: 'CommercialMapCelestialSunMaterial',
    uniforms: {
      uSunriseProgress: { value: initialFrame.easedProgress },
      uRayStrength: { value: initialFrame.rayStrength },
      uNightBlend: { value: 0 },
      uRainBlend: { value: 0 },
      uDiscRadiusRatio: { value: discRadiusRatio },
      uClockScale: { value: 1 },
      cloudFieldMap: sky.material.uniforms.cloudFieldMap,
      cloudFieldWeight: sky.material.uniforms.cloudFieldWeight,
      twilight: sky.material.uniforms.twilight,
      duskField: sky.material.uniforms.duskField,
      duskDetail: sky.material.uniforms.duskDetail,
      uSkyAnchor: { value: sky.position },
      uSunCore: { value: new THREE.Color(sunrise.colors.sunCore) },
      uSunEdge: { value: new THREE.Color(sunrise.colors.sunEdge) },
      uCorona: { value: new THREE.Color(sunrise.colors.corona) },
      uRays: { value: new THREE.Color(sunrise.colors.rays) },
    },
    vertexShader: `
      varying vec2 vSunUv;
      varying vec3 vSkyRay;
      uniform vec3 uSkyAnchor;
      void main() {
        vSkyRay = (modelMatrix * vec4(position, 1.)).xyz - uSkyAnchor;
        vSunUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      uniform float uSunriseProgress;
      uniform float uRayStrength;
      uniform float uNightBlend;
      uniform float uRainBlend;
      uniform float uDiscRadiusRatio;
      ${clockCloudProjection}
      ${duskHorizon}
      ${duskProjection}
      uniform vec3 twilight;
      varying vec3 vSkyRay;
      uniform float uClockScale;
      uniform vec3 uSunCore;
      uniform vec3 uSunEdge;
      uniform vec3 uCorona;
      uniform vec3 uRays;
      varying vec2 vSunUv;

      void main() {
        float radius = length(vSunUv) / uClockScale;
        if (radius > 1.0) discard;
        float reveal = smoothstep(0.025, 0.16, uSunriseProgress) * (1.0 - uNightBlend) * (1.0 - smoothstep(.0, .83, uRainBlend));
        // At sunset the source is behind the bank. Extinguish the disc,
        // corona and rays together, including if the optical map is missing.
        float dusk = twilight.x * twilight.y;
        if (dusk >= .8) discard;
        reveal *= 1. - smoothstep(0., .8, dusk);
        if (dusk > 0. && duskDetail > 0.) {
          vec3 ray = normalize(vSkyRay);
          vec2 uv = duskUV(ray,degrees(asin(clamp(ray.y,-1.,1.))));
          float depth = texture2D(duskField,uv).r;
          reveal *= mix(1.,duskTransmission(depth),duskDetail*dusk*duskSupport(uv,0.));
        }
        if (cloudFieldWeight > 0. && twilight.y < 1.) {
          float depth = opticalDepth(cloudCoordinates(normalize(vSkyRay)));
          reveal *= mix(1., exp(-3.4 * depth), cloudFieldWeight * (1. - twilight.y));
        }
        float disc = 1.0 - smoothstep(
          uDiscRadiusRatio * 0.84,
          uDiscRadiusRatio,
          radius
        );
        float core = 1.0 - smoothstep(
          0.0,
          uDiscRadiusRatio * 0.62,
          radius
        );
        float corona = exp(
          -max(radius - uDiscRadiusRatio * 0.66, 0.0) / 0.24
        ) * (1.0 - smoothstep(0.68, 1.0, radius));
        float rayRadius = length(vec2(vSunUv.x * 0.62, vSunUv.y * 1.28));
        float rayPattern = 0.72 + 0.28 * sin(atan(vSunUv.y, vSunUv.x) * 12.0);
        float rays = (1.0 - smoothstep(0.16, 1.0, rayRadius))
          * rayPattern
          * uRayStrength
          * 0.14;
        float alpha = clamp((disc + corona * 0.34 + rays * 0.28) * reveal, 0.0, 1.0);
        vec3 color = uCorona * corona * 0.72
          + uRays * rays
          + uSunEdge * disc * (2.2 + core * 0.72)
          + uSunCore * core * 3.55;
        gl_FragColor = vec4(color * reveal, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material) as CelestialSun;
  const initialDirection = new THREE.Vector3(...initialFrame.direction);
  mesh.name = 'CommercialMapWorldSpaceCelestialSun';
  mesh.position.copy(sceneAnchor).addScaledVector(initialDirection, celestialDistance);
  mesh.quaternion.setFromUnitVectors(
    CELESTIAL_SUN_PLANE_NORMAL,
    initialDirection.clone().multiplyScalar(-1),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -50;
  mesh.raycast = NO_RAYCAST;
  return mesh;
}

function updateCelestialSun(
  sun: CelestialSun,
  sceneAnchor: THREE.Vector3,
  celestialDistance: number,
  direction: THREE.Vector3,
  facingDirection: THREE.Vector3,
  frame: CommercialMapSunriseFrame,
) {
  sun.position.copy(sceneAnchor).addScaledVector(direction, celestialDistance);
  facingDirection.copy(direction).multiplyScalar(-1);
  sun.quaternion.setFromUnitVectors(CELESTIAL_SUN_PLANE_NORMAL, facingDirection);
  sun.material.uniforms.uSunriseProgress.value = frame.easedProgress;
  sun.material.uniforms.uRayStrength.value = frame.rayStrength;
}

function configureSunLight(
  target: THREE.Object3D,
  frustum: CommercialMapShadowFrustum,
  qualityTier: CommercialMapSunriseQualityTier,
) {
  const quality = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.quality[qualityTier];
  const light = new THREE.DirectionalLight(COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.color, 0);
  light.name = 'CommercialMapAuthoritativeSunLight';
  light.target = target;
  light.castShadow = true;
  light.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
  // Orthographic box fitted to the park only; see resolveCommercialMapShadowFrustum.
  light.shadow.camera.left = -frustum.halfWidth;
  light.shadow.camera.right = frustum.halfWidth;
  light.shadow.camera.top = frustum.halfHeight;
  light.shadow.camera.bottom = -frustum.halfHeight;
  light.shadow.camera.near = frustum.near;
  light.shadow.camera.far = frustum.far;
  light.shadow.camera.updateProjectionMatrix();
  // Tight near/far keeps depth precision high. Bias is in
  // COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar — retuned for 0.15 units/metre
  // so PCF contact on pavilions/trees reads without acne or peter-pan.
  light.shadow.bias = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.shadowBias;
  light.shadow.normalBias = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.solar.shadowNormalBias;
  light.shadow.radius = resolveShadowRadiusTexels(3, quality.shadowMapSize);
  return light;
}

/** shadow.radius is in texels for PCFShadowMap; keep world softness constant. */
function resolveShadowRadiusTexels(radiusAt2048: number, shadowMapSize: number) {
  return Math.max(1, radiusAt2048 * (shadowMapSize / 2048));
}

function updateSkyFrame(sky: SunriseSky, frame: CommercialMapSunriseFrame, direction: THREE.Vector3) {
  const material = sky.material;
  (material.uniforms.sunPosition.value as THREE.Vector3).copy(direction);
  material.uniforms.sunriseProgress.value = frame.easedProgress;
}

/** Mode is presentation state, not the lifetime of skies or PMREM inputs. */
// eslint-disable-next-line react-refresh/only-export-components -- Isolated hook export makes the actual resource lifetime regression-testable.
export function useCommercialMapAtmosphereResources({
  initialFrame,
  mode,
  palette,
  cloudOpacity,
  skyScale,
  centerX,
  centerZ,
  visualSunDistance,
  reflectionTextureWidth,
}: {
  initialFrame: CommercialMapSunriseFrame;
  mode: CommercialMapEnvironmentMode;
  palette: EnvironmentPalette;
  cloudOpacity: number;
  skyScale: number;
  centerX: number;
  centerZ: number;
  visualSunDistance: number;
  reflectionTextureWidth: number;
}) {
  const initial = useRef({ initialFrame, mode, palette, cloudOpacity }).current;
  const sky = useMemo(() => createSky(
    1, 0, 0, initial.initialFrame, initial.mode, initial.palette, initial.cloudOpacity,
  ), [initial]);
  // Unit-size geometry scales with the current scene envelope; mode/resize
  // never replaces the material and drops its cached shader program.
  const celestialSun = useMemo(
    () => createCelestialSun(new THREE.Vector3(), 1, initial.initialFrame, sky),
    [initial, sky],
  );
  // Keep both authored palettes and both quality inputs alive. Updating or
  // disposing them on a mode/tier switch invalidates Three's cached PMREM
  // targets and used to rebuild its LOD geometries on every quality cycle.
  const reflectionTextures = useMemo(() => ({
    normal: {
      full: createReflectionTexture(
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.reflections.fullTextureWidth,
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.normal,
        new THREE.Vector3(...commercialMapSunriseDirection(undefined, 0)),
      ),
      reduced: createReflectionTexture(
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.reflections.reducedTextureWidth,
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.normal,
        new THREE.Vector3(...commercialMapSunriseDirection(undefined, 0)),
      ),
    },
    hydrological: {
      full: createReflectionTexture(
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.reflections.fullTextureWidth,
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.hydrological,
        new THREE.Vector3(...commercialMapSunriseDirection(undefined, 0)),
      ),
      reduced: createReflectionTexture(
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.reflections.reducedTextureWidth,
        COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.hydrological,
        new THREE.Vector3(...commercialMapSunriseDirection(undefined, 0)),
      ),
    },
  }), []);
  const reflectionTier = reflectionTextureWidth
    <= COMMERCIAL_MAP_ENVIRONMENT_CONFIG.reflections.reducedTextureWidth ? 'reduced' : 'full';

  useLayoutEffect(() => {
    sky.scale.setScalar(skyScale);
    sky.position.set(centerX, 0, centerZ);
    const uniforms = sky.material.uniforms;
    uniforms.turbidity.value = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sky.turbidity
      + (mode === 'hydrological' ? 0.35 : 0);
    uniforms.rayleigh.value = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sky.rayleigh
      - (mode === 'hydrological' ? 0.3 : 0);
    (uniforms.authoredCloudCool.value as THREE.Color).set(palette.cloud);
    (uniforms.authoredCloudShade.value as THREE.Color).set(palette.cloudShade);
    uniforms.authoredCloudOpacity.value = cloudOpacity;
    (uniforms.authoredGroundFar.value as THREE.Color).set(
      mode === 'hydrological' ? palette.activeGround : palette.outerGroundFar,
    );
    celestialSun.scale.setScalar(visualSunDistance);
  }, [celestialSun, centerX, centerZ, cloudOpacity, mode, palette, sky, skyScale, visualSunDistance]);

  useEffect(() => () => {
    Object.values(reflectionTextures).forEach((textures) => {
      textures.full.dispose();
      textures.reduced.dispose();
    });
  }, [reflectionTextures]);
  useEffect(() => () => {
    sky.geometry.dispose();
    sky.material.dispose();
    celestialSun.geometry.dispose();
    celestialSun.material.dispose();
  }, [celestialSun, sky]);

  return { sky, celestialSun, reflectionTexture: reflectionTextures[mode][reflectionTier] };
}

/**
 * Five-tap unsharp mask that runs after SMAA in its own pass (two convolution
 * effects cannot share an EffectPass). Strength is deliberately tiny: it only
 * returns the edge contrast SMAA ULTRA blends away, never a haloed "sharpen".
 */
class CommercialMapSharpenEffect extends Effect {
  constructor(strength: number) {
    super(
      'CommercialMapSharpenEffect',
      `uniform float uSharpenStrength;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 north = texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb;
        vec3 south = texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb;
        vec3 east = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb;
        vec3 west = texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb;
        vec3 blurred = (north + south + east + west) * 0.25;
        vec3 sharpened = inputColor.rgb + (inputColor.rgb - blurred) * uSharpenStrength;
        outputColor = vec4(clamp(sharpened, 0.0, 1.0), inputColor.a);
      }`,
      {
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map<string, THREE.Uniform>([
          ['uSharpenStrength', new THREE.Uniform(THREE.MathUtils.clamp(strength, 0, 0.6))],
        ]),
      },
    );
  }

  setStrength(strength: number) {
    const uniform = this.uniforms.get('uSharpenStrength');
    if (uniform) uniform.value = THREE.MathUtils.clamp(strength, 0, 0.6);
  }
}

/** The installed React wrapper removes, but does not dispose, EffectPasses when
 * its JSX children change. Own this fixed stack so active-scene changes never
 * recreate passes, attach duplicate effect listeners, or retire render targets.
 */
function createCommercialMapPostProcessing(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
) {
  markCommercialMapStage('postprocessing:start');
  const previousAutoClear = gl.autoClear;
  const composer = new EffectComposer(gl, {
    multisampling: 0,
    frameBufferType: THREE.HalfFloatType,
  });
  // EffectComposer's constructor changes this global renderer setting. It is
  // needed only during our render pass, never while the interior renders direct.
  gl.autoClear = previousAutoClear;
  const bloom = new BloomEffect({
    blendFunction: BlendFunction.ADD,
    intensity: 0.58,
    luminanceThreshold: 3.2,
    luminanceSmoothing: 0.16,
    mipmapBlur: true,
    // Keep the authored glow and the same persistent effects while navigating.
    levels: COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.quality.full.bloomLevels,
  });
  const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  // Renderer MSAA only affects the default framebuffer. The exterior renders
  // through an HDR target, so it needs its own edge resolve. SMAA keeps roof,
  // road and parking lines stable without TAA ghosting during pan/selection.
  const smaa = new SMAAEffect({
    // A single program variant prevents HIGH <-> ULTRA shader recompiles.
    preset: SMAAPreset.ULTRA,
  });
  const sharpen = new CommercialMapSharpenEffect(0);
  const renderPass = new RenderPass(scene, camera);
  // SMAA must see the final tone-mapped image. Keeping it in the same
  // EffectPass would let postprocessing sort the convolution effect ahead of
  // Bloom/ACES, which weakens edge detection on HDR values.
  const effectPass = new EffectPass(camera, bloom, toneMapping);
  const smaaPass = new EffectPass(camera, smaa);
  const sharpenPass = new EffectPass(camera, sharpen);
  sharpenPass.enabled = false;
  composer.addPass(renderPass);
  composer.addPass(effectPass);
  composer.addPass(smaaPass);
  // Keep the pass allocated across tiers. Toggling `enabled` changes neither
  // the composer's targets nor effect listeners.
  composer.addPass(sharpenPass);
  // autoRenderToScreen selects the last *added* pass, including disabled
  // passes. A dormant sharpen used to leave balanced/mobile with no output.
  composer.autoRenderToScreen = false;
  smaaPass.renderToScreen = true;
  sharpenPass.renderToScreen = false;
  let disposed = false;
  let selectionShadersPrepared = false;
  markCommercialMapStage('postprocessing:end');
  return {
    composer,
    bloom,
    toneMapping,
    smaa,
    setSharpenStrength: (strength: number) => {
      sharpen.setStrength(strength);
      sharpenPass.enabled = strength > 0;
      smaaPass.renderToScreen = !sharpenPass.enabled;
      sharpenPass.renderToScreen = sharpenPass.enabled;
    },
    hasScreenOutput: () => composer.passes.filter((pass) => pass.enabled && pass.renderToScreen).length === 1,
    validateTargets: () => validateCommercialMapRenderTargets(gl, collectCommercialMapRenderTargets([
      composer.inputBuffer, composer.outputBuffer, composer.passes,
    ])),
    prepareSelectionShaders: () => {
      if (selectionShadersPrepared) return;
      const highlights = scene.getObjectByName('commercial-map-selection-shader-warmup');
      if (!highlights) return;
      selectionShadersPrepared = true;
      const previousTarget = gl.getRenderTarget();
      const previousFace = gl.getActiveCubeFace();
      const previousLevel = gl.getActiveMipmapLevel();
      try {
        // The default-framebuffer shader variant uses sRGB output, whereas the
        // exterior RenderPass writes linear HDR into this actual shared target.
        // Compile only the four highlight probes with the live scene's lights
        // and fog, without rendering a frame or changing shared materials.
        gl.setRenderTarget(composer.inputBuffer);
        gl.compile(highlights, camera, scene);
      } catch (error) {
        // Optional precompilation must never take the persistent map down.
        if (commercialMapDiagnosticsEnabled) {
          gl.domElement.dataset.commercialMapSelectionShaderWarmupError = error instanceof Error
            ? error.message
            : String(error);
        }
      } finally {
        gl.setRenderTarget(previousTarget, previousFace, previousLevel);
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      // This stack exclusively owns its effects, passes, and render targets.
      // There are no R3F effect children that can dispose them a second time.
      composer.dispose();
    },
  };
}

export function SunrisePostProcessing({
  qualityTier,
  enabled,
  interactionActive = false,
}: {
  qualityTier: CommercialMapSunriseQualityTier;
  enabled: boolean;
  interactionActive?: boolean;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  // Adaptive quality changes the pixel ratio without changing `size`; the
  // composer sizes its HDR targets from the drawing buffer, so it must follow.
  const pixelRatio = useThree((state) => state.viewport?.dpr ?? 1);
  const invalidate = useThree((state) => state.invalidate);
  const quality = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.quality[qualityTier];
  const pipeline = useRef<ReturnType<typeof createCommercialMapPostProcessing> | null>(null);
  const rendererState = useRef({ autoClear: gl.autoClear, toneMapping: gl.toneMapping });
  const lost = useRef(false);
  const postFailed = useRef(false);
  const rendererFailed = useRef(false);
  const automaticRecoveryUsed = useRef(false);
  const directRetryUsed = useRef(false);
  const directShaderFailed = useRef(false);
  const renderingFrame = useRef(false);
  const cachedShaderFailed = useRef(false);
  const manualContextResetPending = useRef(false);
  const lastErrorCode = useRef<string | null>(null);
  const presentedFrames = useRef(0);
  const contextLosses = useRef(0);
  const sizedBuffer = useRef('');
  const drawingBuffer = useRef(new THREE.Vector2());
  const effectTier = useRef<CommercialMapQualityTier | null>(null);
  const directBudgetAvailable = useRef(gl.getContext().getContextAttributes()?.antialias === true).current;
  const publishedBudgetSignature = useRef('');
  const [contextEpoch, setContextEpoch] = useState(0);

  useLayoutEffect(() => {
    const syncEffectBudget = () => {
      const serialized = gl.domElement.dataset.commercialMapQuality;
      const tier = serialized
        ? (JSON.parse(serialized) as { effectTier?: CommercialMapQualityTier }).effectTier
        : undefined;
      effectTier.current = tier === 'LOW' || tier === 'MEDIUM' || tier === 'HIGH' || tier === 'ULTRA' ? tier : null;
      invalidate();
    };
    // Production quality publishes this event too. Do not infer hardware from
    // the atmosphere's balanced viewport cap, or toggle budgets per gesture.
    gl.domElement.addEventListener(COMMERCIAL_MAP_QUALITY_EVENT, syncEffectBudget);
    syncEffectBudget();
    return () => gl.domElement.removeEventListener(COMMERCIAL_MAP_QUALITY_EVENT, syncEffectBudget);
  }, [gl, invalidate]);

  const observeContextLoss = useCallback(() => {
    // isContextLost() can turn true during a draw before the browser delivers
    // its DOM event. Both paths observe the same loss, never two failures.
    if (lost.current) return;
    lost.current = true;
    contextLosses.current += 1;
    lastErrorCode.current = 'context-lost';
    publishCommercialMapRenderHealth(gl.domElement, {
      status: 'context-lost', path: 'suspended', presentedFrames: presentedFrames.current,
      contextLosses: contextLosses.current, lastErrorCode: lastErrorCode.current,
    });
  }, [gl]);

  useLayoutEffect(() => {
    const previous = { autoClear: gl.autoClear, toneMapping: gl.toneMapping };
    rendererState.current = previous;
    return () => {
      gl.autoClear = previous.autoClear;
      gl.toneMapping = previous.toneMapping;
      if (commercialMapDiagnosticsEnabled) disposeCommercialMapRenderTiming(gl);
    };
  }, [gl]);

  useLayoutEffect(() => {
    const previousShaderError = gl.debug.onShaderError;
    const observeShaderError: NonNullable<typeof gl.debug.onShaderError> = (...args) => {
      if (!renderingFrame.current) {
        // Preload is a later scene sibling and renders a cube in its layout
        // effect. Three reports a failed program only on first use, so retain
        // failures from that warmup before a later frame reuses the cache.
        cachedShaderFailed.current = true;
        invalidate();
      }
      previousShaderError?.(...args);
    };
    gl.debug.onShaderError = observeShaderError;
    return () => {
      if (gl.debug.onShaderError === observeShaderError) gl.debug.onShaderError = previousShaderError;
    };
  }, [gl, invalidate]);

  useEffect(() => {
    const canvas = gl.domElement;
    // Query while healthy: getExtension may return null after genuine context
    // loss, so a late forceContextRestore() alone can silently do nothing.
    let contextRestorer = gl.getContext().isContextLost()
      ? null : gl.getContext().getExtension('WEBGL_lose_context');
    const requestContextRestoration = () => {
      if (contextRestorer) contextRestorer.restoreContext();
      else gl.forceContextRestore();
    };
    let recoveryTimer: ReturnType<typeof setTimeout> | undefined;
    let manualRestoreTimer: ReturnType<typeof setTimeout> | undefined;
    const report = (status: 'context-lost' | 'recovering' | 'failed') => publishCommercialMapRenderHealth(canvas, {
      status, path: 'suspended', presentedFrames: presentedFrames.current,
      contextLosses: contextLosses.current, lastErrorCode: lastErrorCode.current,
    });
    const awaitRestoration = () => {
      clearTimeout(recoveryTimer);
      recoveryTimer = setTimeout(() => {
        if (!lost.current && !manualContextResetPending.current) return;
        manualContextResetPending.current = false;
        lastErrorCode.current = 'context-restore-timeout';
        report('failed');
      }, 5000);
    };
    const handleLost = () => {
      // No draw/dispose/allocation calls while the browser owns restoration.
      observeContextLoss();
      awaitRestoration();
      if (manualContextResetPending.current) {
        manualContextResetPending.current = false;
        // Only an explicit retry of a cached broken shader requests this
        // context cycle. Restoration must follow delivery of the loss event.
        manualRestoreTimer = setTimeout(requestContextRestoration, 0);
      }
    };
    const handleRestored = () => {
      clearTimeout(recoveryTimer);
      lost.current = false;
      contextRestorer = gl.getContext().getExtension('WEBGL_lose_context');
      // Demand-rendered shadows are frozen between scene changes. Their
      // targets lose GPU contents with the context even though light/target
      // objects survive; redraw them before the first recovered screen frame.
      gl.shadowMap.needsUpdate = true;
      scene.traverse((object) => {
        const shadow = (object as THREE.Light & { shadow?: THREE.LightShadow }).shadow;
        if (shadow) shadow.needsUpdate = true;
      });
      rendererFailed.current = false;
      directRetryUsed.current = false;
      directShaderFailed.current = false;
      cachedShaderFailed.current = false;
      manualContextResetPending.current = false;
      // Repeated driver loss must not create an endless HDR rebuild loop.
      postFailed.current = automaticRecoveryUsed.current;
      automaticRecoveryUsed.current = true;
      lastErrorCode.current = postFailed.current ? 'repeated-context-loss' : null;
      setContextEpoch((epoch) => epoch + 1);
      invalidate();
    };
    const handleRetry = () => {
      report('recovering');
      if (directShaderFailed.current && !lost.current && !gl.getContext().isContextLost()) {
        // resetState leaves non-runnable programs cached. A user-requested
        // context restoration clears those programs without replacing scene,
        // camera, controls or selection. No automatic retry loop is allowed.
        manualContextResetPending.current = true;
        automaticRecoveryUsed.current = false;
        gl.forceContextLoss();
        awaitRestoration();
        return;
      }
      automaticRecoveryUsed.current = false;
      directRetryUsed.current = false;
      rendererFailed.current = false;
      postFailed.current = false;
      lastErrorCode.current = null;
      if (lost.current || gl.getContext().isContextLost()) {
        observeContextLoss();
        requestContextRestoration();
        awaitRestoration();
      } else {
        gl.resetState();
        setContextEpoch((epoch) => epoch + 1);
        invalidate();
      }
    };
    canvas.addEventListener('webglcontextlost', handleLost);
    canvas.addEventListener('webglcontextrestored', handleRestored);
    canvas.addEventListener(COMMERCIAL_MAP_RENDER_RETRY_EVENT, handleRetry);
    return () => {
      clearTimeout(recoveryTimer);
      clearTimeout(manualRestoreTimer);
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
      canvas.removeEventListener(COMMERCIAL_MAP_RENDER_RETRY_EVENT, handleRetry);
    };
  }, [gl, invalidate, observeContextLoss, scene]);

  useLayoutEffect(() => {
    if (!quality.bloomEnabled || pipeline.current || lost.current || postFailed.current) return;
    let next: ReturnType<typeof createCommercialMapPostProcessing> | null = null;
    try {
      next = createCommercialMapPostProcessing(
        gl,
        scene,
        camera,
      );
    } catch (error) {
      // Some mobile drivers reject half-float render targets. The map remains
      // functional with the renderer ACES/MSAA path instead of going blank.
      if (commercialMapDiagnosticsEnabled) {
        gl.domElement.dataset.commercialMapPostProcessingError = error instanceof Error
          ? error.message
          : String(error);
      }
      pipeline.current = null;
      postFailed.current = true;
      lastErrorCode.current = 'post-initialization-failed';
      gl.toneMapping = rendererState.current.toneMapping;
      invalidate();
      return;
    }
    pipeline.current = next;
    sizedBuffer.current = '';
    invalidate();
  }, [
    camera,
    gl,
    invalidate,
    quality.bloomEnabled,
    scene,
    contextEpoch,
  ]);

  useLayoutEffect(() => () => {
    const current = pipeline.current;
    pipeline.current = null;
    if (!lost.current) current?.dispose();
  }, [camera, gl, scene, contextEpoch]);

  useLayoutEffect(() => {
    pipeline.current?.setSharpenStrength(quality.sharpenStrength);
    invalidate();
  }, [contextEpoch, invalidate, quality.sharpenStrength]);

  useLayoutEffect(() => {
    // Actual target resize/validation happens at frame start, after R3F has
    // applied the sole DPR controller's drawing-buffer update.
    invalidate();
  }, [enabled, interactionActive, invalidate, pixelRatio, quality.bloomEnabled, size.height, size.width]);

  useFrame((_state, delta) => {
    // One stable frame owner across modes. Changing a useFrame priority at a
    // gesture boundary used to hand the default renderer a retained HDR target.
    const contextIsLost = () => {
      if (!lost.current && !gl.getContext().isContextLost()) return false;
      observeContextLoss();
      return true;
    };
    if (contextIsLost() || rendererFailed.current || isCommercialSceneCompiling(gl)) return;
    if (cachedShaderFailed.current) {
      // The warmup's render path is unknown and its broken program may be
      // shared with direct rendering. Only a context reset can safely clear
      // that cache; never count an apparently successful reuse as an image.
      directShaderFailed.current = true;
      rendererFailed.current = true;
      lastErrorCode.current = 'cached-shader-failed';
      publishCommercialMapRenderHealth(gl.domElement, {
        status: 'failed', path: 'suspended', presentedFrames: presentedFrames.current,
        contextLosses: contextLosses.current, lastErrorCode: lastErrorCode.current,
      });
      return;
    }
    const preparationError = gl.domElement.dataset.commercialMapPreparationError;
    if (preparationError) {
      // Releasing an aborted/timed-out preparation job only releases its
      // resources. It never admits its unprepared programs to a screen draw.
      // All map entries, including public/direct interiors, share this owner.
      lastErrorCode.current = preparationError;
      publishCommercialMapRenderHealth(gl.domElement, {
        status: 'failed', path: 'suspended', presentedFrames: presentedFrames.current,
        contextLosses: contextLosses.current, lastErrorCode: preparationError,
      });
      return;
    }
    // An absent marker belongs to a standalone renderer. An admitted map must
    // keep its existing real barrier through preparation and context recovery.
    if (gl.domElement.dataset.commercialMapEssentialReady === 'false'
      || gl.domElement.dataset.commercialMapPreparing) return;
    const renderTiming = commercialMapDiagnosticsEnabled ? beginCommercialMapRenderTiming(gl) : null;
    renderingFrame.current = true;
    const previousAutoClear = gl.autoClear;
    const previousShaderError = gl.debug.onShaderError;
    let shaderFailed = false;
    gl.debug.onShaderError = (...args) => {
      shaderFailed = true;
      previousShaderError?.(...args);
    };
    gl.autoClear = true;
    let path: 'post' | 'direct' = 'direct';
    const direct = () => {
      if (contextIsLost()) throw new Error('context-lost');
      if (directShaderFailed.current) throw new Error('direct-shader-failed');
      bindCommercialMapScreen(gl, size.width, size.height);
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      shaderFailed = false;
      gl.render(scene, camera);
      if (contextIsLost()) throw new Error('context-lost');
      if (shaderFailed) {
        directShaderFailed.current = true;
        throw new Error('direct-shader-failed');
      }
    };
    try {
      const current = pipeline.current;
      // DIRECT uses the existing antialiased default framebuffer and ACES.
      // Both material variants are prepared before a layer becomes visible.
      // Keep the HDR stack resident so a stable recovery/upgrade can reuse it.
      const budget = effectTier.current ? resolveCommercialMapPostProcessingExecutionBudget(effectTier.current) : null;
      if (enabled && isCommercialMapPostReady(gl)
        && !(budget?.path === 'direct' && directBudgetAvailable) && quality.bloomEnabled && current && !postFailed.current) {
        try {
          bindCommercialMapScreen(gl, size.width, size.height);
          gl.toneMapping = THREE.NoToneMapping;
          const buffer = gl.getDrawingBufferSize(drawingBuffer.current);
          const signature = `${size.width}:${size.height}:${buffer.x}:${buffer.y}`;
          if (signature !== sizedBuffer.current) {
            current.composer.setSize(size.width, size.height);
            current.validateTargets();
            if (contextIsLost()) return;
            sizedBuffer.current = signature;
            bindCommercialMapScreen(gl, size.width, size.height);
          }
          if (!current.hasScreenOutput()) throw new Error('missing-screen-output');
          current.prepareSelectionShaders();
          if (contextIsLost()) return;
          current.composer.render(delta);
          if (contextIsLost()) return;
          if (shaderFailed) throw new Error('post-shader-failed');
          if (gl.getRenderTarget() !== null) throw new Error('retained-render-target');
          path = 'post';
        } catch (error) {
          if (contextIsLost()) return;
          postFailed.current = true;
          lastErrorCode.current = error instanceof Error ? error.message : 'post-render-failed';
          // Unbind before retirement; never render a fallback into that target.
          bindCommercialMapScreen(gl, size.width, size.height);
          if (contextIsLost()) return;
          pipeline.current = null;
          try { current.dispose(); } catch { /* Keep the direct path available. */ }
          direct();
        }
      } else {
        direct();
      }
      if (contextIsLost()) return;
      presentedFrames.current += 1;
      markCommercialMapPresentedFrame(gl, path);
    } catch (error) {
      if (contextIsLost()) return;
      lastErrorCode.current = error instanceof Error ? error.message : 'renderer-failed';
      // At most one direct retry; never loop, reload the app, or reset its camera.
      try {
        // resetState cannot repair a cached, non-runnable shader program.
        if (directRetryUsed.current || lastErrorCode.current === 'direct-shader-failed') throw error;
        directRetryUsed.current = true;
        gl.resetState();
        direct();
        if (contextIsLost()) return;
        presentedFrames.current += 1;
        markCommercialMapPresentedFrame(gl, 'direct');
      } catch {
        if (contextIsLost()) return;
        rendererFailed.current = true;
      }
    } finally {
      renderingFrame.current = false;
      const suspended = contextIsLost();
      if (!suspended) bindCommercialMapScreen(gl, size.width, size.height);
      gl.debug.onShaderError = previousShaderError;
      gl.autoClear = previousAutoClear;
      gl.toneMapping = rendererState.current.toneMapping;
      if (commercialMapDiagnosticsEnabled) endCommercialMapRenderTiming(renderTiming, path, !suspended && !rendererFailed.current);
      if (!suspended) publishCommercialMapRenderHealth(gl.domElement, {
        status: rendererFailed.current ? 'failed' : postFailed.current ? 'degraded' : 'ready',
        path: rendererFailed.current ? 'suspended' : path,
        presentedFrames: presentedFrames.current,
        contextLosses: contextLosses.current,
        lastErrorCode: lastErrorCode.current,
      });
      const budget = effectTier.current ? resolveCommercialMapPostProcessingExecutionBudget(effectTier.current) : null;
      const appliedPath = suspended || rendererFailed.current ? 'suspended' : path;
      const budgetSignature = `${effectTier.current}:${budget?.path ?? 'post'}:${appliedPath}:${Boolean(pipeline.current)}:${quality.sharpenStrength}`;
      if (budgetSignature !== publishedBudgetSignature.current) {
        publishedBudgetSignature.current = budgetSignature;
        gl.domElement.dataset.commercialMapPostBudget = JSON.stringify({
          effectTier: effectTier.current,
          requestedPath: budget?.path ?? 'post',
          appliedPath,
          antialiasing: appliedPath === 'post' ? 'SMAA_ULTRA' : appliedPath === 'direct' && directBudgetAvailable ? 'MSAA' : null,
          directBudgetAvailable,
          toneMapping: 'ACES_FILMIC',
          bloomEnabled: appliedPath === 'post',
          sharpenStrength: appliedPath === 'post' ? quality.sharpenStrength : 0,
          composerResident: Boolean(pipeline.current),
        });
      }
    }
  }, 1);

  return null;
}

/** Acquire scene globals after all R3F attach/detach mutations have finished. */
export function CommercialMapSceneEnvironment({
  active,
  background,
  fog,
  reflectionTexture,
  environmentIntensity,
}: {
  active: boolean;
  background: THREE.Color;
  fog: THREE.Fog;
  reflectionTexture: THREE.Texture;
  environmentIntensity: number;
}) {
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    if (!active) return;
    const previousBackground = scene.background;
    const previousFog = scene.fog;
    const previousEnvironment = scene.environment;
    const previousEnvironmentIntensity = scene.environmentIntensity;
    const previousRotation = scene.environmentRotation.clone();
    scene.background = background;
    scene.fog = fog;
    scene.environment = reflectionTexture;
    scene.environmentIntensity = environmentIntensity;
    invalidate();

    return () => {
      // An interior may already own a field when this layout cleanup runs.
      // Never let the departing exterior overwrite the new scene owner.
      if (scene.background === background) scene.background = previousBackground;
      if (scene.fog === fog) scene.fog = previousFog;
      if (scene.environment === reflectionTexture) {
        scene.environment = previousEnvironment;
        scene.environmentIntensity = previousEnvironmentIntensity;
        scene.environmentRotation.copy(previousRotation);
      }
    };
  }, [active, background, environmentIntensity, fog, invalidate, reflectionTexture, scene]);

  return null;
}

export const CommercialMapEnvironment = memo(function CommercialMapEnvironment({
  staticDaylight = false,
  active = true,
  extent,
  shadowExtent = extent,
  hydrologicalModeActive,
  reducedGraphics,
  adaptiveQualityTier = 'HIGH',
  nightMode = false,
  ubiretamaPresentation,
}: CommercialMapEnvironmentProps) {
  const parkStore = useParkStore();
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const maximumAnisotropy = gl.capabilities.getMaxAnisotropy();
  const sunrisePhase = useCommercialMapStore((state) => state.sunrisePhase);
  const sunriseSequence = useCommercialMapStore((state) => state.sunriseSequence);
  const sunriseStartedAt = useCommercialMapStore((state) => state.sunriseStartedAt);
  const lightStep = useCommercialMapStore(state => staticDaylight ? 'opening' : state.lightStep);
  const look = !hydrologicalModeActive && (lightStep === 'dawn' || lightStep === 'dusk') ? lightStep : 'day';
  const motion = useNightMotion(nightMode);
  const extras = useMapFeatures();
  const rainModeActive = useCommercialMapStore((state) => state.rainModeActive);
  // Daylight materials also consume the night uniform when rain is omitted.
  const rain = useMemo(() => commercialRainRuntime(scene), [scene]);
  const cameraNavigating = useCommercialMapStore((state) => state.cameraNavigating);
  const mode: CommercialMapEnvironmentMode = hydrologicalModeActive ? 'hydrological' : 'normal';
  const warmDaylight = useParkAppearance() === 'warm-natural' && mode === 'normal';
  // Optional refinement after the first clock action only. Reuse the same
  // renderer cache in both appearances. Opening, the public park and area
  // links keep their existing network path.
  const clouds = useWarmParkTexture('clouds', lightStep !== 'opening');
  const duskField = useWarmParkTexture("dusk", active && look === "dusk");
  const grass = useWarmParkTexture('grass', (active || staticDaylight) && warmDaylight);
  const woodland = useWarmParkTexture('woodland', (active || staticDaylight) && warmDaylight);
  const cover = useWarmParkTexture('cover', (active || staticDaylight) && warmDaylight);
  useLayoutEffect(() => {
    setParkGroundAppearance(gl, { warm: warmDaylight, grass, woodland, cover });
    invalidate();
  }, [gl, invalidate, warmDaylight, grass, woodland, cover]);
  const palette = COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes[mode];
  const qualityTier: CommercialMapSunriseQualityTier = reducedGraphics
    ? 'reduced'
    : resolveCommercialMapEnvironmentQualityTier(adaptiveQualityTier, size);
  const initialQualityTier = useRef(qualityTier);
  const shadowMapSize = resolveCommercialMapExecutionPolicy(reducedGraphics ? 'LOW' : adaptiveQualityTier).shadowMapSize;
  // The floor lens and its back bar change the Canvas aspect, not the
  // exterior world. Size the public terrain against the stable park body.
  const cameraDistanceBounds = useMemo(() => {
    const host = staticDaylight && gl.domElement.closest('.park-body');
    return resolveCommercialMapCameraDistanceBounds({
      bounds: extent,
      verticalFovDegrees: !staticDaylight && camera instanceof THREE.PerspectiveCamera ? camera.fov : 38,
      aspect: host && host.clientHeight && host.clientWidth
        ? host.clientWidth / host.clientHeight : size.width / Math.max(size.height, 1),
    });
  }, [camera, extent, gl, size.height, size.width, staticDaylight]);
  const layout = useMemo(
    () => resolveCommercialMapEnvironmentLayout(
      extent,
      mode,
      qualityTier,
      cameraDistanceBounds.maxDistance,
    ),
    [cameraDistanceBounds.maxDistance, extent, mode, qualityTier],
  );
  const cloudOpacity = hydrologicalModeActive
    ? COMMERCIAL_MAP_ENVIRONMENT_CONFIG.clouds.hydrologicalOpacity
    : COMMERCIAL_MAP_ENVIRONMENT_CONFIG.clouds.opacity;
  const initialSunriseProgress = useRef(sunrisePhase === 'running' && !staticDaylight ? 0 : 1);
  const daylightFrame = useMemo(() => resolveCommercialMapSunriseFrame(1, mode), [mode]);
  const initialFrame = useMemo(
    () => resolveCommercialMapSunriseFrame(initialSunriseProgress.current, mode),
    [mode],
  );
  const sceneAnchor = useMemo(
    () => new THREE.Vector3(extent.centerX, 0, extent.centerZ),
    [extent.centerX, extent.centerZ],
  );
  const horizonTarget = useMemo(
    () => sceneAnchor.clone().addScaledVector(
      new THREE.Vector3(...COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.horizonDirection),
      layout.visualSunDistance,
    ),
    [layout.visualSunDistance, sceneAnchor],
  );
  const shadowFrustum = useMemo(
    () => resolveCommercialMapShadowFrustum(shadowExtent),
    [shadowExtent],
  );
  const shadowAnchor = useMemo(
    () => new THREE.Vector3(shadowFrustum.anchor[0], 0, shadowFrustum.anchor[1]),
    [shadowFrustum.anchor],
  );
  const sunTarget = useMemo(() => {
    const target = new THREE.Object3D();
    target.name = 'CommercialMapSolarTarget';
    target.position.copy(shadowAnchor);
    return target;
  }, [shadowAnchor]);
  const sunLight = useMemo(
    () => configureSunLight(sunTarget, shadowFrustum, initialQualityTier.current),
    [shadowFrustum, sunTarget],
  );
  useLayoutEffect(() => {
    const shadow = sunLight.shadow;
    if (commercialMapDiagnosticsEnabled) gl.domElement.dataset.commercialMapShadowResolution = String(shadowMapSize);
    if (shadow.mapSize.x === shadowMapSize) return;
    // Only the target changes. Keep the light count/identity and shader layout.
    shadow.map?.dispose();
    shadow.map = null;
    shadow.mapSize.set(shadowMapSize, shadowMapSize);
    shadow.radius = resolveShadowRadiusTexels(3, shadowMapSize);
    shadow.needsUpdate = true;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, invalidate, shadowMapSize, sunLight]);
  const activeGroundTextures = useMemo(() => {
    // Keep the same map slots (and shader key) across profiles. Only Classic
    // ever needs to paint and upload the three regional 256-square textures.
    const solid = (rgba: number[]) => {
      const texture = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
      texture.needsUpdate = true;
      return texture;
    };
    const white = solid([255, 255, 255, 255]);
    const flatNormal = solid([128, 128, 255, 255]);
    let classic: ReturnType<typeof openGroundTextureBundleForEntity> = null;
    return {
      map: white, roughnessMap: white, normalMap: flatNormal,
      classic() {
        if (!classic) {
          markCommercialMapStage('environment:textures:start');
          const repeat = layout.outerGroundSize / ACTIVE_GROUND_PROFILE.tileWorldSize;
          classic = openGroundTextureBundleForEntity(ACTIVE_GROUND_PROFILE, maximumAnisotropy, {
            wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping,
            repeat: [repeat, repeat],
          });
          markCommercialMapStage('environment:textures:end');
        }
        return classic;
      },
      dispose() { white.dispose(); flatNormal.dispose(); classic?.dispose(); },
    };
  }, [layout.outerGroundSize, maximumAnisotropy]);
  const normalGroundMaterial = useMemo(() => {
    markCommercialMapStage('environment:materials:start');
    const createBaseMaterial = () => new THREE.MeshStandardMaterial({
      name: 'CommercialMapOuterGroundMaterial',
      color: COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.normal.activeGround,
      map: activeGroundTextures.map,
      normalMap: activeGroundTextures.normalMap,
      normalScale: ACTIVE_GROUND_NORMAL_SCALE,
      roughnessMap: activeGroundTextures.roughnessMap,
      roughness: 0.98,
      metalness: 0,
      envMapIntensity: 0.12,
    });
    const material = createBaseMaterial();
    markCommercialMapStage('environment:materials:end');
    const terrainDetail = resolveTerrainMultiscaleQualityOptions(
      COMMERCIAL_MAP_CANONICAL_CONTENT.materialProfile,
      cameraDistanceBounds.maxDistance,
      [extent.centerX, extent.centerZ],
    );
    if (!terrainDetail) return applyInteriorGroundMaterial(material, 'internal-base');

    try {
      return applyInteriorGroundMaterial(applyTerrainMultiscaleDetail(material, terrainDetail), 'internal-base');
    } catch (error) {
      // Shader customization is presentation-only. A driver/library mismatch
      // must retain the original opaque PBR terrain instead of losing Canvas.
      material.dispose();
      if (commercialMapDiagnosticsEnabled) {
        gl.domElement.dataset.commercialMapTerrainMaterialError = error instanceof Error
          ? error.message
          : String(error);
      }
      return createBaseMaterial();
    }
  }, [
    activeGroundTextures,
    cameraDistanceBounds.maxDistance,
    extent.centerX,
    extent.centerZ,
    gl,
  ]);
  useLayoutEffect(() => {
    if (warmDaylight) return;
    const classic = activeGroundTextures.classic();
    if (!classic) return;
    normalGroundMaterial.map = classic.map;
    normalGroundMaterial.normalMap = classic.normalMap;
    normalGroundMaterial.roughnessMap = classic.roughnessMap;
    invalidate();
  }, [activeGroundTextures, normalGroundMaterial, warmDaylight, invalidate]);
  const hydrologicalGroundMaterial = useMemo(() => extras.hydrology_enabled ? new THREE.MeshStandardMaterial({
    name: 'CommercialMapHydrologicalOuterGroundMaterial',
    color: COMMERCIAL_MAP_ENVIRONMENT_CONFIG.palettes.hydrological.activeGround,
    roughness: 0.98,
    metalness: 0,
    envMapIntensity: 0.08,
  }) : null, [extras.hydrology_enabled]);
  const activeGroundMaterial = hydrologicalModeActive && hydrologicalGroundMaterial
    ? hydrologicalGroundMaterial
    : normalGroundMaterial;
  useLayoutEffect(() => publishContinuousGround(scene, {
    material: activeGroundMaterial,
    center: [extent.centerX, extent.centerZ],
    size: layout.outerGroundSize,
  }), [activeGroundMaterial, extent.centerX, extent.centerZ, layout.outerGroundSize, scene]);
  useLayoutEffect(() => {
    const terrainDetail = resolveTerrainMultiscaleQualityOptions(
      COMMERCIAL_MAP_CANONICAL_CONTENT.materialProfile,
      cameraDistanceBounds.maxDistance,
      [extent.centerX, extent.centerZ],
    );
    if (!terrainDetail) return;
    try {
      applyTerrainMultiscaleDetail(normalGroundMaterial, terrainDetail);
    } catch {
      // The installed program stays; compile already kept a PBR fallback.
    }
  }, [
    cameraDistanceBounds.maxDistance,
    extent.centerX,
    extent.centerZ,
    normalGroundMaterial,
  ]);
  // PMREM dimensions enter every PBR program cache key. A technical tier must
  // never invalidate the park's materials or alter its reflection definition.
  const reflectionTextureWidth = COMMERCIAL_MAP_CANONICAL_CONTENT.reflectionTextureWidth;
  const { sky, celestialSun, reflectionTexture } = useCommercialMapAtmosphereResources({
    initialFrame, mode, palette, cloudOpacity,
    skyScale: layout.skyScale,
    centerX: extent.centerX,
    centerZ: extent.centerZ,
    visualSunDistance: layout.visualSunDistance,
    reflectionTextureWidth,
  });
  useLayoutEffect(() => {
    if (!clouds) return;
    sky.material.uniforms.cloudFieldMap.value = clouds;
    invalidate();
  }, [clouds, invalidate, sky]);
  useLayoutEffect(() => {
    if (!duskField) return;
    sky.material.uniforms.duskField.value = duskField;
    invalidate();
  }, [duskField, invalidate, sky]);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemisphereRef = useRef<THREE.HemisphereLight>(null);
  const outerGroundRef = useRef<THREE.Mesh>(null);
  const clock = useRef(createLightBlend(look));
  const playback = useRef({ sequence: -1, progress: initialSunriseProgress.current, from: 0, elapsed: 0, rewinding: false });
  const timeline = useRef({
    sequence: -1,
    lastAppliedProgress: -1,
    lastShadowUpdateAt: Number.NEGATIVE_INFINITY,
    lastDiagnosticBucket: -1,
    lastCameraSignature: '',
    nightBlend: nightMode ? 1 : 0,
  });
  const frameDirection = useMemo(() => new THREE.Vector3(), []);
  const sunFacingDirection = useMemo(() => new THREE.Vector3(), []);
  const projectedSunPosition = useMemo(() => new THREE.Vector3(), []);
  const cameraWorldPosition = useMemo(() => new THREE.Vector3(), []);
  const cameraForward = useMemo(() => new THREE.Vector3(), []);
  const sunWorldScratch = useMemo(() => new THREE.Vector3(), []);
  const fogColor = useMemo(() => new THREE.Color(), []);
  const preSunriseFog = useMemo(
    () => new THREE.Color(COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.colors.preSunriseHorizon),
    [],
  );
  const finalSunriseFog = useMemo(
    () => new THREE.Color(mode === 'hydrological'
      ? palette.horizon
      : COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.colors.finalHorizonCool),
    [mode, palette.horizon],
  );
  // One background object per palette; the night blend mutates its channels
  // in the frame loop so the scene never swaps the owner during a transition.
  const dayBackground = useMemo(() => new THREE.Color(palette.fallback), [palette.fallback]);
  const background = useMemo(() => new THREE.Color(palette.fallback), [palette.fallback]);
  const fog = useMemo(() => new THREE.Fog(preSunriseFog, 0, 1), [preSunriseFog]);
  const nightColors = useMemo(() => ({
    background: new THREE.Color(COMMERCIAL_MAP_NIGHT_ATMOSPHERE.background),
    fog: new THREE.Color(COMMERCIAL_MAP_NIGHT_ATMOSPHERE.fog),
    ambient: new THREE.Color(COMMERCIAL_MAP_NIGHT_ATMOSPHERE.ambientColor),
    hemisphereSky: new THREE.Color(COMMERCIAL_MAP_NIGHT_ATMOSPHERE.hemisphereSky),
    hemisphereGround: new THREE.Color(COMMERCIAL_MAP_NIGHT_ATMOSPHERE.hemisphereGround),
  }), []);
  const dayColors = useMemo(() => ({
    ambient: new THREE.Color(DAY_AMBIENT_COLOR),
    hemisphereSky: new THREE.Color(palette.horizon),
    hemisphereGround: new THREE.Color(palette.hemisphereGround),
  }), [palette.hemisphereGround, palette.horizon]);
  const dayFogColor = useMemo(() => new THREE.Color(), []);
  const rainColors = useMemo(() => ({
    day: new THREE.Color('#879ba9'), night: new THREE.Color('#172433'),
    ambient: new THREE.Color('#b8d0df'), ground: new THREE.Color('#445d56'),
    mixed: new THREE.Color(),
  }), []);

  useLayoutEffect(() => {
    fog.near = layout.fogNear;
    fog.far = layout.fogFar;
  }, [fog, layout.fogFar, layout.fogNear]);

  useSceneResource(normalGroundMaterial, (m) => m.dispose());

  useSceneResource(hydrologicalGroundMaterial, (m) => m.dispose());

  useLayoutEffect(() => {
    timeline.current.sequence = sunriseSequence;
    timeline.current.lastAppliedProgress = -1;
    timeline.current.lastShadowUpdateAt = Number.NEGATIVE_INFINITY;
    timeline.current.lastDiagnosticBucket = -1;
    timeline.current.lastCameraSignature = '';
    invalidate();
  }, [
    active,
    celestialSun,
    invalidate,
    layout.fogFar,
    layout.fogNear,
    layout.naturalFogNear,
    layout.naturalFogFar,
    mode,
    nightMode,
    look,
    rainModeActive,
    qualityTier,
    sky,
    sunLight,
    warmDaylight,
    sunrisePhase,
    sunriseSequence,
    sunriseStartedAt,
  ]);

  useEffect(() => {
    // CommercialMapSceneShaderWarmup owns the full scene. Warm only the two outer-ground variants
    // here, using the live scene as the lighting environment, so startup does
    // not traverse and compile hundreds of unrelated meshes twice.
    const compileStartedAt = typeof performance === 'undefined' ? Date.now() : performance.now();
    const programsBefore = gl.info.programs?.length ?? 0;
    const outerGround = outerGroundRef.current;
    const attachedMaterial = outerGround?.material;
    // Both mode-specific materials stay alive for the Environment lifetime.
    // Compile each variant during startup so switching Hydrological mode never
    // allocates textures or compiles a new terrain program inside the gesture.
    const groundMaterials = [normalGroundMaterial, hydrologicalGroundMaterial];
    try {
      for (const groundMaterial of groundMaterials) {
        if (!groundMaterial || (staticDaylight && groundMaterial === hydrologicalGroundMaterial)) continue;
        if (outerGround) outerGround.material = groundMaterial;
        if (outerGround) gl.compile(outerGround, camera, scene);
      }
      if (!outerGround) gl.compile(scene, camera);
    } finally {
      if (outerGround && attachedMaterial) outerGround.material = attachedMaterial;
    }
    if (commercialMapDiagnosticsEnabled) {
      const compileCompletedAt = typeof performance === 'undefined' ? Date.now() : performance.now();
      gl.domElement.dataset.commercialMapShaderCompilation = JSON.stringify({
        startedAt: Number(compileStartedAt.toFixed(2)),
        durationMs: Number((compileCompletedAt - compileStartedAt).toFixed(2)),
        programsBefore,
        programsAfter: gl.info.programs?.length ?? 0,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      });
    }
    invalidate();
  }, [
    camera,
    gl,
    hydrologicalGroundMaterial,
    invalidate,
    normalGroundMaterial,
    staticDaylight,
    scene,
  ]);

  useEffect(() => () => {
    sunLight.shadow.map?.dispose();
  }, [sunLight]);

  useSceneResource(activeGroundTextures, (t) => t.dispose());

  useFrame((_state, delta) => {
    if (!active) return;
    const liveState = parkStore.getState();
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    const isRunning = !staticDaylight && liveState.sunrisePhase === 'running';
    const compiling = isCommercialSceneCompiling(gl);
    const progress = advanceSunrisePlayback(
      playback.current, liveState.sunriseSequence, isRunning, !isRunning, delta, compiling || document.hidden || nightMode,
    );
    if (compiling || document.hidden) return;
    const nightTarget = nightMode ? 1 : 0;
    // A night focus borrows the sky, never the clock position. Keep its solar
    // bearing fixed during fade-out. Reorient under darkness before relighting.
    const blend = clock.current;
    const clockChanged = !nightMode && advanceLightBlend(blend, look, delta,
      motion.reduced || timeline.current.nightBlend === 1 || hydrologicalModeActive);
    const dampedNight = motion.reduced ? nightTarget : THREE.MathUtils.damp(
      timeline.current.nightBlend,
      nightTarget,
      nightMode
        ? COMMERCIAL_MAP_NIGHT_ATMOSPHERE.blendInLambda
        : COMMERCIAL_MAP_NIGHT_ATMOSPHERE.blendOutLambda,
      motion.delta(delta),
    );
    const nightSettled = Math.abs(dampedNight - nightTarget) < 0.0015;
    const nightBlend = nightSettled ? nightTarget : dampedNight;
    const nightChanged = nightBlend !== timeline.current.nightBlend;
    timeline.current.nightBlend = nightBlend;
    commercialMapFrameActivity(gl).nightBlend = nightBlend;
    const raining = !staticDaylight && extras.rain_enabled && liveState.rainModeActive;
    const rainBlend = advanceRainBlend(rain.blend.value, raining, delta);
    const rainChanged = rainBlend !== rain.blend.value;
    rain.blend.value = rainBlend;
    rain.night.value = nightBlend;
    const rainSettled = rainBlend === (raining ? 1 : 0);
    // A slow or failed optional decode must never block the next gesture.
    const detail = sky.material.uniforms.cloudFieldWeight;
    const fieldTarget = !hydrologicalModeActive && clouds ? blend.dawn + blend.dusk : 0;
    const previousDetail = detail.value;
    detail.value = motion.reduced || timeline.current.nightBlend === 1
      ? fieldTarget : Math.min(fieldTarget, previousDetail + Math.min(delta, .05) * 5);
    const skyUniforms = sky.material.uniforms;
    const duskDetail = skyUniforms.duskDetail;
    const previousDuskDetail = duskDetail.value;
    const duskReady =
      skyUniforms.duskField.value !== skyUniforms.cloudNoise.value;
    // Keep the decoded field while leaving dusk. Only a late upload needs
    // its own fade. The clock already interpolates between complete skies.
    const duskTarget = Number(duskReady && blend.dusk > 0);
    duskDetail.value =
      motion.reduced || nightBlend === 1
        ? duskTarget
        : Math.min(duskTarget, previousDuskDetail + Math.min(delta, 0.05) * 4);
    rain.dusk.value = hydrologicalModeActive
      ? 0
      : blend.dusk * (1 - nightBlend) * (1 - 0.64 * rainBlend);
    const frameChanged =
      previousDuskDetail !== duskDetail.value ||
      progress !== timeline.current.lastAppliedProgress ||
      liveState.sunriseSequence !== timeline.current.sequence ||
      clockChanged ||
      nightChanged ||
      rainChanged ||
      previousDetail !== detail.value;
    const cameraSignature = commercialMapDiagnosticsEnabled
      ? [
          ...camera.matrixWorld.elements,
          ...camera.projectionMatrix.elements,
        ].map((value) => value.toFixed(4)).join(':')
      : '';
    const diagnosticsStale = commercialMapDiagnosticsEnabled
      && cameraSignature !== timeline.current.lastCameraSignature;
    if (
      duskDetail.value !== duskTarget ||
      detail.value !== fieldTarget ||
      (isRunning &&
        !hasSunrisePlaybackFinished(playback.current) &&
        !nightMode) ||
      (!nightMode && lightBlendPending(blend)) ||
      !nightSettled ||
      !rainSettled
    ) {
      requestCommercialMapAnimationFrame(gl, invalidate, COMMERCIAL_MAP_ANIMATION.environment);
    }
    if (isRunning && hasSunrisePlaybackFinished(playback.current)) liveState.completeSunrise(liveState.sunriseSequence);
    // A camera-only frame may need a new depth crop even if the clock is
    // idle. Do not wake the atmosphere, regenerate reflections or resize DPR.
    const dayAtStreet = gl.shadowMap.enabled && !hydrologicalModeActive && progress === 1
      && !nightBlend && blend.dawn === 0 && blend.dusk === 0;
    if (syncDaylightShadowWindow(sunLight, shadowFrustum, shadowExtent,
      daylightFrame.direction, dayAtStreet ? camera.position : undefined)) {
      sunLight.shadow.needsUpdate = true;
      gl.shadowMap.needsUpdate = true;
    }
    if (!frameChanged && !diagnosticsStale) return;

    const frame = progress === 1 ? daylightFrame : resolveCommercialMapSunriseFrame(progress, mode);
    const morning = hydrologicalModeActive ? 0 : blend.dawn;
    const evening = hydrologicalModeActive ? 0 : blend.dusk;
    const twilight = morning + evening;
    if (frameChanged) {
      timeline.current.sequence = liveState.sunriseSequence;
      timeline.current.lastAppliedProgress = progress;
      if (twilight > 0) setSolarDirection(frameDirection, morning, evening);
      else frameDirection.set(...frame.direction);
      updateSkyFrame(sky, frame, frameDirection);
      const uniforms = sky.material.uniforms;
      const disc = celestialSun.material.uniforms;
      const fraction = twilight > 0 ? evening / twilight : 0;
      uniforms.twilight.value.set(twilight, fraction, blendLightLevel(0, 'cloudOpacity', 1 - fraction, fraction));
      if (twilight > 0) {
        blendLightColor(uniforms.clock_zenith.value, 'zenith', 1 - fraction, fraction);
        blendLightColor(uniforms.clock_upper.value, 'upper', 1 - fraction, fraction);
        blendLightColor(uniforms.clock_horizon.value, 'horizon', 1 - fraction, fraction);
        blendLightColor(uniforms.clock_horizonCool.value, 'horizonCool', 1 - fraction, fraction);
        blendLightColor(uniforms.clock_cloudShade.value, 'cloudShade', 1 - fraction, fraction);
        blendLightColor(uniforms.clock_cloudEdge.value, 'cloudEdge', 1 - fraction, fraction);
      }
      disc.uClockScale.value = blendLightLevel(1, 'discScale', morning, evening);
      blendLightColor(disc.uSunCore.value.copy(DAY_DISC.core), 'core', morning, evening);
      blendLightColor(disc.uSunEdge.value.copy(DAY_DISC.edge), 'core', morning, evening);
      blendLightColor(disc.uCorona.value.copy(DAY_DISC.corona), 'corona', morning, evening);
      updateCelestialSun(
        celestialSun,
        sceneAnchor,
        layout.visualSunDistance,
        frameDirection,
        sunFacingDirection,
        frame,
      );
      // The shadow camera orbits the park anchor at the fitted distance; the
      // visual sun disc and sky keep the wider scene anchor.
      const previousSunX = sunLight.position.x;
      const previousSunY = sunLight.position.y;
      const previousSunZ = sunLight.position.z;
      sunLight.position.copy(shadowAnchor).addScaledVector(frameDirection, shadowFrustum.distance);
      const daylight = 1 - nightBlend;
      const night = COMMERCIAL_MAP_NIGHT_ATMOSPHERE;
      const warm = warmDaylight ? frame.easedProgress * daylight * (1 - rainBlend) : 0;
      // Set scene-referred illumination before the one ACES transform in each
      // render path. Changing camera exposure would also grade the sales marks.
      sunLight.color.lerpColors(CLASSIC_DAYLIGHT.sun, NATURAL_DAYLIGHT.sun, warm);
      const clear = daylight * (1 - rainBlend);
      blendLightColor(sunLight.color, 'sun', morning * clear, evening * clear);
      const solar = blendLightLevel(frame.sunlightIntensity * (1 + warm * .12), 'sunlight', morning, evening);
      fitClockShadow(sunLight, frameDirection, shadowExtent, shadowFrustum, twilight);
      updateSolarShadow(sunLight, gl, solar * daylight * (1 - rainBlend * (.7 + .22 * twilight)),
        previousSunX !== sunLight.position.x || previousSunY !== sunLight.position.y || previousSunZ !== sunLight.position.z);
      sky.material.uniforms.finalSunriseHorizon.value.lerpColors(CLASSIC_DAYLIGHT.horizon, NATURAL_DAYLIGHT.horizon, warm);
      sky.material.uniforms.finalSunriseUpper.value.lerpColors(CLASSIC_DAYLIGHT.upper, NATURAL_DAYLIGHT.upper, warm);
      celestialSun.material.uniforms.uNightBlend.value = nightBlend;
      celestialSun.material.uniforms.uRainBlend.value = rainBlend;
      sky.material.uniforms.nightBlend.value = nightBlend;
      sky.material.uniforms.rainBlend.value = rainBlend;
      sunLight.shadow.radius = resolveShadowRadiusTexels(
        frame.shadowRadius + rainBlend * 1.5 + evening * 2,
        sunLight.shadow.mapSize.x,
      );
      sunTarget.updateMatrixWorld();
      sunLight.updateMatrixWorld();
      if (ambientRef.current) {
        ambientRef.current.intensity = THREE.MathUtils.lerp(
          frame.ambientIntensity,
          night.ambientIntensity,
          nightBlend,
        );
        ambientRef.current.color.lerpColors(dayColors.ambient, nightColors.ambient, nightBlend);
        blendLightColor(ambientRef.current.color, 'ambient', morning * clear, evening * clear);
        ambientRef.current.color.lerp(rainColors.ambient, rainBlend * .2 * daylight);
        ambientRef.current.intensity *= (1 + rainBlend * .08) * (1 - warm * .28);
        ambientRef.current.intensity = blendLightLevel(ambientRef.current.intensity, 'ambientIntensity',
          morning * clear, evening * clear);
      }
      if (hemisphereRef.current) {
        hemisphereRef.current.intensity = THREE.MathUtils.lerp(
          frame.hemisphereIntensity,
          night.hemisphereIntensity,
          nightBlend,
        );
        hemisphereRef.current.color.lerpColors(
          dayColors.hemisphereSky,
          nightColors.hemisphereSky,
          nightBlend,
        );
        hemisphereRef.current.groundColor.lerpColors(
          dayColors.hemisphereGround,
          nightColors.hemisphereGround,
          nightBlend,
        );
        hemisphereRef.current.color.lerp(NATURAL_DAYLIGHT.skyFill, warm);
        hemisphereRef.current.groundColor.lerp(NATURAL_DAYLIGHT.groundFill, warm);
        blendLightColor(hemisphereRef.current.color, 'skyFill', morning * clear, evening * clear);
        blendLightColor(hemisphereRef.current.groundColor, 'groundFill', morning * clear, evening * clear);
        hemisphereRef.current.intensity = blendLightLevel(hemisphereRef.current.intensity * (1 - warm * .12), 'hemisphereIntensity',
          morning * clear, evening * clear);
        hemisphereRef.current.color.lerp(rainColors.ambient, rainBlend * .25 * daylight);
        hemisphereRef.current.groundColor.lerp(rainColors.ground, rainBlend * .12 * daylight);
        hemisphereRef.current.intensity *= 1 - rainBlend * .18;
      }
      dayFogColor.lerpColors(preSunriseFog, finalSunriseFog, frame.cloudWarmth);
      dayFogColor.lerp(NATURAL_DAYLIGHT.horizon, warm);
      blendLightColor(dayFogColor, 'fog', morning, evening);
      fogColor.lerpColors(dayFogColor, nightColors.fog, nightBlend);
      fog.color.copy(fogColor);
      background.lerpColors(dayBackground, nightColors.background, nightBlend);
      rainColors.mixed.lerpColors(rainColors.day, rainColors.night, nightBlend);
      fog.color.lerp(rainColors.mixed, rainBlend * .72);
      background.lerp(rainColors.mixed, rainBlend * .78);
      // Keep every legal camera framing clear. Weather reduces distant contrast
      // beyond the park without obscuring lots at the maximum zoom distance.
      fog.near = layout.fogNear * (1 - rainBlend * .1);
      fog.far = layout.fogFar * (1 - rainBlend * .22);
      fog.near = THREE.MathUtils.lerp(fog.near, layout.naturalFogNear, warm);
      fog.far = THREE.MathUtils.lerp(fog.far, layout.naturalFogFar, warm);
      scene.environmentIntensity = THREE.MathUtils.lerp(
        blendLightLevel(frame.environmentIntensity * (1 - warm * .15), 'environmentIntensity', morning, evening),
        night.environmentIntensity,
        nightBlend,
      ) * (1 - rainBlend * .2);
      // Three r170 negates this Euler for the PMREM lookup. Rotate the existing
      // daylight lobe into the new bearing, then undo it for interiors/night.
      if (scene.environment === reflectionTexture) {
        const rotation = clear;
        scene.environmentRotation.set(
          (Math.asin(frameDirection.y) - THREE.MathUtils.degToRad(COMMERCIAL_MAP_ENVIRONMENT_CONFIG.sunrise.endElevationDegrees)) * rotation,
          Math.atan2(-frameDirection.x, -frameDirection.z) * rotation, 0,
        );
      }
    }

    const diagnosticBucket = progress >= 1 ? 2 : progress >= 0.45 ? 1 : 0;
    if (
      commercialMapDiagnosticsEnabled
      && (diagnosticBucket !== timeline.current.lastDiagnosticBucket || diagnosticsStale
        || (clockChanged && !lightBlendPending(blend)) || (nightChanged && nightSettled))
    ) {
      timeline.current.lastDiagnosticBucket = diagnosticBucket;
      timeline.current.lastCameraSignature = cameraSignature;
      camera.getWorldPosition(cameraWorldPosition);
      camera.getWorldDirection(cameraForward);
      projectedSunPosition
        .copy(cameraWorldPosition)
        .addScaledVector(frameDirection, layout.visualSunDistance)
        .project(camera);
      gl.domElement.dataset.commercialMapSunriseDiagnostics = JSON.stringify({
        qualityTier,
        progress: Number(progress.toFixed(4)),
        lightStep, nightBlend, twilight,
        direction: frameDirection.toArray().map((value) => Number(value.toFixed(5))),
        horizonTarget: horizonTarget.toArray().map((value) => Number(value.toFixed(2))),
        sunWorld: sunWorldScratch
          .copy(sceneAnchor)
          .addScaledVector(frameDirection, layout.visualSunDistance)
          .toArray()
          .map((value) => Number(value.toFixed(2))),
        sunNdc: projectedSunPosition.toArray().map((value) => Number(value.toFixed(4))),
        cameraPosition: camera.matrixWorld.elements
          .slice(12, 15)
          .map((value) => Number(value.toFixed(2))),
        cameraForward: cameraForward.toArray().map((value) => Number(value.toFixed(5))),
        sunViewDot: Number(cameraForward.dot(frameDirection).toFixed(5)),
        cameraFar: camera instanceof THREE.PerspectiveCamera ? camera.far : null,
        safeCameraMaxDistance: Number(cameraDistanceBounds.maxDistance.toFixed(3)),
        fogNear: Number(fog.near.toFixed(3)),
        fogFar: Number(fog.far.toFixed(3)),
        azimuthMapDegrees: THREE.MathUtils.radToDeg(Math.atan2(frameDirection.x, -frameDirection.z)),
        elevationDegrees: THREE.MathUtils.radToDeg(Math.asin(frameDirection.y)),
        renderer: {
          calls: gl.info.render.calls,
          triangles: gl.info.render.triangles,
          programs: gl.info.programs?.length ?? 0,
          geometries: gl.info.memory.geometries,
          textures: gl.info.memory.textures,
        },
      });
    }

  });

  return (
    <>
      <CommercialMapSceneEnvironment
        active={active}
        background={background}
        fog={fog}
        reflectionTexture={reflectionTexture}
        environmentIntensity={initialFrame.environmentIntensity}
      />
      <group visible={active}>
      {/* Sky and sun blend towards the night palette inside their shaders;
          the frame loop owns light colours/intensities from the first frame. */}
      <primitive object={sky} dispose={null} />
      {!staticDaylight && <primitive object={celestialSun} dispose={null} />}
      <primitive object={sunTarget} dispose={null} />
      <primitive object={sunLight} dispose={null} />
      <ambientLight
        ref={ambientRef}
        color={DAY_AMBIENT_COLOR}
        intensity={initialFrame.ambientIntensity}
      />
      <hemisphereLight
        ref={hemisphereRef}
        args={[
          palette.horizon,
          palette.hemisphereGround,
          initialFrame.hemisphereIntensity,
        ]}
      />
      <mesh
        name="commercial-map-ground-plane"
        ref={outerGroundRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[extent.centerX, COMMERCIAL_MAP_GROUND_ELEVATION, extent.centerZ]}
        receiveShadow
        raycast={NO_RAYCAST}
      >
        <planeGeometry args={[layout.outerGroundSize, layout.outerGroundSize]} />
        {/* R3F never auto-disposes primitive objects. Passing dispose={null}
            here would overwrite MeshStandardMaterial.dispose at runtime. */}
        <primitive object={activeGroundMaterial} attach="material" />
      </mesh>
      <group visible={mode === 'normal'}>
        <EssentialSceneLayer id="territorial-context">
          <TerritorialEnvironment reducedGraphics={COMMERCIAL_MAP_CANONICAL_CONTENT.reducedGraphics} ubiretamaPresentation={ubiretamaPresentation} />
        </EssentialSceneLayer>
      </group>
      </group>
      {/* Motion keeps the same effects; the DPR owner controls framebuffer cost. */}
      {staticDaylight ? <SunrisePostProcessing qualityTier="reduced" enabled={false} /> : <SunrisePostProcessing
        qualityTier={qualityTier}
        enabled={active}
        interactionActive={active && cameraNavigating}
      />}
    </>
  );
});
