import { retryFailedAlvoradaAsset } from '../alvoradaAssets';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createPlaceholderTexture,
  loadAlvoradaTexture,
  releaseAlvoradaTexture,
} from '../alvoradaTextures';
import type { AlvoradaQualityProfile } from '../capabilities';
import { getEarthTextureSet, ORBITAL_SKY_URL } from '../earthAssets';
import { EARTH_RADIUS, latitudeLongitudeToVector3 } from '../geo';
import { useAlvoradaReadiness, useAlvoradaTimeline } from '../TimelineContext';
import { SANTA_ROSA_ATMOSPHERIC_HANDOFF } from '../orbitalCamera';
import { deriveAlvoradaVisualState } from '../timeline';
import { placeOrbitalRocket } from '../orbitalFlight';
import { OrbitalRocket } from './OrbitalRocket';
import { skyFragmentShader, skyVertexShader } from './orbitalSky';

/** Secondary maps fade in over this many seconds of authored time once decoded. */
const SECONDARY_ARRIVAL_SECONDS = 0.62;
const layers = ['field', 'cloud', 'night', 'normal', 'detail'] as const;
type Layer = typeof layers[number];

const earthVertexShader = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const earthFragmentShader = `
  uniform sampler2D dayMap;
  uniform sampler2D dayDetailMap;
  uniform sampler2D nightMap;
  uniform sampler2D normalMap;
  uniform sampler2D cloudMap;
  uniform vec3 sunDirection;
  uniform float opacity;
  uniform float cloudOffset;
  uniform float detailMix;
  uniform float nightMix;
  uniform float normalMix;
  uniform float cloudMix;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  void main() {
    // The base albedo presents the globe; the detail tier crossfades in later.
    // A 1024² window of the 4096×2048 satellite map. Atlas rows run from
    // north to south, texture v runs from south to north. Feather the join.
    vec2 patchUv = vUv * vec2(4.0, 2.0) - vec2(0.875, 0.25);
    vec2 edge = min(patchUv, 1.0 - patchUv);
    float coverage = smoothstep(0.0, 0.05, min(edge.x, edge.y));
    vec3 albedo = mix(texture2D(dayMap, vUv).rgb, texture2D(dayDetailMap, patchUv).rgb, coverage * detailMix);
    vec3 cities = texture2D(nightMap, vUv).rgb * nightMix;
    vec3 normal = normalize(vWorldNormal);
    // Transform the tangent-space normal into the globe frame; R alone is not height.
    vec3 tangent = normalize(vec3(-normal.z, 0.0001, normal.x));
    vec3 bitangent = normalize(cross(normal, tangent));
    vec3 detail = (texture2D(normalMap, vUv).xyz * 2.0 - 1.0) * normalMix;
    vec3 surfaceNormal = normalize(normal + (tangent * detail.x + bitangent * detail.y) * 0.16);
    float solarAngle = dot(normal, sunDirection);
    float day = smoothstep(-0.14, 0.22, solarAngle);
    float night = 1.0 - smoothstep(-0.2, 0.08, solarAngle);
    float diffuse = max(dot(surfaceNormal, sunDirection), 0.0);
    // Source blue chroma identifies open water without another mask texture.
    float water = smoothstep(0.003, 0.045, albedo.b - max(albedo.r, albedo.g));
    vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
    vec3 halfVector = normalize(sunDirection + viewDirection);
    float reflection = pow(max(dot(surfaceNormal, halfVector), 0.0), 100.0) * water * day;
    vec2 cloudUv = vec2(fract(vUv.x + cloudOffset + 0.0015), vUv.y);
    float cloudShadow = texture2D(cloudMap, cloudUv).r * day * cloudMix;
    vec3 surface = albedo * (0.045 + day * 0.2 + diffuse * 1.26);
    surface += vec3(0.001, 0.018, 0.062) * water * day;
    surface *= 1.0 - cloudShadow * 0.15;
    // One geographically registered emission term, suppressed across the terminator.
    surface += cities * vec3(1.0, 0.68, 0.32) * night * 1.55;
    surface += vec3(1.0, 0.86, 0.64) * reflection * 0.38;
    // Increased optical path at grazing angles gives a blue horizon on the
    // sunlit side. Keep the night side deep enough to resolve the city lights.
    float grazing = 1.0 - clamp(dot(normal, viewDirection), 0.0, 1.0);
    float scatter = pow(grazing, 3.0) * (0.045 + 0.955 * day);
    surface += scatter * vec3(0.10, 0.39, 1.05);
    surface += pow(grazing, 10.0) * day * vec3(0.42, 0.68, 0.96);
    gl_FragColor = vec4(surface, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const cloudFragmentShader = `
  uniform sampler2D cloudMap;
  uniform vec3 sunDirection;
  uniform float opacity;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;
  void main() {
    // Native satellite luminance retains thin cloud filaments as transparency.
    float density = texture2D(cloudMap, vUv).r;
    if (density < 0.02) discard;
    float sunlight = smoothstep(-0.18, 0.5, dot(normalize(vWorldNormal), sunDirection));
    float body = smoothstep(0.04, 0.8, density);
    vec3 color = mix(vec3(0.018, 0.034, 0.066), vec3(0.91, 0.94, 0.97), sunlight);
    color *= mix(0.78, 1.0, body);
    gl_FragColor = vec4(color, density * opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function EarthScene({ quality }: { quality: AlvoradaQualityProfile }) {
  const timeline = useAlvoradaTimeline();
  const readiness = useAlvoradaReadiness();
  const { gl } = useThree();
  const root = useRef<THREE.Group>(null);
  const cloudMesh = useRef<THREE.Mesh>(null);
  const field = useRef<THREE.Mesh>(null);
  const rocket = useRef<THREE.Group>(null);
  // Keep network/decode asynchronous and stagger texture uploads across frames.
  const pending = useRef<Partial<Record<Layer, () => void>>>({});
  // The texture tier is fixed by the device profile and matches what the host
  // warmed; a narrow-container framing or a quality decline never reloads it.
  const [textures] = useState(() => getEarthTextureSet(quality.textureTier === 'mobile'));
  const [anisotropy] = useState(() => Math.min(quality.mobile ? 2 : 4, gl.capabilities.getMaxAnisotropy()));
  const placeholders = useMemo(() => ({
    day: createPlaceholderTexture([9, 22, 46, 255]),
    night: createPlaceholderTexture([0, 0, 0, 255]),
    normal: createPlaceholderTexture([128, 128, 255, 255]),
    cloud: createPlaceholderTexture([0, 0, 0, 0]),
  }), []);
  // Per-map arrival ramps (0 → 1) advanced by the authored clock.
  const arrival = useRef({ field: 0, night: 0, normal: 0, cloud: 0, detail: 0 });
  const arrived = useRef({ field: false, night: false, normal: false, cloud: false, detail: false });
  const sunDirection = useMemo(() => latitudeLongitudeToVector3(18, -9, 1).normalize(), []);
  const earthDefaults = useMemo(() => ({
    dayMap: { value: placeholders.day as THREE.Texture },
    dayDetailMap: { value: placeholders.day as THREE.Texture },
    nightMap: { value: placeholders.night as THREE.Texture },
    normalMap: { value: placeholders.normal as THREE.Texture },
    cloudMap: { value: placeholders.cloud as THREE.Texture },
    cloudOffset: { value: 0 },
    opacity: { value: 1 },
    detailMix: { value: 0 },
    nightMix: { value: 0 },
    normalMix: { value: 0 },
    cloudMix: { value: 0 },
    sunDirection: { value: sunDirection },
  }), [placeholders, sunDirection]);
  const cloudDefaults = useMemo(() => ({
    cloudMap: { value: placeholders.cloud as THREE.Texture },
    opacity: { value: 0 },
    sunDirection: { value: sunDirection },
  }), [placeholders, sunDirection]);
  const skyDefaults = useMemo(() => ({
    starField: { value: placeholders.night as THREE.Texture },
    sunDirection: { value: sunDirection },
    earthRadius: { value: EARTH_RADIUS },
    travel: { value: 0 },
    fieldMix: { value: 0 },
    opacity: { value: 1 },
  }), [placeholders, sunDirection]);

  // Fiber 9 copies the JSX uniforms. Only the mounted materials own the live samplers.
  const earthMaterial = useRef<THREE.ShaderMaterial>(null);
  const cloudMaterial = useRef<THREE.ShaderMaterial>(null);
  const skyMaterial = useRef<THREE.ShaderMaterial>(null);
  const decodedSurface = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    const earthUniforms = earthMaterial.current?.uniforms;
    const cloudUniforms = cloudMaterial.current?.uniforms;
    const skyUniforms = skyMaterial.current?.uniforms;
    if (!earthUniforms || !cloudUniforms || !skyUniforms) return;
    let active = true;
    const dayUrl = textures.surface;
    const configure = (texture: THREE.Texture, color: boolean) => {
      texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.anisotropy = anisotropy;
      texture.wrapS = THREE.RepeatWrapping;
      texture.needsUpdate = true;
      return texture;
    };

    // The base albedo is the only map the globe cannot appear without: it
    // gates the clock. Night lights, relief, clouds and the desktop detail
    // albedo fade in whenever they arrive.
    loadAlvoradaTexture(dayUrl).catch((error: unknown) => {
      if (!active) throw error;
      // Retry the critical base once; optional layer failures remain local.
      retryFailedAlvoradaAsset(dayUrl);
      return loadAlvoradaTexture(dayUrl);
    }).then((texture) => {
      if (!active) return;
      earthUniforms.dayMap.value = configure(texture, true);
      decodedSurface.current = texture;
      readiness.current.report({ kind: 'critical-assets-ready', detail: { url: dayUrl } });
    }).catch((error: unknown) => {
      if (!active) return;
      readiness.current.report({
        kind: 'asset-failed',
        detail: { critical: true, url: dayUrl, message: error instanceof Error ? error.message : String(error) },
      });
    });

    const secondary: Array<[string, keyof typeof arrived.current, boolean, (texture: THREE.Texture) => void]> = [
      [ORBITAL_SKY_URL, 'field', true, (texture) => {
        texture.anisotropy = 1;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        skyUniforms.starField.value = texture;
      }],
      [textures.nightLights, 'night', true, (texture) => { earthUniforms.nightMap.value = texture; }],
      [textures.normal, 'normal', false, (texture) => { earthUniforms.normalMap.value = texture; }],
      [textures.clouds, 'cloud', false, (texture) => {
        earthUniforms.cloudMap.value = texture;
        cloudUniforms.cloudMap.value = texture;
      }],
    ];
    if (textures.detail) {
      secondary.push([textures.detail, 'detail', true, (texture) => {
        texture.wrapS = THREE.ClampToEdgeWrapping;
        earthUniforms.dayDetailMap.value = texture;
      }]);
    }
    secondary.forEach(([url, key, color, bind]) => {
      loadAlvoradaTexture(url).then((texture) => {
        if (!active) return;
        pending.current[key] = () => {
          bind(configure(texture, color));
          arrived.current[key] = true;
        };
      }).catch((error: unknown) => {
        if (!active) return;
        // The globe stays presentable without a secondary map.
        readiness.current.report({
          kind: 'asset-failed',
          detail: { critical: false, url, message: error instanceof Error ? error.message : String(error) },
        });
      });
    });

    return () => {
      active = false;
      pending.current = {};
      decodedSurface.current = null;
      [dayUrl, ...secondary.map(([url]) => url)].forEach(releaseAlvoradaTexture);
      Object.values(placeholders).forEach((texture) => texture.dispose());
    };
  }, [anisotropy, placeholders, readiness, textures]);

  useFrame(({ camera }) => {
    const fade = deriveAlvoradaVisualState(timeline.current.elapsed).earthOpacity;
    if (root.current) root.current.visible = fade > 0.001;
    if (fade <= 0.001) return;
    const earthUniforms = earthMaterial.current?.uniforms;
    const cloudUniforms = cloudMaterial.current?.uniforms;
    const skyUniforms = skyMaterial.current?.uniforms;
    if (!earthUniforms || !cloudUniforms || !skyUniforms) return;
    // Stagger uploads behind the preparation veil too. Leave the first
    // albedo frame to the albedo alone, even on a warm cache.
    if (!decodedSurface.current || readiness.current.canonicalGlobeRendered) {
      for (const key of layers) {
        const upload = pending.current[key];
        if (!upload) continue;
        delete pending.current[key];
        upload();
        break;
      }
    }
    const step = timeline.current.delta / SECONDARY_ARRIVAL_SECONDS;
    for (const key of layers) {
      if (arrived.current[key] && arrival.current[key] < 1) {
        // Maps decoded before the first frame appear complete; later ones fade in.
        arrival.current[key] = timeline.current.elapsed === 0
          ? 1
          : Math.min(1, arrival.current[key] + step);
      }
    }
    const cloudRotation = timeline.current.ambientElapsed * 0.002;
    if (cloudMesh.current) cloudMesh.current.rotation.y = cloudRotation;
    earthUniforms.cloudOffset.value = cloudRotation / (Math.PI * 2);
    earthUniforms.opacity.value = fade;
    earthUniforms.detailMix.value = arrival.current.detail;
    earthUniforms.nightMix.value = arrival.current.night;
    earthUniforms.normalMix.value = arrival.current.normal;
    earthUniforms.cloudMix.value = arrival.current.cloud;
    cloudUniforms.opacity.value = fade * 0.57 * arrival.current.cloud;
    if (rocket.current) placeOrbitalRocket(rocket.current, camera, timeline.current.elapsed);
    skyUniforms.opacity.value = fade;
    skyUniforms.fieldMix.value = arrival.current.field;
    skyUniforms.travel.value = timeline.current.elapsed / SANTA_ROSA_ATMOSPHERIC_HANDOFF;
    // The disc covers the corners when its angular radius reaches the diagonal.
    const projection = camera.projectionMatrix.elements;
    const tangentSquared = camera.position.lengthSq() / (EARTH_RADIUS * EARTH_RADIUS) - 1;
    if (field.current) field.current.visible = tangentSquared * (1 / projection[0] ** 2 + 1 / projection[5] ** 2) > 0.99;
  });

  const segments = quality.mobile ? 80 : 112;
  return (
    <group ref={root} name="AlvoradaEarth">
      <mesh name="AlvoradaCanonicalSurface" onAfterRender={(_renderer, _scene, _camera, _geometry, material) => {
        const surface = decodedSurface.current;
        if (readiness.current.canonicalGlobeRendered || !readiness.current.criticalAssetsReady
          || gl.getContext().isContextLost() || gl.info.render.calls === 0
          || gl.domElement.width < 2 || gl.domElement.height < 2
          || !surface || material !== earthMaterial.current
          || earthMaterial.current.uniforms.dayMap.value !== surface) return;
        readiness.current.canonicalGlobeRendered = true;
        readiness.current.report({ kind: 'canonical-globe-presented', detail: {
          elapsed: timeline.current.elapsed, surface: textures.surface,
          decoder: surface.userData.alvoradaDecoder, width: (surface.image as { width: number }).width,
        } });
      }}>
        <sphereGeometry args={[EARTH_RADIUS, segments, Math.round(segments * 0.66)]} />
        <shaderMaterial ref={earthMaterial} fragmentShader={earthFragmentShader} vertexShader={earthVertexShader}
          uniforms={earthDefaults} transparent />
      </mesh>
      <mesh ref={cloudMesh} scale={1.003}>
        <sphereGeometry args={[EARTH_RADIUS, 80, 48]} />
        <shaderMaterial ref={cloudMaterial} fragmentShader={cloudFragmentShader} vertexShader={earthVertexShader}
          uniforms={cloudDefaults} transparent depthWrite={false} />
      </mesh>
      <group ref={rocket} name="AlvoradaFlyby" visible={false}>
        <OrbitalRocket />
      </group>
      <mesh ref={field} name="AlvoradaSky" frustumCulled={false} renderOrder={-200}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial ref={skyMaterial} fragmentShader={skyFragmentShader} vertexShader={skyVertexShader}
          uniforms={skyDefaults} toneMapped={false} depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
}
