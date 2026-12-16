import { PARK_TWILIGHT } from "../../data/commercialMapEnvironment";

// The measured stratification is fixed in park coordinates, including while
// the *light* is interpolating. Never pivot the field with a moving camera.
const bearing = (PARK_TWILIGHT.dusk.azimuth * Math.PI) / 180;

export const sunsetAxis = `vec2(${Math.sin(bearing).toFixed(9)}, ${(-Math.cos(bearing)).toFixed(9)})`;
const sourceY = Math.sqrt(0.25 + (PARK_TWILIGHT.dusk.elevation + 2) / 20) - 0.5;

/** Shared by the distant ridges, water and sky. All radiances are scene-linear. */
export const duskHorizon = /* glsl */ `
  const vec2 sunsetAxis = ${sunsetAxis};
  vec3 duskHaze(vec3 ray) {
    float west = max(0.,dot(ray.xz,sunsetAxis));
    float ember = pow(west, 9.);
    float core = pow(west, 49.);
    return mix(vec3(.34,.254,.341),vec3(1.26,.092,.024),ember)
      + vec3(.28,.131,.004)*core;
  }
`;

export const duskProjection = /* glsl */ `
  uniform sampler2D duskField;
  uniform float duskDetail;
  // The optical patch is finite, 80° by 40°. Clamp rather than retile it.
  // Sample derivatives before discarding any azimuths. The atan branch cut
  // is on the far side, outside the support of the field.
  vec2 duskUV(vec3 d, float elevation) {
    vec2 radial = vec2(dot(d.xz,vec2(-sunsetAxis.y,sunsetAxis.x)),dot(d.xz,sunsetAxis));
    float angle = dot(radial,radial) > 1e-7 ? atan(radial.x,radial.y) : 0.;
    // More samples near the horizon. Invert h = -2 + 20 v (1+v).
    float v = sqrt(.25 + max(0.,elevation+2.)/20.) - .5;
    return vec2(.5 + degrees(angle)/80.,v);
  }
  float duskSupport(vec2 uv, float cloudShape) {
    float edge = min(uv.x,1.-uv.x);
    return smoothstep(0.,.202+cloudShape*.127,edge)*(1.-smoothstep(.938+cloudShape*.03,1.,uv.y));
  }
  float duskTransmission(float depth) { return exp(-4.4*depth); }
`;

// The analytic layers supply the whole hemisphere, including slow and failed
// loads. Noise lives on the unit sphere: no repeating panorama at ±180°.
export const duskSky = /* glsl */ `
  vec3 parkDusk(vec3 d) {
    float h = degrees(asin(clamp(d.y,-1.,1.)));
    float west = max(0.,dot(d.xz,sunsetAxis));
    float side = dot(d.xz,vec2(-sunsetAxis.y,sunsetAxis.x));
    float high = smoothstep(28.,72.,h);
    vec2 uv = duskUV(d,h);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    // One continuous turn. Correct the footprint across the atan cut before
    // adding turbulence. Rays close to the pole use a planar cap instead.
    float turn = (uv.x-.5)*(80./360.);
    vec2 p = vec2(turn+.5, d.y*.42+d.z*.027);
    vec2 px = dFdx(p), py = dFdy(p);
    px.x -= floor(px.x+.5);
    py.x -= floor(py.x+.5);
    float wind = texture2D(cloudNoise,d.xz*.014 + d.y*vec2(.013,.04)).r-.5;
    float cap = texture2D(cloudNoise,d.xz*.057 + wind*.008).r-.5;
    float body = textureGrad(cloudNoise,p+vec2(.01,.015)*wind,px,py).r-.5;
    vec2 shear = p*vec2(2.,4.6) + vec2(wind*.012,wind*.061+body*.013);
    float folds = textureGrad(cloudNoise,shear,px*vec2(2.,4.6),py*vec2(2.,4.6)).r-.5;
    float silk = textureGrad(cloudNoise,shear*vec2(3.,3.8)+folds*.006,
      px*vec2(6.,17.48),py*vec2(6.,17.48)).r-.5;
    // Borrow the fine, high cirrus field once around the globe. The angular
    // support in clockCloudProjection remains unchanged for dawn.
    vec2 streaks = vec2(turn+.5+side*.056, .16+d.y*1.52+wind*.073);
    float cirrus = opticalDepth(streaks)*cloudFieldWeight;
    float cloudShape = wind*.63+body*.31+folds*.16+silk*.09;
    float fleck = mix(cloudShape*.64 + cirrus*.41,cap*.19+wind*.3,high);
    float distant = 1.-smoothstep(.13,.965,west);
    float height = h + side*1.85 + cloudShape*(5.+distant*10.);
    vec3 violet = mix(vec3(.196,.219,.347),vec3(.465,.18,.221),pow(west,2.5));
    vec3 air = mix(violet,vec3(.108,.133,.237),high);
    air *= 1.+fleck*.86;
    // Break up distant banks into patches. The opening, the illuminated
    // underside and the lowest cloud do not share an azimuth or a width.
    float mass = mix(1.,smoothstep(-.3,.25,cloudShape+.18*side),distant);
    float bank = smoothstep(10.6,14.7,height)*(1.-smoothstep(18.8,29.3,height))*mass;
    float gap = height + (folds-.35*cirrus)*1.65;
    float windowLight = smoothstep(5.5,9.2,gap)*(1.-smoothstep(10.65,14.55,gap));
    // The left street view looks through a taller patch of red. The shelf
    // dips to the right where the pale streaks break into the darker bank.
    float flank = 1.-smoothstep(-.38,-.06,side);
    float direct = smoothstep(.48,.925,west);
    float ledge = h + 1.2*cloudShape+folds*.92+silk*.53 - 2.74*flank*direct;
    float low = smoothstep(2.5,4.3,ledge)*(1.-smoothstep(5.35,8.95,h));
    float warmth = 1.-smoothstep(17.8,23.,height);
    vec3 coral = mix(vec3(1.27,.087,.089),vec3(1.48,.098,.024),warmth);
    coral += vec3(.064,.04,.059)*(1.-smoothstep(13.9,16.5,height));
    vec3 shell = mix(vec3(.379,.201,.297),coral,pow(west,2.45));
    air = mix(air,shell*(1.+fleck),bank);
    float lightGap = 1.-smoothstep(-.14,.23,side+cloudShape*.16+folds*.18);
    vec3 ivory = mix(vec3(1.58,.525,.35),vec3(1.96,1.39,.91),lightGap);
    ivory *= mix(vec3(1.),vec3(1.27,.82,.72),smoothstep(10.8,13.25,gap));
    vec3 opening = mix(vec3(.281,.276,.36),ivory,pow(west,4.6));
    air = mix(air,opening*(1.+fleck),windowLight*(1.-distant*.48));
    vec3 shelf = mix(vec3(.28,.209,.301),vec3(.754,.187,.164),west);
    shelf += vec3(.23,.11,.08)*(silk+folds*.46)*direct;
    air = mix(air,shelf*(1.+fleck),low*(.3+.7*mass));
    air += vec3(.31,.144,.11)*cirrus*(1.-high);
    vec3 haze = duskHaze(d);
    // Anchor the narrow slit to the light even before the field is ready.
    float core = exp(-149.*side*side);
    vec3 bottom = mix(vec3(1.19,.097,.013),vec3(1.16,.082,.006),flank);
    bottom += vec3(.162,.074,-.011)*core;
    bottom += vec3(.212,.069,.022)*(silk+.52*folds);
    air = mix(mix(haze,bottom,direct)*(1.+fleck),air,smoothstep(2.82,4.32,ledge));
    // Feather the finite observation into the analytic banks, with irregular
    // edges but zero weight exactly at the texture boundary.
    float support = duskSupport(uv,cloudShape);
    if (duskDetail > 0. && support > 0. && h > -.6) {
      vec3 field = textureGrad(duskField,uv,dx,dy).rgb;
      // R: differential optical depth. G: sqrt of incident lower-face light.
      // B: relative short-wave fill. Decode once, before the shared ACES pass.
      float trans = duskTransmission(field.r);
      vec3 veil = vec3(1.,1.5*trans,1.5*trans*2.7225*field.b*field.b);
      vec3 layer = veil*(5.*field.g*field.g);
      vec2 toSource = vec2(.5,${sourceY.toFixed(6)})-uv;
      float upstream = textureGrad(duskField,uv+toSource*.015,dx,dy).r;
      float rim = max(0.,field.r-upstream)*(1.-trans);
      layer += vec3(.31,.139,.048)*rim*west;
      air = mix(air,layer,duskDetail*support);
    }
    air = mix(haze,air,smoothstep(-.4,1.4,h));
    return mix(authoredGroundFar*.38,air,smoothstep(-6.8,-.45,h));
  }
`;
