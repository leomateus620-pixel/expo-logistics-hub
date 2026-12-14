import { Data3DTexture, LinearFilter, Mesh, RedFormat, RepeatWrapping, ShaderMaterial } from 'three';
import { pilotRandom } from '../utils/vegetationPilot';
import type { RegionalLight } from './regionalLight';

// Independent of the terrain. A small repeating noise volume is advected
// through the world-anchored weather field in world metres. There is no video,
// sky cylinder, extra clock, screen-space jitter or feedback buffer.
function noiseVolume() {
  const random = pilotRandom(28953);
  const bytes = new Uint8Array(64*64*64);
  for (let i=0;i<bytes.length;i++) bytes[i]=Math.floor(random()*256);
  const texture = new Data3DTexture(bytes,64,64,64);
  texture.name = 'Turbulência • céu';
  texture.format=RedFormat;
  texture.wrapS=texture.wrapT=texture.wrapR=RepeatWrapping;
  texture.minFilter=texture.magFilter=LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

const density = /* glsl */`
  uniform highp sampler3D turbulence;
  float form(vec3 p) {
    vec3 f = fract(p);
    vec3 u = floor(p)+f*f*(3.-2.*f);
    return textureLod(turbulence,(u+.5)/64.,0.).r;
  }
  float foundation(vec3 p) {
    float base = form(p*.00143);
    vec3 skew = vec3(p.x*.65-.76*p.z,p.y*1.13,p.z*.65+.76*p.x);
    float middle = form(skew*.0031);
    return base*.65 + middle*.35;
  }
  float column(vec3 p, float h) {
    vec3 distortion = vec3(.44,-.07,.26)*(form(p*.007)-.5);
    float a = foundation(p+distortion*114.);
    float b = form(p*.0058+distortion*.32);
    float c = textureLod(turbulence,p*(.0104/64.),0.).r;
    float top = smoothstep(.24,.94,h);
    float bottom = 1.-smoothstep(.015,.185,h);
    return .785*a+.163*b+.052*c-.194*top-.141*bottom;
  }
`;

// The sky, its clock and the morning/evening compositor are owned by the park.
// Share their live uniforms. The scene never gains another sky or render pass.
export function layeredSky(original: ShaderMaterial, light: RegionalLight) {
  const cloudStart = original.fragmentShader.indexOf('vec2 cloudUv = direction.xz');
  const end = original.fragmentShader.indexOf('vec3 lowerHorizon',cloudStart);
  if (cloudStart < 0 || end < cloudStart) return null;
  const volume = noiseVolume();
  const clouds = /* glsl */`
    // Ray/stratum intersection in the same metre frame as cloudLight.
    // A second layer is displaced by height, never oriented to the viewport.
    vec2 originM = cameraPosition.xz/.15;
    float altitudeM = cameraPosition.y/.15;
    vec2 ray = direction.xz / sqrt(altitude*altitude+.0225);
    vec2 cloudUv = (originM + ray * max(140.,1700.-altitudeM))*.0000072;
    vec2 solarDirection = normalize(vSunDirection.xz + vec2(.0001));
    float body = texture2D(cloudNoise, cloudUv).r;
    float fringe = texture2D(cloudNoise, cloudUv * 3.7 + .24).r;
    float wisps = texture2D(cloudNoise, cloudUv * 12.3).r;
    float cloudField = dot(vec3(.62,.26,.12),vec3(body,fringe,wisps));
    float sunward = texture2D(cloudNoise,cloudUv + solarDirection*.00076).r;
    float rim = clamp(.46 + 1.85*(body-sunward)+.21*fringe,0.,1.);
    float solarAlignment = pow(max(dot(direction,vSunDirection),0.),5.);
    float ceiling = smoothstep(.028,.33,altitude);
    float veil = cloudBand*smoothstep(.018,.14,altitude)
      * min(1.,authoredCloudOpacity*(1.5+sunriseProgress*1.35));
    float cloudDensity = smoothstep(.555,.735,cloudField)*veil;
    vec3 cloudColor = mix(authoredCloudShade*.69,authoredCloudCool*1.52,rim);
    // Integrate the cloud optical depth front-to-back. The samples have
    // real spatial separation rather than six repeated weather planes.
    if (ultraCloudStrength > .1 && altitude > .05 && nightBlend < .98 && twilight.x < .99) {
      float height = max(190.,1480.-altitudeM);
      float viewSlope = max(.05,altitude);
      // At grazing angles a fixed vertical increment jumps over hundreds
      // of metres. March in metres along the eye ray and band-limit the
      // unresolved wisps on the projected middle of the bank instead.
      // Isotropic angular footprint at the middle distance. Projecting
      // fine erosion onto the ground would turn it into parallel stripes
      // as the view grazes the bank.
      vec3 detailAt = 1.72 * normalize(direction + cameraPosition/(.15*7410.));
      float lowErosion = textureLod(turbulence,detailAt,0.).r;
      float midErosion = textureLod(turbulence,detailAt*2.129,0.).r;
      float highErosion = textureLod(turbulence,detailAt*5.46,0.).r;
      float mist = (lowErosion*.54+midErosion*.285+highErosion*.175)-.5;
      float separation = clamp(73.*altitude,17.5,54.);
      float depth = separation/viewSlope;
      float alpha=0.;
      vec3 radiance=vec3(0.);
      vec3 sun = normalize(vSunDirection);
      float align = max(dot(direction,sun),0.);
      float glow = .30+.25*solarAlignment+pow(align,32.)*.62;
      vec3 lightAir = composedSky;
      float stepY = separation*(.5+(highErosion-.5)*.82);
      for(int j=0;j<40;j++) {
        float h = stepY/690.;
        if(h>=1. || alpha>.994) break;
        vec3 p = vec3(originM.x,0.,originM.y)+direction*((height+stepY)/viewSlope);
        p.y = 1480.+stepY;
        vec2 sampleAt = p.xz*.00000271;
        float weather = textureLod(cloudNoise,sampleAt,0.).r*.71
          +textureLod(cloudNoise,sampleAt*3.7+.24,0.).r*.29;
        float field = mix(column(p,h),weather,.341)+.138*mist;
        float fill = smoothstep(.537,.672,field);
        if (fill>.0004) {
          float occult = mix(foundation(p+sun*185.),weather,.36);
          float tau = exp(-3.51*smoothstep(.415,.707,occult)*(1.-.63*h));
          float q = exp(-depth*.0134*fill);
          vec3 indirect = mix(vec3(.145,.172,.23),vec3(.716,.773,.84),h);
          vec3 lit = vec3(1.521,1.454,1.291)*tau*(1.+glow+.72*mist);
          vec3 ambient = indirect*(.74+.24*h);
          float contribution = (1.-alpha)*(1.-q);
          radiance += contribution*(ambient+lit);
          alpha += contribution;
        }
        stepY+=separation;
      }
      cloudColor = radiance/max(.0001,alpha)+.067*mist;
      composedSky *= mix(vec3(1.),vec3(.637,.779,1.035),ceiling*sunriseProgress);
      vec2 highUv = (originM+direction.xz*max(410.,5240.-altitudeM)/sqrt(altitude*altitude+.096))*.0000012;
      float high = texture2D(cloudNoise,highUv).r*.68
        + .32*texture2D(cloudNoise,highUv*vec2(3.45,11.7)).r;
      composedSky = mix(composedSky,authoredCloudCool,smoothstep(.55,.82,high)*.17*ceiling);
      cloudColor = mix(lightAir,cloudColor,.17+.83*smoothstep(.053,.291,altitude));
      cloudDensity = alpha * veil * smoothstep(.05,.115,altitude);
    }
    cloudColor = mix(cloudColor,authoredCloudWarm,(1.-sunriseProgress)*solarAlignment*.72);
    composedSky = mix(composedSky,cloudColor,cloudDensity);
  `;
  const material = new ShaderMaterial({
    name: 'SantaRosaSky', side: original.side, depthWrite: original.depthWrite, depthTest: original.depthTest,
    toneMapped: original.toneMapped, transparent: original.transparent, defines: { ...original.defines },
    uniforms: { ...original.uniforms, turbulence:{value:volume}, ultraCloudStrength: light.uniforms.ultraCloudStrength },
    vertexShader: original.vertexShader,
    fragmentShader: 'uniform float ultraCloudStrength;\n'
      + density + original.fragmentShader.slice(0,cloudStart) + clouds + original.fragmentShader.slice(end),
  });
  material.addEventListener('dispose',()=>volume.dispose());
  return material;
}

export function skyFinish(node: Mesh, light: RegionalLight) {
  return node.material instanceof ShaderMaterial && node.name === 'CommercialMapPhysicalSunriseSky'
    ? layeredSky(node.material,light) : null;
}
