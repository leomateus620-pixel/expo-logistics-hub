// Browser-only QA. Reads each mounted renderer's scene, camera and materials independently.
import {_roots} from '@react-three/fiber';
import { OrthographicCamera, PerspectiveCamera, Vector2, Vector3, type Mesh } from 'three';

function rootFor(canvas:HTMLCanvasElement) {
  const root=_roots.get(canvas);
  if(!root)throw Error('Contexto da cena ainda indisponível.');
  return root.store.getState();
}
export function advanceOfficialFrame(canvas:HTMLCanvasElement) {
  const root=rootFor(canvas);
  root.advance(performance.now(),false);
  root.invalidate();
}
export function readCamera(canvas:HTMLCanvasElement){
  const {camera}=rootFor(canvas);
  if(!(camera instanceof PerspectiveCamera)&&!(camera instanceof OrthographicCamera))throw Error('Câmera não reconhecida.');
  const shape=camera instanceof PerspectiveCamera
    ? {kind:'perspective' as const,aspect:camera.aspect,fov:camera.fov}
    : {kind:'orthographic' as const,left:camera.left,right:camera.right,top:camera.top,bottom:camera.bottom};
  const direction=camera.getWorldDirection(new Vector3()).toArray();
  const corners=[[-60,-45.2727275],[60,-45.2727275],[-60,45.2727275],[60,45.2727275]].map(([x,z])=>new Vector3(x,0,z).project(camera).toArray().slice(0,2));
  return {...shape,direction,corners,position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),near:camera.near,far:camera.far,zoom:camera.zoom};
}
export function captureScene(canvas:HTMLCanvasElement,lens:ReturnType<typeof readCamera>,resolution?:[number,number]){
  const {gl,scene}=rootFor(canvas);
  const oldDpr=gl.getPixelRatio(),oldSize=gl.getSize(new Vector2());
  if(resolution){gl.setPixelRatio(1);gl.setSize(resolution[0],resolution[1],false);}
  const camera=lens.kind==='perspective'?new PerspectiveCamera(lens.fov,lens.aspect,lens.near,lens.far)
    :new OrthographicCamera(lens.left,lens.right,lens.top,lens.bottom,lens.near,lens.far);
  camera.position.fromArray(lens.position);camera.quaternion.fromArray(lens.quaternion);camera.zoom=lens.zoom;
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);gl.render(scene,camera);
  const groups:Record<string,number>={};let meshes=0;
  const materialNames=new Set<string>();
  scene.traverseVisible(object=>{
    const mesh=object as Mesh;
    if(!mesh.isMesh)return;
    meshes++;
    const names=[];
    for(let a=object;a;a=a.parent!)if(a.name)names.push(a.name);
    const tag=names.join(' ');
    for(const [category,re] of Object.entries({
      bosques:/woodland|bosque|mata[-_ ]|arb[oó]re|arvores|vegetacao|forest|tree[-_ ]/i,
      terreno:/ground|solo|terreno|campestre|pasture|pastagem|area-verde|superficies/i,
      urbano:/residencial|lateral-residential|urban|house|rua|road|passeio|postes|via-/i,
      edificios:/pavilh|pavilion|restaurante|mirante|sede|headquarters|eventos|centro-de/i,
    }))if(re.test(tag))groups[category]=(groups[category]||0)+1;
    for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])if(material.name)materialNames.add(material.name);
  });
  const lights:{name:string;intensity:number;color:number}[]=[];
  scene.traverseVisible((o:any)=>{if(o.isLight)lights.push({name:o.type,intensity:o.intensity,color:o.color.getHex()});});
  const output={png:gl.domElement.toDataURL('image/png'),groups,meshes,lights,tone:gl.toneMapping,exposure:gl.toneMappingExposure,materialNames:[...materialNames].sort(),drawCalls:gl.info.render.calls,triangles:gl.info.render.triangles};
  if(resolution){gl.setPixelRatio(oldDpr);gl.setSize(oldSize.x,oldSize.y,false);}
  return output;
}
