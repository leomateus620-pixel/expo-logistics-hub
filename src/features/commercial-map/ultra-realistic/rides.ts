import {
  BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Quaternion, Sphere, Vector3, type BufferGeometry, type Object3D, type Scene,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { disposeInstancedMesh } from '../utils/instancedMeshDisposal';
import { ignore } from './region';

const ivory = '#eee8d5', zinc = '#abb2ad', iron = '#455461', blue = '#1b5283';
const gold = '#e8af40', red = '#af3935', rubber = '#252932', steel = '#84959c';
const both = [-1,1];
const point = (x:number,y:number,z:number) => new Vector3(x,y,z);
const up = point(0,1,0), across = point(1,0,0);
type Paint = Color | string;
type Part = { shape:'box'|'round'|'rod'; matrix:Matrix4; color:Color; anchor:Object3D };
const pigment = (mesh: Mesh): Paint => mesh.material instanceof MeshStandardMaterial ? mesh.material.color : ivory;

// Measurements below use the existing ride module, already fitted to J by
// AmusementPark. Finishes are illustrative. The legacy meshes continue to own
// every hit volume, pivot, bulb, animation and Rapier body.
function layout(root: Object3D) {
  const parts:Part[] = [];
  const hidden: Mesh[] = [];
  const motor = new Set<Object3D>();
  function at(anchor:Object3D, animated=false) {
    if (animated) motor.add(anchor);
    function put(shape:Part['shape'],p:Vector3,rotation:Quaternion,s:Vector3,tone:Paint) {
      parts.push({ shape,anchor,matrix:new Matrix4().compose(p,rotation,s),color:new Color(tone) });
    }
    function box(x:number,y:number,z:number,w:number,h:number,d:number,color:Paint,round=false) {
      put(round?'round':'box', point(x,y,z),new Quaternion(),point(w,h,d),color);
    }
    function beam(a:Vector3,b:Vector3,width:number,tone:Paint,rod=false) {
      const dir=b.clone().sub(a), length=dir.length();
      if (length<.00001) return;
      const rotation=new Quaternion().setFromUnitVectors(rod?up:across,dir.normalize());
      put(rod?'rod':'box',a.clone().lerp(b,.5),rotation,rod?point(width,length,width):point(length,width,width),tone);
    }
    function rail(a:Vector3,b:Vector3,spacing=.18,h=.14) {
      const n = Math.max(1,Math.round(a.distanceTo(b)/spacing));
      for (const y of [.031,h]) {
        const lift=point(0,y,0);
        beam(a.clone().add(lift),b.clone().add(lift),.011,y===h?ivory:zinc,true);
      }
      for (let i=0;i<=n;i++) {
        const foot=a.clone().lerp(b,i/n);
        beam(foot,foot.clone().addScaledVector(up,h),.009,steel,true);
      }
    }
    return {box,beam,rail};
  }
  const wheel = root.getObjectByName('amusement-park-ferris-wheel');
  if (wheel?.parent) {
    const {box,beam,rail}=at(wheel.parent);
    // A pair of braced trestles carries the axle to four independent shoes.
    // ParkTerrain.y starts at .035, the platform datum is .14. Recess
    // the skirting a few mm below that lower plane and meet the deck.
    box(0,-.061,0,1.9,.096,1.09,iron);
    for(const z of both) {
      for(let i=0;i<6;i++) {
        box(0,-.09+i*.028,z*(.89-.062*i),.44,.034,.067,i%2?steel:zinc);
      }
      for(const t of both) rail(point(t*.228,-.067,.917*z),point(t*.228,.067,.542*z),.194);
    }
    for (const sign of both) {
      const z=sign*.328;
      for (const s of both) {
        box(s*.79,.084,z,.194,.055,.183,steel);
        beam(point(.79*s,.105,z),point(0,1.51,z),.063,ivory);
        beam(point(.63*s,.083,z),point(.11*s,1.295,z),.021,zinc);
      }
      for (let i=0;i<4;i++) {
        const y=.24+i*.273, x=.735*(1.-y/1.56);
        beam(point(-x,y,z),point(x,y,z),.018,steel);
        beam(point(-x,y,z),point(x-.126,y+.273,z),.012,zinc);
        beam(point(x,y,z),point(-x+.126,y+.273,z),.012,zinc);
      }
      rail(point(-.934,.067,z*1.43),point(-.232,.067,z*1.43));
      rail(point(.232,.067,z*1.43),point(.934,.067,z*1.43));
    }
    beam(point(0,1.51,-.416),point(0,1.51,.416),.16,zinc,true);
    for (const node of wheel.children) if (node instanceof Mesh && !(node instanceof InstancedMesh)) hidden.push(node);
    for (const node of wheel.parent.children) if (node instanceof Mesh && node.position.y>.5) hidden.push(node);
    const cabins = wheel.children.filter(c=>c.name==='amusement-gondola');
    const rotor=at(wheel,true);
    const count=cabins.length;
    const rim=(i:number,r:number,z:number)=>point(r*Math.cos(i*Math.PI*2/count),r*Math.sin(i*Math.PI*2/count),z);
    for (let i=0;i<count;i++) {
      for (const side of both) {
        const z=.159*side;
        rotor.beam(rim(i,.107,z),rim(i,1.05,z),.019,red);
        rotor.beam(rim(i+.5,.132,z),rim(i,1.05,z),.008,ivory);
        for(let j=0;j<4;j++) {
          const a=i+j/4;
          rotor.beam(rim(a,1.05,z),rim(a+.25,1.05,z),.026,ivory);
          rotor.beam(rim(a,.96,z),rim(a+.25,.96,z),.012,zinc);
          rotor.beam(rim(a,.96,z),rim(a+.25,1.05,z),.009,gold);
        }
      }
      for (let j=0;j<4;j++) rotor.beam(rim(i+j/4,1.16,.06),rim(i+(j+1)/4,1.16,.06),.016,gold);
      rotor.beam(rim(i,1.05,.159),rim(i,1.16,.06),.016,zinc);
      rotor.beam(rim(i,1.05,-.193),rim(i,1.05,.193),.039,steel,true);
      const cabin=cabins[i], shell=at(cabin,true);
      const originals=cabin.children.filter(m=>m instanceof Mesh);
      if (!originals.length) continue;
      const color=pigment(originals[0]);
      hidden.push(...originals);
      shell.box(0,-.188,0,.295,.126,.267,color,true);
      shell.box(0,-.121,0,.301,.019,.276,ivory,true);
      shell.box(0,-.109,0,.248,.019,.235,rubber);
      shell.box(0,.042,0,.318,.028,.293,ivory,true);
      shell.box(0,.061,0,.283,.023,.263,color,true);
      for(const s of both) {
        for(const t of both) shell.beam(point(.124*s,-.129,.11*t),point(.121*s,.034,.111*t),.012,zinc,true);
        shell.beam(point(-.134,-.072,.128*s),point(.134,-.072,.128*s),.011,ivory,true);
        shell.beam(point(.136*s,-.069,-.122),point(.136*s,-.069,.122),.011,ivory,true);
        shell.box(.104*s,-.09,0,.045,.048,.202,color,true);
      }
    }
  }
  const tower = root.getObjectByName('amusement-tower');
  if (tower) {
    const {beam,box,rail}=at(tower);
    box(0,-.061,0,1.5,.096,1.2,iron);
    for(const s of both) {
      for(let i=0;i<6;i++) box((1.10-i*.061)*s,-.09+i*.028,0,.064,.034,.43,i%2?steel:zinc);
      for(const t of both) rail(point(1.135*s,-.064,t*.226),point(.747*s,.067,t*.226),.195);
    }
    for(const s of both) {
      rail(point(-.745,.066,s*.561),point(.745,.066,s*.561));
      box(.24*s,.108,0,.29,.088,.35,blue);
      beam(point(.645*s,.072,0),point(.262*s,2.55,0),.048,steel);
      beam(point(.06*s,2.75,0),point(.26*s,2.75,0),.128,iron);
      box(.24*s,2.857,0,.155,.047,.181,blue);
      for(let i=0;i<12;i++) {
        const y=.22+i*.205;
        const side=(i%2?-1:1)*.197;
        beam(point(side,y,s*.059),point(-side,y+.205,s*.059),.017,zinc);
        beam(point(-.211,y,s*.062),point(.211,y,s*.062),.013,ivory);
      }
    }
    for(const anchor of tower.children.filter(n=>n.name==='amusement-pendulum')) {
      const arm=at(anchor,true), s=Math.sign(anchor.position.z);
      for (const k of both) arm.box(.084*k,-.86,0,.021,1.64,.19,ivory);
      arm.beam(point(0,0,.08*s),point(0,0,.204*s),.247,gold,true);
      arm.beam(point(0,0,.185*s),point(0,0,.225*s),.162,red,true);
      arm.box(0,.32,.104*s,.124,.412,.022,red);
      arm.box(0,-1.845,.082*s,1.078,.046,.535,ivory);
      for (const x of [-.38,-.13,.13,.38]) {
        arm.box(x,-1.626,.177*s,.179,.199,.064,rubber,true);
        arm.box(x,-1.703,.263*s,.171,.046,.131,iron,true);
        for (const t of both) {
          const p=point(x+t*.062,-1.573,.28*s);
          arm.beam(point(x+t*.053,-1.547,.195*s),p,.019,gold,true);
          arm.beam(p,point(x+t*.06,-1.706,.265*s),.023,gold,true);
        }
      }
      for(const obj of anchor.children) {
        if (obj instanceof Mesh && !(obj instanceof InstancedMesh) && Math.abs(obj.position.z)>.2) hidden.push(obj);
      }
    }
  }
  const cars=root.getObjectByName('amusement-cars');
  if(cars) {
    const {beam,box}=at(cars);
    box(0,-.031,0,2.61,.129,1.74,iron);
    // Raised metal canopy, folded fascia and small structural bays. The
    // original floor, wall meshes, corner posts and light string stay live.
    for(const s of both) {
      box(0,.113,.903*s,2.674,.16,.036,zinc);
      box(1.333*s,.113,0,.036,.16,1.82,zinc);
      box(0,.274,.91*s,2.671,.034,.016,ivory);
      box(1.34*s,.274,0,.016,.034,1.84,ivory);
      for(let j=0;j<6;j++) {
        const z=.865*s;
        beam(point(-1.36+j*.47,.916,z),point(-1.36+j*.47,.865,z),.019,zinc);
      }
      box(0,.898,.968*s,2.81,.074,.028,blue);
      box(1.381*s,.898,0,.028,.074,1.94,blue);
      box(0,.918,.989*s,2.834,.021,.011,ivory);
      box(1.416*s,.918,0,.011,.021,1.982,ivory);
      box(0,.864,.984*s,2.82,.016,.018,gold);
      box(1.405*s,.864,0,.017,.016,1.966,gold);
      beam(point(-1.31,.784,.867*s),point(1.31,.784,.867*s),.014,steel);
      for(let i=0;i<14;i++) {
        const x=-1.3+i*2.6/14;
        beam(point(x,.784,.867*s),point(x+.093,.913,.867*s),.011,zinc);
        beam(point(x+.093,.913,.867*s),point(x+.186,.784,.867*s),.011,zinc);
      }
      for(const t of both) {
        box(1.301*s,.285,.873*t,.089,.351,.091,blue);
        box(1.301*s,.459,.873*t,.096,.023,.098,gold);
        beam(point(1.3*s,.694,.87*t),point(1.3*s,.905,.611*t),.03,ivory);

      }
    }
    for (let k=-17;k<=17;k++) box(k*.081,.988,0,.014,.012,1.952,k%5?blue:steel);
    for (let k=-4;k<=4;k++) box(k*.317,.907,0,.026,.024,1.86,steel);
    for (let k=-9;k<=9;k++) box(0,.818,k*.083,2.58,.004,.004,iron);
    cars.traverse(body=>{
      if (!(body instanceof Mesh) || body.name!=='bumper-car-hull' || !body.parent) return;
      const car=at(body,true);
      const color=pigment(body);
      hidden.push(body);
      car.box(0,-.062,0,.52,.113,.409,rubber,true);
      car.box(0,-.012,0,.498,.038,.394,zinc,true);
      car.box(0,.049,0,.481,.114,.378,color,true);
      car.box(0,.11,.084,.376,.074,.182,color,true);
      car.box(0,.154,-.028,.307,.17,.243,rubber,true);
      car.box(0,.209,-.131,.309,.174,.074,iron,true);
      car.beam(point(-.155,.08,-.147),point(-.155,.557,-.147),.012,zinc,true);
      for (const s of both) car.box(s*.14,.083,.169,.08,.042,.031,ivory,true);
    });
  }
  const gate=root.getObjectByName('amusement-entrance');
  if(gate) {
    const {box}=at(gate);
    for (const s of both) {
      box(.62*s,.039,0,.212,.189,.215,iron);
      box(.62*s,.153,0,.181,.059,.172,blue);
      box(.62*s,.779,0,.184,.081,.171,gold);
      for (const t of both) box(.62*s,.49,.087*t,.067,.511,.011,blue);
      for (const y of [.818,1.061]) box(0,y,s*.084,1.457,.028,.037,ivory);
      for (const y of [.858,1.019]) box(0,y,s*.078,1.341,.009,.014,gold);
    }
    box(0,1.091,0,1.531,.042,.234,blue);
  }
  const posts=root.getObjectByName('amusement-fence');
  if (posts instanceof InstancedMesh) {
    const {box,beam}=at(posts);
    const matrix=new Matrix4();
    let last: Vector3 | undefined;
    for(let i=0;i<posts.count;i++) {
      posts.getMatrixAt(i,matrix);
      const p=new Vector3().setFromMatrixPosition(matrix);
      box(p.x,.229,p.z,.064,.021,.064,steel);
      if (last && p.distanceTo(last)<1.15 && p.distanceTo(last)>.02) {
        for (const y of [.069,.201]) beam(p.clone().setY(y),last.clone().setY(y),.013,ivory);
        const n=Math.ceil(p.distanceTo(last)/.067);
        for (let j=1;j<n;j++) {
          const q=p.clone().lerp(last,j/n);
          box(q.x,.136,q.z,.006,.13,.006,zinc);
        }
      }
      last=p;
    }
  }
  return { parts,hidden,motor };
}

/** Only the small moving batches are re-uploaded when an existing motor
 * advances. Nothing here requests animation or imports the physics runtime. */
export function rides(scene:Scene) {
  const group = new Group();
  group.name='Parque J • ferragens e acabamento';
  group.raycast=ignore;
  const coating = new MeshStandardMaterial({ roughness:.42,metalness:.28 });
  const disabled = new MeshBasicMaterial({visible:false});
  const geometry: Record<Part['shape'],BufferGeometry> = {
    box:new BoxGeometry(), round:new RoundedBoxGeometry(1,1,1,1,.22), rod:new CylinderGeometry(.5,.5,1,8),
  };
  let root = scene.getObjectByName('amusement-park');
  const active = new Map<Mesh, Mesh['material']>();
  const seen = new Map<Object3D, Matrix4>();
  const batches: { mesh:InstancedMesh; parts:Part[]; moving:boolean }[] = [];
  const observed = new Set<Object3D>();
  const mark = () => { dirty=true; };
  let dirty = true;
  function watch(node?:Object3D) {
    if (!node || observed.has(node)) return;
    observed.add(node);
    node.addEventListener('childadded',mark);
    node.addEventListener('childremoved',mark);
  }
  function clear() {
    for (const node of observed) {
      node.removeEventListener('childadded',mark);
      node.removeEventListener('childremoved',mark);
    }
    observed.clear();
    for (const [mesh,material] of active) if (mesh.material===disabled) mesh.material=material;
    active.clear();
    seen.clear();
    batches.forEach(b=>disposeInstancedMesh(b.mesh));
    batches.length=0;
    group.clear();
  }
  const world=new Matrix4();
  function fill(mesh:InstancedMesh, pieces:Part[]) {
    for(let i=0;i<pieces.length;i++) {
      const {anchor,matrix}=pieces[i];
      mesh.setMatrixAt(i,world.multiplyMatrices(anchor.matrixWorld,matrix));
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  function rebuild() {
    clear();
    const parent = root?.parent;
    root = scene.getObjectByName('amusement-park');
    dirty = false;
    if (!root) {
      // A filtered map can legitimately have no rides. Retry on a scene
      // change or re-entry, never by traversing the park on every frame.
      watch(scene);
      if (parent?.parent) watch(parent);
      return;
    }
    watch(root);
    watch(root.getObjectByName('amusement-park-ferris-wheel'));
    watch(root.getObjectByName('amusement-cars'));
    root.updateWorldMatrix(true,true);
    const {parts,hidden,motor}=layout(root);
    for (const anchor of motor) seen.set(anchor,anchor.matrixWorld.clone());
    for (const mesh of hidden) active.set(mesh,mesh.material);
    const radius = root.matrixWorld.getMaxScaleOnAxis()*6.5;
    for(const moving of [false,true]) for(const shape of ['box','rod','round'] as const) {
      const pieces = parts.filter(p=>motor.has(p.anchor)===moving && p.shape===shape);
      if (!pieces.length) continue;
      const mesh = new InstancedMesh(geometry[shape],coating,pieces.length);
      mesh.raycast=ignore;
      mesh.castShadow=!moving;
      mesh.receiveShadow=true;
      mesh.boundingSphere=new Sphere(new Vector3().setFromMatrixPosition(root.matrixWorld),radius);
      pieces.forEach((p,i)=>mesh.setColorAt(i,p.color));
      fill(mesh,pieces);
      batches.push({mesh,parts:pieces,moving});
      group.add(mesh);
    }
  }
  rebuild();
  return {
    group,
    update(visible:boolean, rain:number) {
      if (!visible && !root) dirty=true;
      if (visible && dirty) rebuild();
      let item: Object3D | null | undefined=root;
      for (;item && item!==scene; item=item.parent) visible &&= item.visible;
      if (item!==scene) {
        dirty ||= Boolean(root);
        visible=false;
      }
      for (const [mesh,material] of active) {
        if (visible && mesh.material===material) mesh.material=disabled;
        if (!visible && mesh.material===disabled) mesh.material=material;
      }
      group.visible = visible;
      if (!visible || !root) return;
      coating.roughness=.42-rain*.17;
      let moved=false;
      for (const [anchor,last] of seen) {
        anchor.updateWorldMatrix(true,false);
        if (!last.equals(anchor.matrixWorld)) {
          last.copy(anchor.matrixWorld);
          moved=true;
        }
      }
      if (moved) for (const batch of batches) if (batch.moving) fill(batch.mesh,batch.parts);
    },
    dispose() {
      clear();
      group.removeFromParent();
      for(const item of Object.values(geometry)) item.dispose();
      coating.dispose();
      disabled.dispose();
    },
  };
}
