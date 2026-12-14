import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, MeshLambertMaterial,
  Quaternion, Vector3, type Texture,
} from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { createInternalAmbientMaterial } from '../components/canvas/ParkAccessEnvironmentLayer';
import { pilotRandom } from '../utils/vegetationPilot';
import { createInternalLeafLobe } from '../utils/internalTreeVisuals';

// Same normalized local axes as RestaurantFrontageFurniture. The placement,
// rotation, colour, visibility and stem count still belong to that component.
export function gardenLeaf(palm: boolean) {
  const pos: number[] = [], rgb: number[] = [], index: number[] = [];
  const tint = new Color();
  const uv:number[] = [];
  function vertex(x:number,y:number,z:number,brightness:number,warmth=0) {
    pos.push(x,y,z);
    tint.setRGB((1.21+warmth)*brightness,1.39*brightness,(.84-warmth*.37)*brightness);
    rgb.push(tint.r,tint.g,tint.b);
  }
  function span(v:number,n:number) {
    for (let k=v;k<v+n-1;k++) index.push(k,k+1,k+n,k+1,k+n+1,k+n);
  }
  const bend = (t:number) => palm ? .184*Math.sin(t*Math.PI)-.287*t*t : .74*t-.404*t*t;
  const cuts = palm ? [-1,0,1] : [-1,-.74,-.38,-.049,0,.049,.38,.74,1];
  const count = palm ? 14 : 38;
  for (let i=0;i<=count;i++) {
    const offset = pos.length/3, t=i/count;
    const width = palm ? .051-.049*t : .014+Math.pow(Math.max(0,Math.sin(t*Math.PI)),.86);
    for (const k of cuts) {
      const edge = Math.abs(k);
      const ripple = Math.sin(t*34-k*.8)*.009;
      const twist = k*(t-.45)*.075;
      const y = bend(t)+(edge===0?.0035:0) + width*(twist-edge*.049+ripple*edge);
      const hue = (.57+.62*t)*(edge===0 ? 1.47 : 1.+edge*.14+ripple*5.4);
      const notch = !palm && edge === 1 && ((i===14||i===29) && k<0 || i===23 && k>0);
      const pitch = palm ? 0 : .055*edge*width;
      vertex(t+pitch, y, k*width*(notch?.69:1), hue, edge===0?.29:.02);
      uv.push(t,k);
    }
    if (i<count) span(offset,cuts.length);
  }
  if (palm) {
    // Fine pinnae are folded around a central rachis. Small asymmetric gaps
    // let the sun through without alpha-blended cards or billboarding.
    for (const sign of [-1,1]) for (let i=1;i<=19;i++) {
      const t = (i+.43*sign)/21;
      const phase = Math.sin(3.7*i+sign*8.65);
      const length = (.38+.77*Math.sin(t*Math.PI))*(1.+phase*.09);
      for (let j=0;j<=3;j++) {
        const offset = pos.length/3;
        const f = j/3;
        const x = t+f*(.09+.056*t+.018*phase);
        const w = (.012+.011*Math.sin(t*Math.PI))*(1.-.91*f*f*f);
        const y = bend(t)+.038*f-(.047+.115*t+.015*phase)*f*f;
        for (const k of [-1,0,1]) {
          const tone = (.71+.49*f+.13*phase)*(k===0?1.27:1.);
          vertex(x+k*w,y-.014*Math.abs(k)*length,sign*f*length,tone,.21*t);
          uv.push(f,k);
        }
        if (j<3) span(offset,3);
      }
    }
  }
  if (!palm) {
    // The original broad leaves start above the bed, offset 0.07 map
    // units from the root. Even the short, upright blade needs a petiole.
    for (let i=0;i<6;i++) {
      const base = pos.length/3;
      const t=i/5, radius=.041-.022*t;
      for (let k=0;k<=6;k++) {
        const a=k*Math.PI/3;
        vertex(-.37*(1.-t*t)+Math.cos(a)*radius, -.726*(1.-t), Math.sin(a)*radius*2.75, .26+t*.35,.22);
        uv.push(-1,.26);
      }
      if (i<5) span(base,7);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new MeshLambertMaterial({ name:'ArvoredoLeaf', side:DoubleSide, vertexColors:true });
  material.customProgramCacheKey = () => 'arvoredo-leaf-v2';
  material.onBeforeCompile = shader => {
    shader.uniforms.pinnae = { value:palm };
    shader.vertexShader = 'varying vec2 leafAt;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n leafAt = uv;');
    shader.fragmentShader = 'varying vec2 leafAt; uniform bool pinnae;\n' + shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float across = abs(leafAt.y);
        float u = (leafAt.x-.024*across+.009*sin(leafAt.x*28.+leafAt.y))*36.;
        float visibility = (1.-smoothstep(.14,.62,fwidth(u))) * (pinnae ? .21 : 1.);
        float vein = smoothstep(.81,1.,cos(u*6.2831853));
        float stem = 1.-smoothstep(.004,.021+fwidth(across),across);
        diffuseColor.rgb *= vec3(.92,.951,.935)+vec3(.51,.45,.25)*stem
          + visibility*(.196*vein+.066*sin(u*6.2831853))+.089*across;
      `)
      .replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float scatter = pow(max(0.,dot(normalize(vViewPosition),-directionalLights[0].direction)),3.);
        reflectedLight.indirectDiffuse += diffuseColor.rgb*directionalLights[0].color*(.031+.19*scatter);
      #endif`);
  };
  return { geometry,material };
}

// The same instance displacement is used in the local shadow map. The trunk
// stays rooted while the thin upper branches fan out independently.
// Normalized in the same unit box as the four registered planter bases.
// The new rim, soil and stones all stay within its existing footprint.
export function plantedBed() {
  const pieces:BoxGeometry[] = [];
  const random = pilotRandom(82391);
  function part(x:number,y:number,z:number,w:number,h:number,d:number,color:string,yaw=0) {
    const shape = new BoxGeometry(w,h,d);
    shape.rotateY(yaw).translate(x,y,z);
    const p=shape.attributes.position;
    const rgb = new Float32Array(p.count*3);
    const tone=new Color(color);
    for (let i=0;i<p.count;i++) {
      const v=.73+.27*(p.getY(i)+.5);
      rgb.set([tone.r*v,tone.g*v,tone.b*v],i*3);
    }
    shape.setAttribute('color',new Float32BufferAttribute(rgb,3));
    pieces.push(shape);
  }
  part(0,-.086,0,.918,.828,.918,'#5f4229');
  for (const s of [-1,1]) {
    part(s*.477,0,0,.046,1,1,'#aa9c84');
    part(0,0,s*.477,.908,1,.046,'#a5967f');
  }
  for (let i=0;i<52;i++) part((random()-.5)*.848,.334,(random()-.5)*.85,
    .014+.018*random(),.024+.046*random(),.016+.018*random(),i%2 ? '#986841' : '#4b361b',random()*3.);
  const result=mergeBufferGeometries(pieces,false)!;
  for (const piece of pieces) piece.dispose();
  result.computeBoundingSphere();
  return result;
}

export const accessShape = /* glsl */`
      #ifdef USE_INSTANCING
        float phase = dot(instanceMatrix[3].xz,vec2(3.37,1.34));
        float y = max(0.,position.y);
        transformed.xz += sin(vec2(y*1.9,y*2.11)+phase+vec2(0.,1.31)) * (.022*y);
        transformed.xz *= 1.+sin(phase*4.28+position.y*2.9)*.065;
        #if defined(USE_COLOR) && !defined(DEPTH_PASS)
          vColor.rgb *= .99+.12*sin(phase*1.79)+.21*vInternalFoliage;
        #endif
      #endif
      #include <project_vertex>`;

// The two access batches use different authored rotations and scales. Keep
// their 2.82-unit envelopes. Branches grow from points on the same tapered
// centreline, including the low forks along Avenida Benvenuto de Conti.
export function accessTree(atlas:Texture, bark:Texture, internal:boolean) {
  const parts:BufferGeometry[] = [];
  const random = pilotRandom(internal ? 28763 : 44229);
  const up = new Vector3(0,1,0);
  function add(g:BufferGeometry,tone:string,leaf=false) {
    const count = g.attributes.position.count;
    const color = new Color(tone);
    const bytes = new Float32Array(count*3);
    for (let i=0;i<count;i++) color.toArray(bytes,3*i);
    g.setAttribute('color',new Float32BufferAttribute(bytes,3));
    g.setAttribute('internalFoliage',new Float32BufferAttribute(new Float32Array(count).fill(+leaf),1));
    parts.push(g);
  }
  const spine=(h:number)=>new Vector3(.036*Math.sin(h*3)-.013*h,h,.029*Math.sin(h*4.2));
  function stem(a:Vector3,b:Vector3,r:number,end:number,main=false) {
    const axis=b.clone().sub(a);
    const length=axis.length();
    const pipe=new CylinderGeometry(1,1,1,main?16:6,main?18:2,true);
    const rotation=new Quaternion().setFromUnitVectors(up,axis.normalize());
    const p=pipe.attributes.position, uv=pipe.attributes.uv;
    const radial=new Vector3(), side=new Vector3();
    const kink=(random()-.5)*.027;
    for(let i=0;i<p.count;i++) {
      const t=p.getY(i)+.5;
      const angle=uv.getX(i)*Math.PI*2;
      const foot=main ? Math.pow(1-t,28)*(.47+.32*Math.sin(angle*5)) : 0;
      const width=(r*(1-t)+end*t)*(1+foot+.079*Math.sin(angle*4+t*1.55)+.042*Math.sin(angle*9-t*2));
      radial.set(p.getX(i),0,p.getZ(i)).multiplyScalar(width).applyQuaternion(rotation);
      if(main) side.copy(spine(t*length));
      else {
        side.copy(a).lerp(b,t);
        side.y+=kink*4*t*(1-t);
      }
      radial.add(side);
      p.setXYZ(i,radial.x,radial.y,radial.z);
      uv.setXY(i,uv.getX(i)*Math.max(1,Math.round(2*Math.PI*r/.15)),length*t/.15);
    }
    pipe.computeVertexNormals();
    add(pipe.toNonIndexed(),main?'#77634c':'#654e39');
    pipe.dispose();
  }
  function spray(at:Vector3,theta:number,size:number,tone:string) {
    const leaves=createInternalLeafLobe(26,1.2);
    leaves.scale(size*.94,size*(.74+.34*random()),size*.93).rotateY(theta).translate(at.x,at.y,at.z);
    add(leaves,tone,true);
  }
  const az0=internal ? .74 : 2.15;
  stem(new Vector3(),new Vector3(0,2.63,0),internal?.084:.089,.018,true);
  for(let i=0;i<13;i++) {
    const az=az0+i*2.39996+random()*.44;
    const reach=(.32+.077*random())*(1.-.82*Math.pow(i/12,2));
    const top=new Vector3(Math.cos(az)*reach,1.23+i*.113+random()*.052,Math.sin(az)*reach);
    const fork=spine(.76+i*.095+.23*random());
    const bend=fork.clone().lerp(top,.6);
    bend.y-=.072;
    stem(fork,bend,.036-.0009*i,.022);
    stem(bend,top,.023,.009);
    const shade=i<4?'#597940':i%2?'#76954b':'#8ca051';
    spray(top,az,.219+.039*random(),shade);
    for(const sign of [-1,1]) {
      const side=az+sign*(.6+random()*.9);
      const tip=bend.clone().lerp(top,.31+random()*.34);
      tip.x+=.119*Math.cos(side);
      tip.z+=.119*Math.sin(side);
      tip.y+=.073+random()*.058;
      stem(bend,tip,.014,.004);
      spray(tip,side,.182+.061*random(),sign<0?'#617a42':shade);
    }
  }
  const geometry=mergeBufferGeometries(parts,false)!;
  parts.forEach(p=>p.dispose());
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material=createInternalAmbientMaterial(atlas);
  const base=material.onBeforeCompile;
  material.name='AccessTree';
  material.customProgramCacheKey=()=>'ultra-access-tree-3';
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);
    shader.uniforms.barkSample={value:bark};
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',accessShape);
    shader.fragmentShader='uniform sampler2D barkSample;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      if(vInternalFoliage<.5){
        vec2 range=vec2(496./2048.,496./1024.);
        vec2 mark=vec2(1544./2048.,8./1024.)+fract(vMapUv)*range;
        vec2 dx=dFdx(vMapUv)*range, dy=dFdy(vMapUv)*range;
        vec3 reflectance=textureGrad(barkSample,mark,dx,dy).rgb;
        diffuseColor.rgb*=.36+.64*clamp(reflectance/vec3(.127,.104,.061),.29,2.1);
      }`);
  };
  return { geometry,material };
}

// Two cylinder families share their registered axis, end discs and radius.
// Add mid-stem taper and a subtle helical bark profile between the joints.
export function timber(source:CylinderGeometry,branch:boolean) {
  const {radiusTop,radiusBottom,height} = source.parameters;
  const geometry = new CylinderGeometry(radiusTop,radiusBottom,height,branch?8:13,branch?4:10);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i), h=y+.5, x=p.getX(i), z=p.getZ(i);
    const a=Math.atan2(z,x);
    const wave = Math.sin(h*Math.PI);
    const flare = branch ? 0 : .14*Math.pow(1-h,5)*(.65+.35*Math.sin(a*4));
    const grain = .04*Math.sin(a*5-h*2.7)+.036*Math.sin(h*9+a*2)+.031*Math.cos(a*7+h);
    // Taper above the last fork so a flat cut is not exposed between
    // the two branches. The leader in grove.ts meets this narrower collar.
    const tip = !branch && radiusTop>.5 ? Math.max(0,(h-.71)/.29) : 0;
    const k = (1 + flare + wave*grain)*(1-.68*tip*tip);
    p.setXYZ(i,x*k+wave*(.152-.21*h),y,z*k+.077*wave*Math.sin(h*7.2));
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
