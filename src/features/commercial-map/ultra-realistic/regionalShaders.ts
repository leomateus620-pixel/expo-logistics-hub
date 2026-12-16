import { duskHorizon } from "../components/canvas/duskSky";

// A single depth buffer. Keep the exact perspective mapping throughout the
// interactive park. Redistribute only the unused tail, in front of the sky.
const vertex = /* glsl */`
uniform float tail;
varying vec3 at;
varying vec3 facing;
void projectRegion(vec3 metres) {
  at = (modelMatrix * vec4(metres, 1.)).xyz;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(metres, 1.);
  if (clip.w > tail) {
    float room = 1.0 + projectionMatrix[2][2] - projectionMatrix[3][2] / tail;
    float fraction = clamp(log(clip.w / tail) / log(18000. / tail), 0., 1.);
    clip.z = clip.w * (1.0 - mix(room, 0.0000006, fraction));
  }
  gl_Position = clip;
}
`;

// These uniforms reference the live park sky. The same cloud samples shade the
// ground, crowns and roofs. No camera-relative panorama and no second clock.
export const cloudLight = /* glsl */`
uniform vec3 ultraSun;
uniform float ultraNight;
uniform float ultraRain;
uniform vec3 ultraTwilight;
uniform sampler2D ultraClouds;
uniform float ultraCloudStrength;
uniform vec3 ultraColor;
uniform float ultraEnergy;
float cloudLight(vec3 p) {
  if (ultraCloudStrength < .01) return 1.;
  float coverageScale = ultraCloudStrength > .1 ? .00000271 : .0000072;
  vec2 q = (p.xz * (1./.15) + ultraSun.xz * ((1700.-p.y/.15) / sqrt(ultraSun.y*ultraSun.y+.0225))) * coverageScale;
  float a = texture2D(ultraClouds,q).r;
  float b = texture2D(ultraClouds,q * 3.7 + .24).r;
  return 1. - smoothstep(.54,.77,a*.69+b*.31) * (1.-ultraNight) * ultraCloudStrength;
}
float joinDistance(vec2 p,vec2 halfSize) {
  vec2 d = abs(p)-halfSize;
  return max(max(d.x,d.y),min((p.y-.58*p.x-57.4)/1.156,(p.y-1.22*p.x-88.9)/1.577));
}
vec3 joinColor(vec3 landSample,vec3 p) {
  vec3 fill = vec3(.54,.57,.59)*(1.-.34*ultraTwilight.x);
  vec3 direct = max(0.,ultraSun.y)*.72*ultraColor*cloudLight(p)*ultraEnergy;
  float body = texture2D(ultraClouds,p.xz*.0054).r;
  return landSample * (.86+.23*body) * (1.-ultraRain*.1)
    * mix(fill+direct,vec3(.043,.061,.099),ultraNight);
}
`;

const fragment = /* glsl */`
${cloudLight}
uniform vec3 ultraHorizon;
uniform vec3 ultraClockHorizon;
uniform vec3 ultraNightHorizon;
${duskHorizon}
vec3 clockHaze(vec3 ray) {
  vec3 morning = mix(ultraHorizon, ultraClockHorizon, ultraTwilight.x);
  return mix(morning,duskHaze(ray),ultraTwilight.x*ultraTwilight.y);
}
varying vec3 at;
varying vec3 facing;
vec3 atmosphere(vec3 base, float ambient, vec3 emission, float polish, vec3 n) {
  n = normalize(n);
  vec3 ray = at-cameraPosition;
  float rangeM = length(ray)/.15;
  ray = normalize(ray);
  float direct = max(0.,dot(n,ultraSun));
  float glow = pow(max(dot(ray,ultraSun),0.),6.);
  vec3 sky = clockHaze(ray);
  sky = mix(sky,vec3(.42,.49,.54),ultraRain*.88);
  sky = mix(sky,ultraNightHorizon,ultraNight);
  float reflectance = pow(max(0., dot(reflect(ray,n),ultraSun)),24.);
  float sunlight = cloudLight(at) * ultraEnergy;
  vec3 diffuse = mix(vec3(.36,.40,.44),vec3(.54,.57,.59),n.y*.5+.5);
  diffuse *= 1. - .34 * ultraTwilight.x;
  vec3 incident = (direct*.72+polish*reflectance)*ultraColor*sunlight;
  vec3 radiance = base*ambient*mix(diffuse+incident,vec3(.043,.061,.099),ultraNight)
                + emission * ultraNight;
  float haze = max(0.,rangeM-320.)*(.000031+.000047*ultraTwilight.x+.000095*ultraRain);
  #ifdef RIVER_OPTICS
    // Optical contrast of the narrow crop only, like a polarising filter.
    // Keep rain, night, terrain occlusion and the distant guard band.
    if (optics.z>0.) haze *= mix(.157,.68,ultraRain);
  #endif
  vec3 scatter = sky + ultraColor*glow*(.09+.3*ultraTwilight.x)*(1.-ultraNight)
    *(1.-ultraTwilight.x*ultraTwilight.y);
  // The last 2 km are a guard band outside the contracted disk.
  float guard = smoothstep(70000.,72000.,length(at.xz)/.15);
  return mix(radiance,scatter,1.-(1.-guard)*exp(-haze*vec3(.86,1.,1.18)));
}
`;

const output = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const groundVertex = /* glsl */`
${vertex}
uniform vec4 chart;
uniform vec4 parent;
uniform vec4 block;
varying vec2 atlasUv;
varying vec2 parentUv;
varying vec2 local;
varying float edge;
void main(){
  vec2 metres = block.xy + position.xz;
  local = uv;
  atlasUv = (metres / chart.w * .5 + .5) * chart.z + chart.xy;
  parentUv = (metres / parent.w * .5 + .5) * parent.z + parent.xy;
  edge = max(abs(metres.x),abs(metres.y))/chart.w;
  facing = normal;
  projectRegion(position);
}
`;

export const groundFragment = /* glsl */`
#define RIVER_OPTICS
uniform vec4 optics;
uniform vec2 opticalSize;
uniform vec4 block;
uniform vec4 northBend;
uniform vec4 westBend;
uniform float precise;
${fragment}
uniform sampler2D relief;
uniform sampler2D land;
uniform sampler2D detail;
uniform float detailWeight;
uniform vec2 collar;
varying vec2 atlasUv;
varying vec2 parentUv;
varying vec2 local;
varying float edge;
// An independent coverage channel in the unused corner of the land atlas.
// Sample in world coordinates, never on a camera-facing quad or above hills.
float uruguay() {
  vec2 q = (at.zx/.15 - vec2(-65536.,22528.)) / vec2(131072.,28672.);
  if (any(lessThan(q,vec2(.012))) || any(greaterThan(q,vec2(.988)))) return 0.;
  vec2 uv = q*vec2(.75,.25) + vec2(.25,.75);
  // Retain the narrow branches when viewed almost edge-on.
  float coverage = textureLod(land,uv,.45).r;
  return smoothstep(.018,.83,coverage);
}
// The optional pages include a distance field over the actual street
// network. Decode it before mipmapping washes out kerbs or narrows the road.
// Base paint still supplies older districts, dirt, pavers and unmarked lanes.
vec3 streetFinish(vec3 tint, float encoded, vec2 metres, float footprint) {
  float code = encoded*255.-128.;
  float distanceM = abs(code)/15.-4.;
  float paved = step(0.,code);
  float focus = 1.-smoothstep(1.84,4.86,footprint);
  float pen = max(.024,footprint*.48);
  float pavedEdge = mix(.92,1.66,paved);
  float walk = smoothstep(-pavedEdge-pen,-pavedEdge+pen,distanceM);
  float track = smoothstep(-pen,pen,distanceM);
  float lip = 1.-smoothstep(.114-pen,.114+pen,abs(distanceM+.14));
  float gutter = 1.-smoothstep(.18-pen,.18+pen,abs(distanceM-.248));
  // The two masks address world-space aggregate and broad wear only. No
  // striping or inference of a surveyed parcel from the aerial image.
  float wear = texture2D(ultraClouds,metres*.00216).r-.5;
  float grit = texture2D(ultraClouds,metres*.01634).r-.5;
  float patina = 1.+.32*wear+.22*grit;
  float value = dot(tint,vec3(.25,.62,.13));
  vec3 aggregate = clamp(tint,vec3(.019),vec3(.163));
  vec3 asphalt = mix(aggregate,vec3(.067,.071,.075),.52);
  vec3 road = mix(tint*vec3(1.08,.97,.89),asphalt,paved);
  vec3 margin = mix(vec3(.274,.188,.123),vec3(.309,.3,.274),paved);
  margin = mix(margin,tint,.3);
  margin *= .83+.21*smoothstep(.03,.35,value);
  vec3 color = mix(margin,road,track);
  color = mix(color,vec3(.476,.45,.405),lip*paved*.92);
  color *= 1.-(.27+.28*ultraRain)*gutter*paved;
  vec3 substrate = tint*mix(1.,patina,.63*focus);
  return mix(substrate,color*patina,walk*focus);
}
float obstruction() {
  vec2 q = at.xz / (.15 * 4608.) + .5;
  float edgeFade = 1.-smoothstep(.46,.5,max(abs(q.x-.5),abs(q.y-.5)));
  if (edgeFade<.001 || ultraCloudStrength<.01) return 1.;
  // The first tap must touch the footprint. On the old fixed stride it
  // started 2.3 m away and left a lit strip beneath narrow sheds.
  float reach = 1./max(.28,length(ultraSun.xz));
  vec2 side = vec2(-ultraSun.z,ultraSun.x)*reach;
  float blocked = 0.;
  float d = .26;
  for (int i=0; i<9; i++) {
    float t = d*reach;
    vec2 uv = q+t*ultraSun.xz/4608.;
    float k = float(i);
    float m = textureLod(relief,uv,0.).r * 127.5;
    float penumbra = 1.04+k*.097;
    float facing = smoothstep(-.78,penumbra,m-t*ultraSun.y-.46);
    if (i>1 && facing>.01 && ultraCloudStrength>.1) {
      vec2 r = side*(.71+k*.116)/4608.;
      vec2 arc = vec2(textureLod(relief,uv+r,0.).r,textureLod(relief,uv-r,0.).r);
      vec2 v = smoothstep(vec2(-.76),vec2(penumbra),arc*127.5-t*ultraSun.y-.52);
      facing = facing*.42+(v.x+v.y)*.29;
    }
    blocked = max(blocked,facing);
    d += 1.37 + k*.93;
  }
  return 1.-blocked*edgeFade*.49*(1.-ultraRain*.61)*(1.-ultraNight*.74);
}
void main() {
  if (precise>.5 && block.w>=0.) {
    vec2 p=at.xz/.15;
    if (all(greaterThanEqual(p,northBend.xy)) && all(lessThanEqual(p,northBend.zw))) discard;
    if (all(greaterThanEqual(p,westBend.xy)) && all(lessThanEqual(p,westBend.zw))) discard;
  }
  bool beyondAvenue = at.z > max(.58*at.x+57.4,1.22*at.x+88.9);
  if ((!beyondAvenue && all(lessThan(abs(at.xz),collar))) || length(at.xz)>10800.) discard;
  vec2 inset = min(local,1.-local);
  float amount = detailWeight*smoothstep(0.,.016,min(inset.x,inset.y));
  vec3 color = texture2D(land,atlasUv).rgb;
  color = mix(color,texture2D(land,parentUv).rgb,smoothstep(.92,1.,edge));
  bool lens = optics.z>0.;
  float coverage = uruguay();
  float shallows = 0.;
  if (lens) {
    vec2 p = at.xz/.15;
    vec2 localM = vec2(dot(p,vec2(-optics.y,optics.x)),dot(p,optics.xy)-optics.w);
    vec2 v = localM/opticalSize+vec2(.5,0.);
    vec2 margin = min(v,1.-v);
    float sector = smoothstep(.004,.028,min(margin.x,margin.y));
    v.x = (v.x+optics.z-1.)*.5;
    vec4 shore = textureLod(detail,v,0.);
    color = mix(textureLod(land,atlasUv,0.).rgb,shore.rgb,sector);
    coverage = mix(coverage,1.-smoothstep(.74,.985,shore.a),sector);
    shallows = clamp((shore.a-.125)*1.65,0.,1.)*sector;
  } else if (detailWeight>0.) {
    vec2 uv = local*.96875+.015625;
    vec3 photo = texture2D(detail,uv).rgb;
    vec2 metres = at.xz/.15;
    float footprint = max(length(dFdx(metres)),length(dFdy(metres)));
    float street = textureLod(detail,uv,0.).a;
    color = mix(color,streetFinish(photo,street,metres,footprint),amount);
  }
  float water = smoothstep(-.033,.04,color.b-color.r) * (1.-smoothstep(.09,.15,color.g));
  float wet = water*.18+ultraRain*.1;
  color *= 1.-wet;
  vec3 viewColor = atmosphere(color,obstruction(),vec3(0.),wet,facing);
  float channel = coverage;
  if (channel>.001) {
    vec3 ray = normalize(at-cameraPosition);
    float grazing = pow(1.-abs(ray.y),5.);
    float glint = pow(max(0.,dot(reflect(ray,vec3(0.,1.,0.)),ultraSun)),48.);
    vec3 reflection = clockHaze(ray);
    reflection = mix(reflection,vec3(.37,.46,.53),ultraRain);
    vec3 river = mix(vec3(.022,.14,.18),reflection*vec3(.55,.83,.95),.37+.38*grazing);
    river += ultraColor * (.3*glint*cloudLight(at));
    river = mix(river,ultraNightHorizon*1.38,ultraNight);
    float visibility = (1.-smoothstep(70000.,72000.,length(at.xz)/.15))*(1.-.68*ultraRain);
    if (lens) {
      // At this range individual ripples are subpixel. Reflect the bright
      // open sky in mid-channel and reduce it near the mapped, wooded shore.
      // The fourth channel stores actual bank distance inside the water.
      vec2 q = vec2(dot(at.xz,optics.xy),dot(at.xz,vec2(-optics.y,optics.x)))/.15;
      q.x += (textureLod(ultraClouds,q*.000063,1.2).r-.5)*85.;
      float drift = textureLod(ultraClouds,q*vec2(.00045,.000071),1.5).r;
      float breeze = textureLod(ultraClouds,q*vec2(.00075,.000125),1.).r;
      float wind = clamp(.28*(drift-.5)+.19*(breeze-.5),-.125,.115);
      float fresnel = (.36+wind)*(1.-shallows*.82);
      vec3 body = mix(vec3(.010,.103,.134),color*vec3(.6,1.25,1.7),.24);
      body = mix(body,vec3(.026,.092,.082),shallows*.8);
      body = mix(body,ultraNightHorizon,ultraNight);
      river = mix(body,river,fresnel);
    }
    viewColor = mix(viewColor,river,channel*visibility*.87);
  }
  float border = joinDistance(at.xz,collar);
  if (border < 1.65) {
    vec3 matched = joinColor(texture2D(land,atlasUv).rgb,at);
    viewColor = mix(matched,viewColor,smoothstep(0.,1.65,border));
  }
  gl_FragColor = vec4(viewColor,1.);
${output}`;

export const districtVertex = /* glsl */`
${vertex}
attribute vec4 face;
attribute vec2 span;
attribute vec4 tint;
varying vec4 facade;
varying vec4 paint;
varying vec2 frontage;
void main() {
  facing = vec3(0.,1.,0.);
  facade = face;
  frontage = span;
  paint = tint;
  projectRegion(position);
}
`;

export const buildingVertex = /* glsl */`
${vertex}
attribute vec4 place;
attribute vec4 form;
attribute vec4 tint;
attribute float skirt;
varying vec4 facade;
varying vec4 paint;
varying vec2 frontage;
void main() {
  float angle = place.w;
  mat2 rotate = mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  vec2 plan = position.xz * form.xy;
  bool roof = normal.y > .05;
  float y = position.y > 1.5 ? form.z : (position.y < .5 ? -skirt-.32 : form.z-form.w);
  vec3 n = normal;
  if (roof) {
    plan += sign(position.xz)*min(.28,form.y*.05);
    y += position.y > 1.5 ? .03 : .0;
    n.z *= 2.*form.w/form.y;
  }
  facing = n;
  facing.xz = rotate * n.xz;
  vec2 p = rotate * plan + place.xz;
  float width = abs(n.x)>.8 ? form.y : form.x;
  float u = abs(n.x)>.8 ? plan.y : plan.x;
  facade = vec4(roof ? plan.x : u + .5*width,y,roof ? 1. : 0.,form.z-form.w);
  frontage = vec2(width,roof ? plan.y : n.z);
  paint = tint;
  projectRegion(vec3(p.x,place.y+y,p.y));
}
`;

export const buildingFragment = /* glsl */`
${fragment}
varying vec4 facade;
varying vec4 paint;
varying vec2 frontage;

float band(float coordinate, float radius, float pixel) {
  return 1.-smoothstep(radius-pixel,radius+pixel,abs(coordinate));
}
float panel(vec2 p, vec2 halfSize, vec2 pixel) {
  vec2 v = 1.-smoothstep(halfSize-pixel,halfSize+pixel,abs(p));
  return v.x*v.y;
}
void main() {
  #ifdef CLOSE_DISTRICT
    // A subpixel triangle can collapse to a line at grazing angles.
    // A single undefined normal poisons the HDR bloom mip chain.
    vec3 area = cross(dFdx(at),dFdy(at));
    vec3 normalAt = dot(area,area)>1e-20 ? normalize(area) : vec3(0.,1.,0.);
  #else
    vec3 normalAt = normalize(facing);
  #endif
  float family = floor(paint.w/64.);
  float seed = mod(paint.w,64.)/64.;
  float option = fract(seed*19.75+.3125);
  float distant = length(at-cameraPosition)/.15;
  float detail = 1.-smoothstep(195.,810.,distant);
  float envelope = 1.-smoothstep(890.,2800.,distant);
  vec3 roof = pow(paint.rgb,vec3(2.2));
  vec2 pixel = clamp(fwidth(facade.xy)*.56,vec2(.006),vec2(1.5));
  float up = max(facade.y,0.);
  float floorCount = max(1.,floor(facade.w/3.05+.43));
  float storey = floorCount>1. ? facade.w/floorCount : clamp(facade.w,2.66,3.46);
  float index = floor(up/storey);
  float y = up-index*storey;
  bool hall = family==2.;
  bool tall = family==3.;
  vec3 color = roof;
  vec3 emission = vec3(0.);
  float gloss = mix(.016,.19*paint.g*paint.g,step(.5,facade.z))+ultraRain*.18;
  float shade = 1.;
  if (facade.z<.5) {
    // Local whitewash, cement, brick and painted render. Broken white has
    // headroom for afternoon light. Facades inherit their geographic seed.
    float finish = fract(seed*7.531);
    vec3 wall = mix(vec3(.31,.296,.264),vec3(.63,.594,.54),finish);
    if (option<.15) wall = wall.bgr*vec3(.78,.93,1.02);
    else if (option<.31) wall *= vec3(1.09,.864,.693);
    else if (option>.91) wall *= vec3(.724,.875,.79);
    if (hall || tall) wall = mix(wall,vec3(.52,.55,.55),.53);
    vec3 trim = mix(vec3(.052,.066,.064),vec3(.391,.402,.37),step(.65,option));
    float width = max(.03,frontage.x);
    float count = max(1.,floor(width/(hall ? 6.2 : mix(2.67,4.37,seed))+.4));
    float bay = width/count;
    float slot = min(count-1.,floor(max(0.,facade.x)/bay));
    float choice = fract(dot(vec2(slot,index),vec2(.618033,.754877))+seed*17.15);
    float x = facade.x-(slot+.5)*bay;
    float edge = min(facade.x,width-facade.x);
    float toward = smoothstep(.23,.89,frontage.y);
    float store = float(index<.5 && toward>.62 && (hall || tall || seed>.55));
    float door = store*float(abs(slot-floor(count*option))<.1);
    float gate = door*float(hall || bay>2.94);
    float shutter = fract(seed*8.253);
    bool banded = hall || tall && shutter>.72;
    float breadth = mix(.51,.76,choice);
    float paneW = min(bay*.373,mix(breadth,1.03,seed));
    float paneH = min(storey*.247,.69+.203*option);
    float centerY = storey*.557;
    if (banded) {
      paneW = bay*.446;
      paneH = hall ? .46 : .93;
      centerY = hall ? min(facade.w*.75,2.48) : storey*.5;
    }
    paneW = mix(paneW,min(bay*.43,gate>.5?2.1:.66),door);
    paneH = mix(paneH,min(.461*storey,hall?1.81:1.18),door);
    centerY = mix(centerY,paneH+.06,door);

    // Orient openings toward the public street. Blank party walls and
    // service doors break the otherwise repeated pattern in rear yards.
    float room = float(width>1.76 && index<floorCount) * envelope;
    if (frontage.y<.15 && choice<.27+.37*step(frontage.y,-.54)) room *= .0;
    if (hall && (index<floorCount-1. && door<.1 || frontage.y<-.6)) room = 0.;
    vec2 p = vec2(x,y-centerY);
    vec2 size = vec2(paneW,paneH);
    float opening = panel(p,size,pixel)*room;
    float surround = max(0.,panel(p,size+.103,pixel)*room-opening);
    float lintel = band(y-centerY+paneH+.068,.06,pixel.y)*band(x,paneW+.168,pixel.x)*room;
    float reveal = panel(p+vec2(.051,.128),size*.938,pixel)*room;
    float mullion = max(band(x,.035,pixel.x),band(y-centerY-.113,.026,pixel.y));
    float thin = detail*(1.-smoothstep(.044,.26,max(pixel.x,pixel.y)));
    float curtain = step(.76,choice);
    vec3 ray = normalize(at-cameraPosition);
    vec3 reflected = reflect(ray,normalAt);
    float sky = smoothstep(-.12,.39,reflected.y);
    float fresnel = pow(1.-abs(dot(ray,normalAt)),4.);
    vec3 glass = mix(vec3(.038,.057,.06),vec3(.116,.159,.181),sky);
    glass = mix(glass,vec3(.34,.306,.24),curtain*.56);
    glass += .053*fresnel + .047*(choice-.5);
    glass = mix(glass,trim+.069,thin*mullion);
    if (gate>.5) {
      float rib = band(fract(up*6.3)-.5,.088,.057);
      glass = mix(vec3(.108,.118,.113),vec3(.235,.263,.25),option)*(1.-rib*.27*thin);
    }
    // Mortared plinth, beam under the slab, returns and facade protection.
    float plinth = 1.-smoothstep(.27,.36+pixel.y,up);
    float post = max(band(edge,.154,pixel.x),band(abs(x)-bay*.5,.088,pixel.x)*float(hall));
    float strip = band(y-.068,.103,pixel.y)*step(1.,index);
    if (tall) {
      strip = max(strip,band(y-.275,.223,pixel.y));
      post = max(post,band(x-.389*bay,.137,pixel.x)*step(.52,option));
      wall *= 1.-.17*band(y-.64,.49,pixel.y);
    }
    if (hall) {
      float joint = band(fract(facade.x*3.8)-.5,.07,.05);
      wall *= 1.-.23*joint*thin;
      wall = mix(wall,trim+.061,.58*(1.-smoothstep(1.3,1.61,up)));
    }
    wall = mix(wall,trim+.094,(post*.56+strip*.45)*envelope);
    wall *= 1.-.412*plinth;
    color = mix(wall,trim,clamp(surround+lintel*.74,0.,1.));
    color = mix(color,glass,opening);
    shade = mix(.41,1.,smoothstep(-.08,1.52,up));
    shade *= mix(.51,1.,smoothstep(-.05,.73,facade.w-up));
    shade *= 1.-.46*max(0.,opening-reveal)*detail;
    gloss += .14*opening;
    float lit = step(.734,choice);
    emission = vec3(.93,.56,.217)*(opening+.048*(1.-envelope))*lit*(1.-gate);
  } else if (facade.z<1.5) {
    float edge = abs(fract(facade.x*.85)-.5);
    float ridge = band(frontage.y,.173,pixel.x)*float(!tall);
    float ceramic = float(family<.5 && paint.r>paint.b*1.16);
    float ribPitch = mix(.332,.23,ceramic);
    float rib = sin(facade.x*6.283185/ribPitch);
    float course = smoothstep(.34,.498,abs(fract(frontage.y*3.02)-.5));
    float closeUp = detail*(1.-smoothstep(.043,.189,pixel.x));
    roof *= .966+.046*option-.093*band(edge,.034,.025)*detail;
    roof *= 1.+.086*ridge*envelope+(.119*rib-.17*course*ceramic)*closeUp;
    gloss *= .68+(.46+.17*rib*closeUp)*(1.-ceramic);
    color = roof;
  } else if (facade.z<4.5) {
    vec3 rim = mix(vec3(.104,.107,.104),vec3(.271,.313,.302),option);
    color = facade.z<2.5 ? roof : rim;
    shade = facade.z>3.5 ? .38 : .92;
  }
  gl_FragColor = vec4(atmosphere(color,shade,emission,gloss,normalAt),1.);
${output}`;

export const crownVertex = /* glsl */`
${vertex}
attribute vec4 place;
attribute vec4 form;
varying vec2 leafUv;
varying vec3 albedo;
varying vec3 uAxis;
varying float overhead;
void main() {
  float seed = place.w;
  float a = seed * 37.12;
  mat2 rotation = mat2(cos(a),sin(a),-sin(a),cos(a));
  vec3 p = position;
  float crownWidth = mix(.88,1.1,fract(seed*17.416));
  p.xz *= mix(vec2(1.),vec2(crownWidth,2.-crownWidth),smoothstep(.04,.5,p.y));
  p.xz += vec2(.144,-.096)*(fract(seed*5.117)-.5)*p.y;
  p.xz = rotation * (p.xz * form.y * vec2(1.26,1.17));
  p.y = (p.y*1.03-.04)*form.x;
  uAxis.xz = rotation * normal.xz;
  uAxis.y = 0.;
  overhead = step(2.5,normal.y);
  facing = cross(uAxis,vec3(0.,1.,0.));
  leafUv = (vec2(floor(fract(seed*7.3)*4.),normal.y)+uv*.984+.008)*.25;
  albedo = mix(vec3(.029,.069,.024),vec3(.123,.181,.059),fract(seed*13.43));
  projectRegion(place.xyz+p);
}
`;

export const crownFragment = /* glsl */`
#define RIVER_OPTICS
uniform vec4 optics;
${fragment}
uniform sampler2D crowns;
varying vec2 leafUv;
varying vec3 albedo;
varying vec3 uAxis;
varying float overhead;
void main() {
  vec4 leaf = texture2D(crowns,leafUv);
  if (leaf.a < .29) discard;
  vec2 slope = leaf.rg * 2. - 1.;
  vec3 up = vec3(0.,1.,0.);
  float lightY = sqrt(max(.05,1.-dot(slope,slope)));
  vec3 n = normalize(slope.x * uAxis + slope.y * mix(up,facing,overhead)
    + lightY * mix(gl_FrontFacing ? -facing : facing,up,overhead));
  vec3 eye = normalize(cameraPosition-at);
  // Trim only the fringe at grazing incidence. All sampling stays fixed
  // in world space, including while the real camera orbits.
  float faceOn = abs(dot(eye,mix(facing,up,overhead)));
  if (leaf.a < mix(.92,.29,smoothstep(.025,.37,faceOn))) discard;
  float sunward = max(0.,dot(-eye,ultraSun));
  float thin = (1.-smoothstep(.68,.98,leaf.a))*.36*sunward;
  vec3 pigment = albedo * (.32+leaf.b*leaf.b*1.34+thin);
  if (leaf.b<.31) pigment = vec3(.069,.047,.029);
  gl_FragColor=vec4(atmosphere(pigment,.97,vec3(0.),.012+ultraRain*.036,n),1.);
${output}`;
