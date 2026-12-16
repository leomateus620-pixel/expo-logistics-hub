import {
  Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix3, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2, Vector3, Vector4,
  type BufferGeometry, Material, type Scene,
} from 'three';
import { pavilionColorScale, PAVILION_SURFACE_TILE_SIZE } from '../components/canvas/pavilions/PavilionArchitectureMaterials';
import { PARK_SURFACE_PROGRAM_CACHE_KEY } from '../components/canvas/parkSurfaceMaterial';
import { duskRoof } from "../components/canvas/duskRoof";
import { paintAtGrade } from './avenue';
import { closeMouth } from './junction';
import { joinStreets, seatCurb } from './approaches';
import { PARK_ACCESS_SPATIAL_PLAN } from '../data/parkAccessSpatialPlan';
import { COMMERCIAL_MAP_SPATIAL_BOUNDS } from '../data/commercialMapSpatialBounds';
import { createInternalFoliageMaterial, createInternalLeafLobe } from '../utils/internalTreeVisuals';
import { sunVisibility, sunLighting, type LocalSun } from './nearShadow';
import { accessTree, gardenLeaf, plantedBed, timber } from './garden';
import { entranceHedge } from './administration';
import { groundContact } from './groundContact';
import { skyFinish } from './sky';
import { estimateBytes } from './textures';
import { cloudLight } from './regionalShaders';
import type { RegionalLight } from './regionalLight';
import { woodlandMask, woodlandBounds } from './woodland';
import type { ParkView } from './runtime';
import type { Surfaces } from './textures';

const white = new Color();
const identity = new Matrix3();
const { coreBounds, nearContextBounds } = COMMERCIAL_MAP_SPATIAL_BOUNDS;
const curb = PARK_ACCESS_SPATIAL_PLAN.benvenutoPavilionEdge.parkingCurb;
export const apronEnd = curb[curb.length - 1];
const avenue = PARK_ACCESS_SPATIAL_PLAN.roadSurfaces.find(road => road.id === 'benvenuto-four-lane-axis')!;
const gate = avenue.centerline[avenue.centerline.length - 1];

// Square sample extent (m), mean linear reflectance and detail amplitude.
// Normalize the photos against the park's own measured palette, keeping the
// local distinction between light siding, red masonry and warm ceramics.
const samples = [
  [2, .0123, .0093, .0083, .56], [1.8, .218, .18, .135, .63],
  [2.51, .158, .119, .045, .66], [1, .127, .104, .061, .61],
  [2, .441, .402, .343, .75], [2.5, .313, .085, .023, .57],
  [2, .153, .185, .184, .49], [1.4, .281, .138, .083, .36],
] as const;
const surfaces: Record<string, number> = {
  'park-street:asphalt': 15, 'park-street:intersections': 15, 'park-street:gutters': 15,
  'park-access-gravel': 17, 'park-access-cobblestone': 16, 'park-access-landscape': 2,
  'administrative-center-entrance:roof': 6, 'administrative-center-entrance:structure': 10,
  'administrative-center-photo-tree:wood': 3,
  'administrative-center-entrance:glass': 9, 'administrative-center-entrance:platform': 16,
  'park-access-whiteMarkings': 11, 'park-access-yellowMarkings': 11,
  'postes-infraestrutura-eletrica': 4, 'cruzetas-infraestrutura-eletrica': 10,
  'park-highway:asphalt': 0, 'park-highway:shoulder': 17,
  'park-access-asphalt': 0, 'park-access-sidewalks': 1, 'park-access-curbs': 4,
  'park-street:pedestrian': 1, 'park-street:curbs': 4,
  'pavilion-finish:threshold': 1, 'pavilion-finish:handrail': 10,
  'pavilion-finish:wall': 13, 'pavilion-finish:dark': 12, 'pavilion-finish:metal': 10,
  'pavilion-finish:trim': 14, 'pavilion-finish:brick': 7,
  'pavilion-finish:roof': 6, 'pavilion-finish:cladding': 6, 'pavilion-finish:platform': 1,
  'pavilion-finish:glass': 9, 'B12:glass': 9, 'park-access-architecture-glass': 9,
  'park-access-architecture-opaque': 4, 'park-access-architecture-metal': 10,
  'restaurant-frontage:concrete-slab': 1, 'restaurant-frontage:entrance-path': 1,
  'restaurant-frontage:arvoredo-logs': 3, 'restaurant-frontage:arvoredo-bench-wood': 3,
  'restaurant-frontage:palm-stems': 3, 'restaurant-frontage:portal-backing': 3,
  'restaurant-frontage:tree-pit-curbs': 4, 'restaurant-frontage:lamp-mounts': 10,
  'restaurant-frontage:lawn': 2, 'administrative-center-graded-lawn': 2,
  'rear-parking-grass': 2, 'rear-parking-grass-feather': 2, 'degraus-concreto-arena': 1,
  'amusement-ground': 2,
  'c1-wall': 4, 'c1-roof': 6, 'c1-glass': 9, 'c1-platform': 1,
  'etnias-adjacent-walls': 4, 'etnias-adjacent-roofs': 6, 'etnias-rbs-facade-glass': 9,
  'etnias-adjacent-drive': 0, 'etnias-adjacent-walks': 1,
  'brigada-military-wing:wall': 4, 'brigada-military-wing:roof': 6, 'brigada-military-wing:glass': 9,
  'visitor-grille-concrete': 1, 'visitor-grille-steel': 10, 'pavilion-four-soy-kitchen-painted-brick': 7,
  'B12:wall': 4, 'B12:concrete': 1, 'B12:roof': 5, 'B12:sideWall': 7,
  'commercial-map-ground-plane': 2, 'solos-transicoes-acessos': 2, 'caminho-do-bosque': 8,
};
const byMaterial: Record<string, number> = {
  'landmark-wall': 4, 'landmark-platform': 1, 'landmark-glass': 9, 'administration-plinth': 4,
  'district-flatRoof': 6, 'district-detail': 14, 'district-trunk': 3, 'district-glass': 9, 'district-hipRoof': 5, 'district-gableRoof': 5, 'district-masonry': 4,
  'pilot-bark': 3, 'ParkInteriorGround:quadras-ab': 2, 'ExteriorGround:yards': 2,
};

const vertex = /* glsl */`
  #include <project_vertex>
  vec4 localFinish = vec4(transformed,1.);
  finishLintel = 12.;
  vec3 extent = vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
  #ifdef USE_INSTANCING
    localFinish = instanceMatrix * localFinish;
    extent *= vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  #endif
  finishPosition = (modelMatrix * localFinish).xyz;
  // Distances to box reveals interpolate across each flat face. Curved and
  // triangulated profiles use only the world-space material.
  vec2 panel = abs(normal.x) > .5 ? extent.zy : extent.xy;
  finishEdges = vec4(uv*panel,(1.-uv)*panel);
  // Cylinders carry azimuth and height. Use an integer lap around the
  // circumference so the bark joins even on an inclined fork.
  if (barkScale>0. && abs(normal.y)<.8) {
    float laps = max(1.,floor(barkScale*(extent.x+extent.z)*.5+.5));
    finishEdges = vec4(uv.x*laps,uv.y*extent.y/.15,-1.,-1.);
  }
  finishLintel = (.5-position.y)*extent.y;
`;
const declarations = /* glsl */`
${cloudLight}
${duskRoof}
${sunVisibility}
uniform sampler2D finishColor;
uniform sampler2D finishPbr;
uniform vec4 finishTile;
uniform vec3 finishMean;
uniform float finishType;
uniform vec4 lipX;
uniform vec4 lipZ;
uniform float boxFinish;
uniform sampler2D foundation;
uniform float groveVisible;
`;
const sample = /* glsl */`
  {
  vec3 atM = finishPosition / .15;
  vec3 worldN = normalize(normal * mat3(viewMatrix));
  vec3 geometric = normalize(cross(dFdx(finishPosition),dFdy(finishPosition)));
  vec3 axis = abs(geometric);
  bool topFace = axis.y > max(axis.x,axis.z);
  vec2 metres = topFace ? atM.xz : (axis.x > axis.z ? atM.zy : atM.xy);
  vec3 along = vec3(1.,0.,0.);
  if (topFace && (finishType==5. || finishType==6.) && length(axis.xz)>.015) {
    along = normalize(vec3(geometric.z,0.,-geometric.x));
    vec3 down = normalize(cross(geometric,along));
    metres = vec2(dot(atM,along),dot(atM,down));
  }
  bool stem = finishType==3. && finishEdges.z<-.5;
  if (stem) metres = finishEdges.xy;
  vec2 coord = metres / finishTile.z;
  vec2 tileScale = vec2(496./2048.,496./1024.);
  vec2 tap = finishTile.xy + fract(coord) * tileScale;
  vec2 gradientX = dFdx(coord)*tileScale;
  vec2 gradientY = dFdy(coord)*tileScale;
  float distanceM = length(vViewPosition)/.15;
  // Limit grazing footprints to the periodic gutter. A much larger footprint
  // must converge to the base pavement, never to the next atlas material.
  float finishFootprint = max(length(dFdx(coord)),length(dFdy(coord))) * 496.;
  float weight = (1.-smoothstep(23.,150.,distanceM)) * finishTile.w * (1.-smoothstep(8.,26.,finishFootprint));
  if (finishType == 9.) weight = 0.;
  if (finishType == 7.) weight *= .24;
  if (finishType == 10. || finishType == 12. || finishType == 14.) weight *= .24;
  float guard = min(1.,11./max(.01,finishFootprint));
  gradientX *= guard;
  gradientY *= guard;
  float weather = ultraRain;
  float evening = ultraTwilight.x * ultraTwilight.y * (1.-ultraNight) * (1.-.64*weather);
  vec3 tint = textureGrad(finishColor,tap,gradientX,gradientY).rgb;
  vec3 pbr = textureGrad(finishPbr,tap,gradientX,gradientY).rgb;
  vec3 contrast = clamp(tint/finishMean,.18,3.5);
  if (finishType == 5.) {
    // The Casa Fenasoja model already contains a shaped pale ceramic profile.
    // Preserve that colour instead of imprinting the source tile's red glaze.
    contrast = vec3(clamp(dot(contrast,vec3(.31,.59,.10)),.62,1.47));
    weight *= .38;
  }
  diffuseColor.rgb *= mix(vec3(1.),contrast,weight);
  float grain = texture2D(ultraClouds,atM.xz*.00115 + atM.y*.003).r;
  float patches = smoothstep(.2,.85,grain);
  float wet = weather * mix(.48,1.,patches);
  vec3 tangent = topFace ? along : axis.z >= axis.x ? vec3(1.,0.,0.) : vec3(0.,0.,1.);
  vec3 bitangent = topFace ? cross(geometric,tangent) : vec3(0.,1.,0.);
  if (stem) {
    vec2 gx=dFdx(metres), gy=dFdy(metres);
    vec3 dx=dFdx(finishPosition), dy=dFdy(finishPosition);
    float orientation = sign(gx.x*gy.y-gx.y*gy.x);
    if (orientation!=0.) {
      tangent=normalize((dx*gy.y-dy*gx.y)*orientation);
      bitangent=normalize((dy*gx.x-dx*gy.x)*orientation);
    }
  }
  vec2 slope = clamp(pbr.rg*2.-1.,-.76,.76);
  vec3 deltaN = mat3(viewMatrix) * (tangent*slope.x + bitangent*slope.y);
  normal = normalize(normal + deltaN*weight*.79);
  roughnessFactor = clamp(mix(roughnessFactor,pbr.b,.54*weight) - wet*.29,.19,.99);
  float ao = 1.;
  // Vegetation contact is independent of the sky-facing building mask.
  // No commercial decal, status hatch or logo uses this shader.
  if (topFace && (finishType<3. || finishType==8. || finishType>=15.) && finishPosition.y<.22) {
    vec2 contactUV = finishPosition.xz/vec2(128.,96.)+.5;
    vec2 foot = texture2D(foundation,contactUV).rg;
    float earth = texture2D(ultraClouds,atM.xz*.0192).r;
    float depth = min(1.,foot.g*groveVisible * (.78+earth*.55));
    ao *= (1.-.66*foot.r) * (1.-.63*depth);
    if (finishType==2.) {
      float hollow = smoothstep(.315,.89,depth);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.097,.054,.021)*(1.+earth),hollow*.8);
    }
  }
  if (finishType == 11.) {
    // Reflective beads wear with the road. No procedural traffic markings.
    float grit = clamp(dot(contrast,vec3(.3,.51,.19)),.52,1.32);
    diffuseColor.rgb *= mix(.9,grit,.34*weight)*(.79+.18*patches);
    roughnessFactor = .72-.34*wet;
  }
  if (finishType == 18.) {
    // Ground batches in the authored lateral district include lawns, mineral
    // yards, pavement and asphalt. Their original vertex colours identify use.
    #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
      if(vColor.g>vColor.r*1.12) {
        float edge = texture2D(ultraClouds,atM.xz*.017).r;
        diffuseColor.rgb = vColor.rgb*(.66+.29*patches+.235*edge)*vec3(.86,.99,.71);
        diffuseColor.rgb *= mix(vec3(1.),contrast,.29*weight);
      } else if (length(vColor.rgb-vec3(.171,.181,.156))<.029) {
        vec3 mineral = mix(vec3(.072,.067,.062),vec3(.096,.089,.080),patches);
        diffuseColor.rgb = mineral*mix(vec3(1.),contrast,.58*weight)*(1.-.3*wet);
      } else diffuseColor.rgb *= (.83+.20*grain)*(1.-.22*wet);
      roughnessFactor = .89-.38*wet;
    #endif
  }
  if (finishType == 0. || finishType == 15.) {
    // Damp asphalt and patched mineral aggregate. Road markings stay separate.
    // The inner streets in the October references are noticeably warmer
    // and dustier than the dark mineral asphalt outside the gates.
    vec3 mineral = finishType == 15. ? mix(vec3(.149,.108,.089),vec3(.208,.162,.134),patches)
      : mix(vec3(.075,.069,.064),vec3(.097,.090,.081),patches);
    diffuseColor.rgb = mix(diffuseColor.rgb,mineral*mix(vec3(1.),contrast,.61*weight),finishType==15. ? .85 : .76);
    roughnessFactor = clamp(roughnessFactor,.68-wet*.39,.93);
    // Wet trough is limited to the documented apron. At the two narrower
    // walks the curb steps back by 11 source points.
    if (finishPosition.x > lipZ.z && finishPosition.x < lipZ.w) {
      bool narrow = (finishPosition.x > lipX.x && finishPosition.x < lipX.y)
        || (finishPosition.x > lipX.z && finishPosition.x < lipX.w);
      float lip = narrow ? lipZ.y : lipZ.x;
      float distanceCurb = abs(finishPosition.z-lip);
      float gutter = 1.-smoothstep(.005,.065,distanceCurb);
      diffuseColor.rgb *= 1.-gutter*(.28+.21*patches);
      roughnessFactor = max(.23,roughnessFactor-gutter*wet*.19);
    }
    float older = texture2D(ultraClouds,atM.xz*.0075).r;
    float worn = texture2D(ultraClouds,atM.xz*.025).r;
    float mineralShift = smoothstep(.34,.74,older*.65+worn*.35);
    diffuseColor.rgb *= (.87+.16*patches+.12*mineralShift)*(1.-wet*.36);
    // The broad patches stay put during rain. A rough sky reflection is
    // visible at grazing incidence, especially in the shallow trough.
    vec3 refl = reflect(normalize(finishPosition-cameraPosition),worldN);
    float viewSheen = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
    diffuseColor.rgb += vec3(.065,.09,.102)*viewSheen*wet*(.6+.4*mineralShift)*smoothstep(.01,.16,refl.y);
  } else if (finishType == 16. || finishType == 17.) {
    float sand = texture2D(ultraClouds,atM.xz*.023).r;
    diffuseColor.rgb *= mix(vec3(.73,.66,.57),vec3(1.09,1.04,.95),sand);
    if (finishType == 16.) {
      vec2 paving = atM.xz * vec2(4.8,9.6);
      paving.x += mod(floor(paving.y),2.)*.5;
      vec2 border = abs(fract(paving)-.5);
      float joint = smoothstep(.413,.50,max(border.x,border.y));
      float aa = 1.-smoothstep(.07,.48,max(fwidth(paving.x),fwidth(paving.y)));
      ao *= 1.-joint*aa*.42;
      normal = normalize(normal+mat3(viewMatrix)*vec3(0.,0.,(fract(paving.y)-.5)*.31*joint*aa));
      roughnessFactor = .88-.41*wet;
    } else roughnessFactor = .95-.25*wet;
    diffuseColor.rgb *= 1.-.27*wet;
  } else if (finishType == 2.) {
    diffuseColor.rgb *= mix(vec3(.86,.92,.76),vec3(1.13,1.04,1.),patches);
  } else if (finishType == 8.) {
    roughnessFactor = clamp(.9 - .46*wet,.33,1.);
    diffuseColor.rgb *= 1.-.38*wet;
  } else if (finishType >= 4. && !topFace) {
    float base = 1.-smoothstep(.04,.7,atM.y);
    ao *= 1.-base*(.21+.16*patches);
    float edgeM = max(0.,min(finishEdges.x,finishEdges.z))/.15;
    float below = max(0.,finishLintel)/.15;
    // The elevation is triangulated around every window. Only structural
    // joints are shadowed. A triangulation boundary is not a facade seam.
    bool infill = finishType == 7. || finishType == 13. || finishType == 14.;
    if (boxFinish>.5 && (finishType==13. || finishType==7.)) {
      // Only uninterrupted storey-height panels take a reveal at their
      // ends. Short triangulated infill above openings has none.
      vec2 panelM = (finishEdges.xy+finishEdges.zw)/.15;
      float fullWall = smoothstep(3.25,4.76,panelM.y)*smoothstep(1.6,3.9,panelM.x);
      float eave = 1.-smoothstep(.055,1.12,below);
      float corner = 1.-smoothstep(.012,.27,edgeM);
      float collar = 1.-smoothstep(.0,.224,max(0.,finishEdges.y)/.15);
      ao *= 1.-fullWall*(.37*eave+.26*corner+.11*collar);
    }
    if (boxFinish>.5 && !infill) {
      float joint = 1.-smoothstep(.01,.16,edgeM);
      float covered = 1.-smoothstep(.0,.79,below);
      ao *= (1.-.31*joint)*(1.-.41*covered);
    }
    diffuseColor.rgb *= mix(.939,1.007,patches);
    if (finishType == 13.) {
      // Subtle roller marks and lime patches, independent of box UVs.
      vec2 wallAt = metres*vec2(.00176,.00145);
      float lime = texture2D(ultraClouds,wallAt).r;
      float roller = texture2D(ultraClouds,wallAt*vec2(11.3,1.8)).r;
      diffuseColor.rgb *= .917+lime*.10+roller*.067;
    }
    float streak = texture2D(ultraClouds,vec2(metres.x*.011,metres.y*.0026)).r;
    float runoff = (infill ? 0. : boxFinish)*(1. - smoothstep(.012,.154,finishLintel));
    float drip = texture2D(ultraClouds,vec2(metres.x*.035,metres.y*.0038)).r;
    float marks = smoothstep(.42,.76,.52*streak+.48*drip);
    diffuseColor.rgb *= 1.006 - marks*(.034+wet*.049+runoff*.086);
    float splash = (1.-smoothstep(.36,.98+marks*.36,atM.y))*marks;
    diffuseColor.rgb *= mix(vec3(1.),vec3(.79,.69,.60),.67*splash);
    ao *= 1.-(.035+wet*.097)*smoothstep(.46,.82,streak)*(.39+.61*runoff);
    ao *= 1.-.31*(1.-smoothstep(.51,1.17,atM.y));
  }
  if (finishType == 7. && !topFace) {
    vec2 coursing = metres / vec2(.216,.068);
    float course = floor(coursing.y);
    float side = coursing.x + mod(course,2.)*.5;
    vec2 size = fwidth(coursing);
    vec2 joint = abs(fract(vec2(side,coursing.y)+.5)-.5);
    vec2 visible = vec2(1.)-smoothstep(vec2(.21),vec2(.82),size);
    vec2 grout = (1.-smoothstep(vec2(.004,.026),vec2(.025,.076)+size*.34,joint))*visible;
    float mortar = max(grout.x,grout.y);
    // Painted, recessed mortar. Keep horizontal joints subtler than a
    // bare clay bond, especially on the long unphotographed rear wall.
    float courseTone = fract(sin(course*37.839)*3492.29)-.5;
    float brickTone = fract(sin(floor(side)*117.5+course*19.41)*1084.97)-.5;
    float relief = sign(fract(coursing.y)-.5)*grout.y;
    diffuseColor.rgb *= (1.-.17*mortar+.029*brickTone*visible.x+.019*courseTone*visible.y)
      *mix(vec3(.972,.91,.89),vec3(1.042,1.09,1.06),patches);
    normal = normalize(normal + mat3(viewMatrix)*vec3(0.,relief*.136,0.));
    roughnessFactor = .93-.28*wet;
  }
  if (finishType == 3.) {
    float ridges = (stem ? metres.x*17. : atM.x*8.3+atM.z*7.2)+.115*sin(metres.y*2.5);
    float detail = 1.-smoothstep(.06,.58,fwidth(ridges));
    float lichens = texture2D(ultraClouds,metres*vec2(.43,.16)+finishPosition.xz*.13).r;
    float flecks = texture2D(ultraClouds,metres*vec2(.79,.53)+finishPosition.zx*.53).r;
    float bloom = smoothstep(.58,.82,lichens*.62+flecks*.38)*smoothstep(.29,.68,atM.y);
    diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.85,.96,1.1),
      vec3(.183,.182,.129)*(.6+.6*flecks),bloom*.74*weight);
    float bark = smoothstep(.28,.92,sin(ridges*6.2831853));
    diffuseColor.rgb *= (.92+bark*.16*detail)*(.71+.29*smoothstep(0.,2.4,atM.y));
    roughnessFactor = .88-.21*wet;
  }
  if (finishType == 12. && !topFace) {
    // Vertical painted slats of the photographed grey sliding gates.
    // Frame, meeting stile and transom already exist in the reference mesh.
    vec2 panelM = (finishEdges.xy+finishEdges.zw)/.15;
    float broad = smoothstep(.14,.34,min(panelM.x,panelM.y));
    float u = finishEdges.x/.15/.1575;
    float phase = fract(u)-.5;
    float aa = 1.-smoothstep(.14,.57,fwidth(u));
    float channel = smoothstep(.393,.498,abs(phase))*aa;
    float highlight = (1.-smoothstep(.008,.07,abs(phase-.37)))*aa;
    float sheet = floor(u);
    float tintStep = fract(sin(sheet*24.4931)*392.42)-.5;
    float damp = (1.-smoothstep(.0,.44,finishEdges.y/.15))*patches;
    vec3 tint = mix(vec3(.105,.109,.119),vec3(.159,.165,.189),patches);
    tint *= (1.+.13*aa*tintStep-.28*damp);
    float rolled = smoothstep(.28,.33,abs(phase))*aa;
    tint *= 1.+.073*rolled;
    diffuseColor.rgb = mix(diffuseColor.rgb*.63,tint*(1.+.085*highlight-.34*channel),broad);
    normal = normalize(normal+mat3(viewMatrix)*tangent*sign(phase)*channel*broad*.28);
    float lip = 1.-smoothstep(.01,.32,finishEdges.y/.15);
    ao *= 1.-.33*lip*patches;
    roughnessFactor = .56+.15*grain-.29*wet;
    ao *= 1.-.36*broad*(1.-smoothstep(.015,.44,finishEdges.w/.15));
    metalnessFactor = .21;
  }
  if (finishType == 14.) {
    // Worn paint on posts and mullions has a narrow, quiet highlight.
    float margin = min(min(finishEdges.x,finishEdges.z),min(finishEdges.y,finishEdges.w));
    diffuseColor.rgb *= .83+.15*patches+.18*(1.-smoothstep(0.,.003,margin));
    roughnessFactor = .55+.125*grain-.19*wet;
    metalnessFactor = .18;
  }
  if (finishType == 10.) {
    metalnessFactor = max(metalnessFactor,.37);
    roughnessFactor = min(roughnessFactor,.56+.08*patches-.18*wet);
  }
  if (finishType == 6.) {
    // Folded sheet relief. Keep its pitch perpendicular to the slope of
    // each roof, fading individual ribs before they are smaller than a pixel.
    float sheet = metres.x;
    float seam = min(fract(sheet),1.-fract(sheet));
    float width = fwidth(sheet);
    float panel = fract(sin(floor(sheet)*42.31+1.7)*318.37)-.5;
    float overlap = 1.-smoothstep(.0,.012+width,seam);
    float resolved = 1.-smoothstep(.10,.45,width);
    diffuseColor.rgb *= 1.+(panel*.085-overlap*.16)*resolved;
    roughnessFactor = clamp(roughnessFactor+panel*.13*resolved,.32,1.);
    float channel = metres.x/.10;
    float amplitude = (1.-smoothstep(.07,.47,fwidth(channel)))*.82;
    float rib = sin(6.2831853*channel);
    normal = normalize(normal + mat3(viewMatrix)*tangent*(rib*.225*amplitude));
    diffuseColor.rgb *= 1.-.083*amplitude*(1.-cos(6.2831853*channel));
    metalnessFactor = max(metalnessFactor,.28);
    roughnessFactor = min(roughnessFactor,.54+.07*patches-.2*wet);
    if (evening > 0. && topFace) {
      // World-space derivatives of an oblique metal sheet fluctuate by a
      // fraction of a degree. At survey coordinates this is several ribs.
      // Anchor the broad reflection to the unperturbed plane instead.
      vec3 plane = normalize(nonPerturbedNormal * mat3(viewMatrix));
      vec3 across = length(plane.xz) > .015 ? normalize(vec3(plane.z,0.,-plane.x)) : vec3(1.,0.,0.);
      float pitch = dot(atM,across)*10.;
      float full = 1.-smoothstep(.10,.49,fwidth(pitch));
      float roll = sin(6.2831853*pitch)*full;
      vec3 sheetN = mat3(viewMatrix) * normalize(plane + across*(roll*.12));
      float profile = (1.+roll*.52) * (.91+.18*patches);
      totalEmissiveRadiance += evening * profile * duskReflection(sheetN,vViewPosition);
    }
  }
  if (evening > 0. && topFace && finishType == 5.) {
    totalEmissiveRadiance += evening * .31 * duskReflection(normal,vViewPosition);
  }
  if (finishType == 9.) {
    // A clear sky lobe over the retained interior and existing recessed reveal.
    vec3 dir = reflect(normalize(finishPosition-cameraPosition),worldN);
    float fresnel = pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),4.);
    // Sample the registered grove in the reflection direction, behind
    // the existing mullions. It follows trees off, weather and the sun.
    vec2 probe = finishPosition.xz+dir.xz*1.39;
    float mass = texture2D(foundation,probe/vec2(128.,96.)+.5).g*groveVisible;
    vec2 detailUV = probe*.36 + dir.y*.31;
    float edge = texture2D(ultraClouds,detailUV).r;
    float leaves = smoothstep(.075,.33,mass*(.56+1.25*edge));
    float sky = smoothstep(-.105,.29,dir.y);
    float cloud = texture2D(ultraClouds,dir.xz*.043+dir.y*.036).r;
    vec3 daylight = mix(vec3(.265,.368,.478),vec3(.73,.77,.76),smoothstep(.46,.74,cloud));
    float facingDusk = pow(max(0.,dot(dir,ultraSun)),6.);
    vec3 twilight = mix(vec3(.18,.16,.24),vec3(.84,.29,.135),facingDusk);
    daylight = mix(daylight,twilight*(.78+.39*cloud),evening);
    vec3 reflection = mix(vec3(.092,.079,.067),daylight,sky);
    reflection = mix(reflection,vec3(.025,.052,.036)*(1.+.73*edge),leaves);
    float foot = smoothstep(.0,.15,abs(dir.y));
    float frame = min(min(finishEdges.x,finishEdges.z),min(finishEdges.y,finishEdges.w));
    vec3 pane = mix(diffuseColor.rgb*.51,reflection,(.23+.38*fresnel+.09*foot)*(1.-.78*ultraNight));
    diffuseColor.rgb = pane * (.66+.34*smoothstep(.0,.02,frame));
    totalEmissiveRadiance += reflection*(.032+.074*fresnel)*(1.-ultraNight);
    roughnessFactor = .19-.075*wet;
    ao = 1.;
  }
  #ifdef WOODLAND
    vec2 q = (finishPosition.xz - maskBounds.xy) / maskBounds.zw;
    vec3 mask = texture2D(woodland,q).rgb;
    bool vegetation = finishType == 2.;
    #ifdef GROUND_BATCH
      vegetation = vInteriorGrass > .5;
    #endif
    if (all(greaterThanEqual(q,vec2(0.))) && all(lessThanEqual(q,vec2(1.))) && (vegetation || finishType == 8.)) {
      vec2 p = atM.xz;
      float clumps = texture2D(ultraClouds,p*.0045).r;
      float edge = texture2D(ultraClouds,p*.022).r;
      float track = smoothstep(.08,.74,mask.r+.38*(edge-.5)+.22*(clumps-.5));
      float shade = mask.b*woodsVisible;
      float mulch = smoothstep(.04,.82,mask.g*woodsVisible*(.96+.4*(clumps-.5)));
      vec3 turf = mix(vec3(.056,.107,.034),vec3(.218,.267,.069),clumps);
      vec3 soil = mix(vec3(.156,.088,.045),vec3(.312,.229,.139),edge);
      vec3 bed = mix(turf,soil*.55,mulch);
      // Each material owns its original shape and height. Both sample the
      // same worn boundary instead of three uniformly painted ribbons.
      vec3 trackColor = mix(bed,soil*(1.-.24*mask.r),track);
      float detail = dot(contrast,vec3(.28,.56,.16));
      diffuseColor.rgb = mix(diffuseColor.rgb,trackColor*mix(1.,detail,weight)*(.72+.49*clumps),
        vegetation ? .47 + .49*max(track,mulch) : .97);
      ao *= (1.-.32*shade-.31*mulch)*(1.-.19*wet);
    }
  #endif
  if (evening > 0. && topFace && (finishType == 0. || finishType == 15.)) {
    // Diffuse indirect light only. Specular puddles still require rain.
    diffuseColor.rgb *= mix(vec3(1.),vec3(1.42,1.01,.78),evening);
  }
  diffuseColor.rgb *= ao*cloudLight(finishPosition);
  }
  #include <lights_physical_fragment>
`;

type Contact = LocalSun['uniforms'] & { foundation: { value: ReturnType<typeof groundContact>['texture'] }; groveVisible: { value: number } };
type Ground = { woodland: { value: ReturnType<typeof woodlandMask> }; woodsVisible: { value: number }; maskBounds: { value: Vector4 } };

// Material layout determines the driver program. If every object with
// this layout uses the same finish, make that a constant so the compiler
// eliminates the other surfaces (glass never runs paving or ceramic code).
// Mixed layouts intentionally retain a single program and a uniform. Freeze
// at first compile: a late B12 mount can extend a cohort without invalidating
// the presentation already on screen.
type Programs = Map<string, Set<number>>;
function programKind(groups: Programs, material: Material, key: string, layout: number, kind?: number) {
  if (kind === undefined) return () => null;
  const id = [key,layout,material.type,material.side,material.transparent,material.vertexColors].join('|');
  const cohort = groups.get(id) ?? new Set<number>();
  cohort.add(kind);
  groups.set(id,cohort);
  let frozen: number | null | undefined;
  return () => {
    if (frozen === undefined) frozen = cohort.size === 1 ? kind : null;
    return frozen;
  };
}

function finish(source: Material, kind: number | undefined, highway: boolean, textures: Surfaces,
  light: RegionalLight, box: boolean, contact: Contact, groups: Programs, layout: number, barkScale=0, woodland?: Ground) {
  const material = source.clone();
  // React owns hover, sale presentation and appearance changes. Keep the
  // dynamic values linked even while this session owns the shader variant.
  if (material instanceof MeshStandardMaterial && source instanceof MeshStandardMaterial) {
    if (source.name === 'administration-plinth') {
      // The painted skirting and the original outer wall are coplanar.
      material.polygonOffset = true;
      material.polygonOffsetFactor = -1;
      material.polygonOffsetUnits = -2;
    }
    material.color = source.color;
    material.emissive = source.emissive;
    material.onBeforeRender = () => {
      material.emissiveIntensity = source.emissiveIntensity;
      material.opacity = source.opacity;
    };
  }
  // Three r170 MeshStandardMaterial.copy resets custom defines (district USE_UV).
  if (source.defines) material.defines = { ...source.defines };
  if (woodland) {
    material.defines = { ...material.defines, WOODLAND: 1 };
    if (kind === 2) material.defines.GROUND_BATCH = 1;
  }
  const upstream = source.onBeforeCompile;
  let key = source.customProgramCacheKey();
  // Default surfaces can share a single physical program per vertex layout.
  // Keep the authored albedo and its transform. The metre-calibrated atlas
  // supplies normals, roughness, grain and contact once, instead of stacking
  // them over the profile's old procedural grain or the low-res bump map.
  const pavilion = !!source.userData.pavilionMetricUV;
  const ceramic = /^district-surface-(hipRoof|gableRoof)-v1$/.test(key);
  const shared = kind !== undefined && material instanceof MeshStandardMaterial && !woodland && (
    key === Material.prototype.onBeforeCompile.toString() || key.endsWith('|' + PARK_SURFACE_PROGRAM_CACHE_KEY)
    || key === 'pilot-bark-r170-v1' || pavilion || ceramic
  );
  const projection = !pavilion ? 0 : key.endsWith('|roof') ? 2 : 1;
  if (shared) {
    material.map = material.normalMap = material.roughnessMap = material.bumpMap = null;
    if (ceramic) {
      delete material.defines!.USE_UV;
      material.defines!.STANDARD = '';
    }
    key = 'physical-atlas';
  }
  const externalGround = source.name === 'CommercialMapOuterGroundMaterial';
  const variant = kind !== undefined && material instanceof MeshStandardMaterial;
  const family =
    key +
    "|ultra-park-v4|" +
    Number(variant) +
    Number(highway) +
    Number(externalGround);
  const constant = programKind(groups,material,family,layout,kind);
  material.customProgramCacheKey = () => family + '|' + (constant() ?? '*');
  material.onBeforeCompile = (shader, renderer) => {
    if (shared && source instanceof MeshStandardMaterial) {
      shader.uniforms.paint = { get value() { return source.map; } };
      shader.uniforms.painted = { get value() { return source.map !== null; } };
      shader.uniforms.paintUV = { get value() {
        const paint = source.map;
        if (paint?.matrixAutoUpdate) paint.updateMatrix();
        return paint?.matrix ?? identity;
      } };
      shader.uniforms.sheetScale = { get value() { return pavilionColorScale(source)/PAVILION_SURFACE_TILE_SIZE; } };
      shader.uniforms.projectionAxis = { value: projection };
      shader.uniforms.ceramic = { value: ceramic };
      shader.vertexShader = 'uniform mat3 paintUV; uniform float sheetScale, projectionAxis; varying vec2 paintAt;\n' +
        shader.vertexShader.replace('#include <uv_vertex>', `
          #include <uv_vertex>
          paintAt = (paintUV * vec3(uv,1.)).xy;
          if (projectionAxis > .5) {
            vec3 p = position, n = normal;
            #ifdef USE_INSTANCING
              p = (instanceMatrix * vec4(position, 1.)).xyz;
              n = normalize(mat3(instanceMatrix) * normal);
            #endif
            vec3 axis = abs(n);
            paintAt = (axis.y > max(axis.x,axis.z)
              ? (projectionAxis > 1.5 ? p.zx : p.xz)
              : (axis.x > axis.z ? p.zy : p.xy)) * sheetScale;
          }`);
      shader.fragmentShader = 'uniform bool painted, ceramic; uniform sampler2D paint; varying vec2 paintAt;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `
          if (painted) {
            vec4 base = texture2D(paint,paintAt);
            // The original painted brick has subpixel joints with accumulated
            // rounding. Keep its hue and rebuild the mortar in real metres.
            diffuseColor *= finishType==7. ? mix(vec4(.822,.822,.822,1.),base,.115) : base;
          }
          if (ceramic) {
            vec2 cell = paintAt * vec2(24.,18.);
            vec2 grid = fract(cell);
            float width = max(fwidth(cell.x), fwidth(cell.y));
            float lap = 1.-smoothstep(.025,.075+width,min(grid.x,grid.y));
            diffuseColor.rgb *= 1.-.2*lap*(1.-smoothstep(.1,.54,width));
          }`);
    } else upstream.call(source, shader, renderer);
    const varyings = 'varying vec3 finishPosition; varying float finishLintel; varying vec4 finishEdges;\n';
    shader.uniforms.barkScale={value:barkScale};
    shader.vertexShader = 'uniform float barkScale;\n' + varyings + shader.vertexShader.replace('#include <project_vertex>', vertex);
    shader.fragmentShader = varyings + shader.fragmentShader;
    if (externalGround) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n if (finishPosition.z > max(.58*finishPosition.x+57.4,1.22*finishPosition.x+88.9)) discard;');
    }
    if (highway) {
      shader.uniforms.endOfRoad = { value: new Vector2(nearContextBounds.maxX, nearContextBounds.maxZ) };
      shader.fragmentShader = 'uniform vec2 endOfRoad;\n' + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n if (any(greaterThan(abs(finishPosition.xz),endOfRoad))) discard;',
      );
    }
    if (!variant || kind === undefined) return;
    if (shader.uniforms.b12KeyStrength) {
      // Keep the photographed direction as weak fill, subordinate to the
      // live sun. Its precomputed projection is valid only in daylight.
      shader.fragmentShader = shader.fragmentShader.replace(
        '* b12KeyStrength;', '* b12KeyStrength * .32 * (1.-ultraTwilight.x);');
    }
    const tile = kind === 17 ? 1 : kind === 16 ? 4 : kind === 12 ? 6
      : kind===13 || kind===14 || kind===10 ? 4 : kind >= 8 ? 0 : kind;
    const [period, r, g, b, intensity] = samples[tile];
    const origin = new Vector4((tile % 4 * 512 + 8) / 2048, (Math.floor(tile / 4) * 512 + 8) / 1024, period, intensity);
    Object.assign(shader.uniforms, light.uniforms, contact, {
      boxFinish: { value: Number(box) },
      lipX: { value: new Vector4(curb[1][0],curb[3][0],curb[5][0],curb[7][0]) },
      lipZ: { value: new Vector4(curb[0][1],curb[2][1],curb[0][0],apronEnd[0]) },
      finishColor: { value: textures.diffuse }, finishPbr: { value: textures.surface },
      finishTile: { value: origin }, finishMean: { value: new Vector3(r, g, b) }, finishType: { value: kind },
    });
    if (externalGround) {
      shader.uniforms.finishLand = { value:textures.albedo };
      shader.uniforms.finishCollar = { value:new Vector2(coreBounds.maxX,coreBounds.maxZ) };
      shader.fragmentShader = 'uniform sampler2D finishLand; uniform vec2 finishCollar;\n'
        + shader.fragmentShader.replace('#include <opaque_fragment>', `
          float padding = -joinDistance(finishPosition.xz,finishCollar);
          if (padding<3.65) {
            vec2 chartUV = ((finishPosition.xz/(.15*2304.)+.5)*1008.+8.)/2048.;
            vec3 approach = joinColor(texture2D(finishLand,chartUV).rgb,finishPosition);
            outgoingLight = mix(approach,outgoingLight,smoothstep(0.,3.65,padding));
          }
          #include <opaque_fragment>`);
    }
    if (woodland) {
      Object.assign(shader.uniforms,woodland);
      shader.fragmentShader = 'uniform sampler2D woodland; uniform vec4 maskBounds; uniform float woodsVisible;\n' + shader.fragmentShader;
    }
    const only = constant();
    const header = only === null ? declarations : declarations.replace(
      'uniform float finishType;', 'const float finishType = ' + only + '.;');
    shader.fragmentShader = header + shader.fragmentShader
      .replace('#include <lights_physical_fragment>', sample)
      .replace('#include <lights_fragment_begin>', sunLighting);
  };
  return material;
}

// Preserve the original plane's UV origin. Its source material and geometry
// remain owned by React, including the shared arena and hydrology surfaces.
export function cropGround(ground: Mesh) {
  const old = ground.geometry as PlaneGeometry;
  const { width, height } = old.parameters;
  // A3 verge. In the original scene the apron is at .034 and the
  // background at -.08. A small, nonuniform grid grades the exposed strip
  // without lifting any registered geometry or queryable walking surface.
  const [x,z] = apronEnd;
  const xs = [-coreBounds.maxX,x-.95,x-.12,gate[0]-.12,gate[0]+.52,coreBounds.maxX];
  const zs = [-coreBounds.maxZ,z-1.18,z-.24,gate[1]+.13,gate[1]+.69,coreBounds.maxZ];
  const cut = new PlaneGeometry(coreBounds.maxX*2,coreBounds.maxZ*2,xs.length-1,zs.length-1);
  const { position, uv } = cut.attributes;
  for (let i = 0; i < position.count; i++) {
    const j = i % xs.length, k = Math.floor(i / xs.length);
    const px = xs[j]-ground.position.x, py = ground.position.z-zs[k];
    const verge = j>=2 && j<=3 && k>=2 && k<=3;
    position.setXYZ(i,px,py,verge ? .026 - ground.position.y : 0);
    uv.setXY(i,.5 + px/width,.5 + py/height);
  }
  cut.computeVertexNormals();
  return cut;
}

export function parkFinishes(scene: Scene, textures: Surfaces, light: RegionalLight, view: () => ParkView, sun: LocalSun) {
  const ground = scene.getObjectByName('commercial-map-ground-plane') as Mesh;
  if (!ground || !(ground.geometry instanceof PlaneGeometry)) throw new Error('Plano principal ausente');
  const original = ground.geometry;
  const cut = cropGround(ground);
  const swaps = new Map<Mesh, { before: Material; after: Material; shadow?: boolean; skyOrder?: number }>();
  const woodland = {
    woodland: { value: woodlandMask(view().trees) },
    maskBounds: { value: new Vector4(...woodlandBounds) },
    woodsVisible: { value: 1 },
  };
  const mask = woodland.woodland.value.image;
  let textureBytes = estimateBytes(mask.width, mask.height);
  const apron = groundContact(scene,view());
  const contact = { ...sun.uniforms, foundation: { value:apron.texture }, groveVisible:woodland.woodsVisible };
  const cache = new Map<string, Material>();
  const groups: Programs = new Map();
  const overlays = new Map<Mesh, { original: BufferGeometry; detail: BufferGeometry }>();
  const warmup = new Group();
  const highway = scene.getObjectByName('regional-highway-network');
  const house = scene.getObjectByName('sede-fenasoja-reference-reconstruction');
  let dirty = false;
  const markDirty = () => { dirty = true; };
  // The photographed B12 facade is loaded by the original distance trigger.
  // Observe that single subtree without initiating its download or polling.
  const watched = new Set<Mesh['parent']>();
  function watch(node:Mesh['parent']|undefined) {
    if (!node || watched.has(node)) return;
    watched.add(node);
    node.addEventListener('childadded',markDirty);
    node.addEventListener('childremoved',markDirty);
  }
  watch(house);
  watch(scene.getObjectByName('administrative-center-entrance:B11'));
  watch(scene.getObjectByName('vegetacao-ambiental-acessos'));
  watch(scene.getObjectByName('restaurant-frontage:arvoredo-fixtures'));
  watch(scene.getObjectByName('restaurant-frontage:calcada-do-arvoredo'));
  scene.traverse(node => { if (node.name.startsWith('architecture-2026:')) watch(node); });

  function collect(node: Mesh) {
    const before = node.material;
    if (Array.isArray(before) || !before.visible || swaps.has(node)) return;
    const sky = skyFinish(node, light);
    if (sky) {
      textureBytes += sky.uniforms.turbulence.value.image.data.byteLength;
      warmup.add(new Mesh(node.geometry,sky));
      cache.set(node.uuid,sky);
      // Sky writes at clip.z = clip.w. Submit it after opaque depth so
      // covered pixels can skip the cloud integration entirely.
      swaps.set(node, { before, after:sky, skyOrder:node.renderOrder });
      return;
    }
    const shrub = node.name === 'sub-bosque-bordas-naturais';
    const crown = node.name === 'copas-arvores-arena';
    const neighbourhood = before.name === 'district-canopy';
    const shrubs = node.geometry.type === 'IcosahedronGeometry'
      && node.geometry instanceof IcosahedronGeometry && node.geometry.parameters.radius === .5;
    const neighbours = node.geometry.type === 'IcosahedronGeometry' && node.parent?.name.startsWith('territory-cell-');
    const atlas = view().leafAtlas;
    if (node.name === 'reference-mural:administrative') {
      const after = new MeshStandardMaterial({ map:textures.mural, roughness:.91, metalness:0 });
      after.name = 'Colheita no noroeste';
      warmup.add(new Mesh(node.geometry,after));
      swaps.set(node,{ before,after,shadow:node.receiveShadow });
      cache.set(node.uuid,after);
      return;
    }
    if (node.name === 'administrative-center-entrance:hedge' && atlas && node.parent?.userData.entranceLayout) {
      const detail = entranceHedge(node.parent.userData.entranceLayout);
      const after = createInternalFoliageMaterial(atlas,true);
      overlays.set(node,{original:node.geometry,detail});
      warmup.add(new Mesh(detail,after));
      swaps.set(node,{ before,after,shadow:node.receiveShadow });
      cache.set(node.uuid,after);
      return;
    }
    const driveway = node.name==='arvores-internas-acessos-folhagem';
    const tree = driveway || node.name==='arborizacao-enquadramento-benvenuto-costeiros';
    const hedge = node.name==='restaurant-frontage:hedges' && atlas;
    const bed = node.name==='restaurant-frontage:plant-beds';
    if (node instanceof InstancedMesh && (hedge || bed)) {
      const detail = hedge ? entranceHedge({hedgeRows:[
        { minX:-.5,maxX:.5,minZ:-.5,maxZ:.5,elevation:-.5,height:1 },
      ]},.2).rotateY(Math.PI*.5) : plantedBed();
      const after = hedge ? createInternalFoliageMaterial(hedge,true)
        : new MeshStandardMaterial({vertexColors:true,roughness:.91});
      overlays.set(node,{original:node.geometry,detail});
      warmup.add(new InstancedMesh(detail,after,0));
      swaps.set(node,{before,after,shadow:node.receiveShadow});
      cache.set(node.uuid,after);
      return;
    }
    const palm = node.name==='restaurant-frontage:palm-fronds';
    if (node instanceof InstancedMesh && (tree && atlas || palm || node.name==='restaurant-frontage:broad-leaves')) {
      const { geometry:detail, material:after } = tree && atlas ? accessTree(atlas,textures.diffuse,driveway) : gardenLeaf(palm);
      overlays.set(node,{ original:node.geometry, detail });
      const proxy = new InstancedMesh(detail,after,0);
      if (node.instanceColor) proxy.setColorAt(0,after.color);
      warmup.add(proxy);
      swaps.set(node,{before,after,shadow:node.receiveShadow});
      cache.set(node.uuid,after);
      return;
    }
    if ((shrub || crown || shrubs || neighbourhood || neighbours) && atlas && node instanceof InstancedMesh) {
      const detail = createInternalLeafLobe(shrub ? 46 : shrubs ? 94 : neighbourhood ? 108 : 68,1.13);
      if (shrub) detail.scale(.216,.17,.175).translate(0,.145,0);
      if (shrubs || neighbourhood) detail.scale(.54,.48,.54);
      const after = createInternalFoliageMaterial(atlas);
      if (shrub) after.color.set('#6a8c3f');
      if (shrubs) after.color.set('#557d41');
      if (neighbourhood || neighbours) after.color.setRGB(1.21,1.26,1.05);
      overlays.set(node,{original:node.geometry,detail});
      const proxy = new InstancedMesh(detail,after,0);
      if (node.instanceColor) proxy.setColorAt(0,after.color);
      warmup.add(proxy);
      swaps.set(node,{before,after,shadow:node.receiveShadow});
      cache.set(node.uuid,after);
      return;
    }
    // Replace only the historical exterior tree proxies and flat crop patches.
    const proxy = node.userData.exteriorTrees || before.name === 'ExteriorGround:patches';
    const road = Boolean(highway && (node.parent === highway || node.parent?.parent === highway));
    const box = node.geometry.type === 'BoxGeometry';
    const sheet = before.name === 'landmark-roof' && before instanceof MeshStandardMaterial && before.metalness >= .1;
    const quarters = node.parent?.name.startsWith('residential-Q') && before.name.endsWith('-ground');
    const kind = quarters ? 18 : surfaces[node.name] ?? byMaterial[before.name] ?? (sheet ? 6 : undefined);
    if (proxy) {
      const hidden = new MeshStandardMaterial({ visible: false });
      cache.set(node.uuid, hidden);
      swaps.set(node, { before, after: hidden });
      return;
    }
    if (!road && kind === undefined) return;
    if (quarters || node.name === 'park-access-curbs') {
      const detail = quarters ? joinStreets(node.geometry) : seatCurb(node.geometry);
      overlays.set(node,{original:node.geometry,detail});
    }
    if (node.geometry instanceof CylinderGeometry && ['troncos-arvores-comerciais','galhos-arvores-comerciais'].includes(node.name)) {
      const detail = timber(node.geometry,node.name.startsWith('galhos'));
      overlays.set(node,{ original:node.geometry,detail });
    }
    if (node.name === 'park-access-asphalt') {
      const detail = closeMouth(node.geometry);
      if (detail) overlays.set(node,{ original:node.geometry,detail });
    }
    if (kind === 11) {
      const detail = paintAtGrade(node.geometry);
      overlays.set(node,{ original:node.geometry,detail });
    }
    const wood = node.name === 'solos-transicoes-acessos' || node.name === 'caminho-do-bosque';
    const groundShadow = wood || kind===11 || node.name==='pavilion-finish:handrail' || node.name.startsWith('restaurant-frontage:');
    const instanced = node instanceof InstancedMesh;
    const colors = instanced && !!node.instanceColor;
    const barkScale = kind===3 && node.geometry instanceof CylinderGeometry ?
      Math.PI*(node.geometry.parameters.radiusTop+node.geometry.parameters.radiusBottom)/.15 : 0;
    const key = [before.uuid, road, kind, wood, box, instanced, colors, barkScale].join(':');
    let after = cache.get(key);
    if (!after) {
      after = finish(before, kind, road, textures, light, box, contact, groups,
        colors ? 2 : instanced ? 1 : 0, barkScale, wood ? woodland : undefined);
      cache.set(key, after);
      const proxy = instanced ? new InstancedMesh(node.geometry,after,0) : new Mesh(node.geometry,after);
      // Program keys depend on the presence of the per-instance colour
      // stream even though compile does not upload that stream.
      if (node instanceof InstancedMesh && proxy instanceof InstancedMesh && colors) proxy.setColorAt(0, white);
      proxy.receiveShadow = groundShadow || node.receiveShadow;
      warmup.add(proxy);
    }
    swaps.set(node, { before, after, shadow: groundShadow ? node.receiveShadow : undefined });
  }
  function clearProxies() {
    warmup.children.forEach(child => { if (child instanceof InstancedMesh) child.dispose(); });
    warmup.clear();
  }

  // A pavilion or a ground patch may remount or receive a new material
  // while hydrology / an interior owns the scene. Never write through a
  // stale React ref or put back an already released source material.
  function reconcile() {
    const seen = new Set<Mesh>();
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      const pair = swaps.get(node);
      const overlay = overlays.get(node);
      const replaced = overlay && node.geometry !== overlay.detail && node.geometry !== overlay.original;
      if (pair && (replaced || node.material !== pair.before && node.material !== pair.after)) {
        if (node.material === pair.after) node.material = pair.before;
        if (pair.shadow !== undefined) node.receiveShadow = pair.shadow;
        if (pair.skyOrder !== undefined) node.renderOrder = pair.skyOrder;
        swaps.delete(node);
        const old = overlays.get(node);
        if (old) {
          if (node.geometry === old.detail) node.geometry = old.original;
          old.detail.dispose();
          overlays.delete(node);
        }
      }
      collect(node);
      if (swaps.has(node)) seen.add(node);
    });
    for (const [mesh,pair] of swaps) if (!seen.has(mesh)) {
      if (mesh.material === pair.after) mesh.material = pair.before;
      if (pair.shadow !== undefined) mesh.receiveShadow = pair.shadow;
      if (pair.skyOrder !== undefined) mesh.renderOrder = pair.skyOrder;
      swaps.delete(mesh);
    }
    for (const [mesh,pair] of overlays) if (!seen.has(mesh)) {
      if (mesh.geometry === pair.detail) mesh.geometry = pair.original;
      pair.detail.dispose();
      overlays.delete(mesh);
    }
    const keep = new Set(Array.from(swaps.values(), s => s.after));
    for (const [id,material] of cache) if (!keep.has(material)) {
      cache.delete(id);
      material.dispose();
    }
    clearProxies();
  }

  scene.traverse(node => { if (node instanceof Mesh) collect(node); });
  let on = false;
  let prior = view();
  function show(value: boolean) {
    const state = view();
    woodland.woodsVisible.value = Number(state.treesVisible);
    if (on === value && (!value || !dirty && prior.tier === state.tier && prior.treesVisible === state.treesVisible
      && prior.surfaces === state.surfaces && prior.trees === state.trees && prior.leafAtlas === state.leafAtlas)) return;
    on = value;
    prior = state;
    if (value) {
      dirty = false;
      reconcile();
      apron.update(state.trees);
    }
    if (value && ground.geometry === original) ground.geometry = cut;
    if (!value && ground.geometry === cut) ground.geometry = original;
    for (const [mesh, pair] of overlays) {
      if (value && mesh.geometry === pair.original) mesh.geometry = pair.detail;
      if (!value && mesh.geometry === pair.detail) mesh.geometry = pair.original;
    }
    for (const [mesh, { before, after, shadow, skyOrder }] of swaps) {
      if (mesh.name==='administrative-center-entrance:hedge') after.visible = state.treesVisible;
      if (skyOrder !== undefined) mesh.renderOrder = value ? 100 : skyOrder;
      if (shadow !== undefined) mesh.receiveShadow = value || shadow;
      if (value && mesh.material === before) mesh.material = after;
      if (!value && mesh.material === after) mesh.material = before;
    }
    return true;
  }
  return {
    warmup, show, contact:apron, textureBytes: textureBytes + apron.bytes,
    lawn(material: MeshStandardMaterial,kind=2) {
      return finish(material,kind,false,textures,light,false,contact,groups,0) as MeshStandardMaterial;
    },
    dispose() {
      for (const node of watched) {
        node?.removeEventListener('childadded',markDirty);
        node?.removeEventListener('childremoved',markDirty);
      }
      watched.clear();
      show(false);
      woodland.woodland.value.dispose();
      apron.texture.dispose();
      overlays.forEach(({detail})=>detail.dispose());
      overlays.clear();
      cut.dispose();
      clearProxies();
      cache.forEach(material => material.dispose());
      cache.clear();
      swaps.clear();
    },
  };
}
