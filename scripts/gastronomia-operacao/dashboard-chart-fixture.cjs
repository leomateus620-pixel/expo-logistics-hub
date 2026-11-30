// In-memory browser responses for visual stress testing. No HTTP mutation or SQL write.
const { readFile }=require('node:fs/promises');
const testId=n=>'00000000-0000-4000-a000-'+String(n).padStart(12,'0');
const structures=['Alameda de especialidades regionais','Pavilhão das cooperativas e agroindústrias','Praça de alimentação do centro de eventos'];
const committees=['Recepção e acolhimento de visitantes','Montagem, manutenção e infraestrutura','Programação cultural e atividades educativas'];
const destinations=['Auditório de formação das equipes','Arena de eventos e demonstrações','Brigada e atendimento de emergência'];
const between=(day,from,to)=>day>=from&&day<=to;
const days=Array.from({length:6},(_,i)=>'2028-05-0'+(4+i));
async function useSceneSnapshot(page){
  if(!process.env.GASTRO_SCENE_SNAPSHOT)return;
  const snapshot=JSON.parse(await readFile(process.env.GASTRO_SCENE_SNAPSHOT,'utf8'));
  if(!Array.isArray(snapshot.entities)||!snapshot.entities.length)throw Error('Resposta cartográfica 3D sem estruturas.');
  await page.route('**/__gastro_review/gastro_map_scene',route=>route.fulfill({json:{data:snapshot,error:null}}));
}
async function useMapSnapshot(page){
  await useSceneSnapshot(page);
  if(!process.env.GASTRO_MAP_SNAPSHOT)return;
  const snapshot=JSON.parse(await readFile(process.env.GASTRO_MAP_SNAPSHOT,'utf8'));
  await page.route('**/__gastro_review/gastro_map_page',route=>{
    const {p_offset,p_limit}=route.request().postDataJSON();
    return route.fulfill({json:{data:{...snapshot,points:snapshot.points.slice(p_offset,p_offset+p_limit)},error:null}});
  });
}
function finances(from,to) {
  const commissions=committees.map((name,i)=>({name,id:testId(i+1),type:'comissao',people:[]}));
  const points=structures.map((structure_name,i)=>({lot_id:testId(i+11),operator_id:testId(i+21),point_name:'Ponto '+(i+1),structure_name,
    operator_name:'Operador de teste '+(i+1),credit:0,charged:0,balance:0,approved_balance:0,energy_ready:true,pending_days:[],energy_partial:false,coverage:[]}));
  const events=[];
  days.forEach((day,d)=>commissions.forEach((c,i)=>{
    if(!between(day,from,to))return;
    const base=1000+100*d+10*i;
    const quantity=[1262,813,675,943,1536,1022][d]*(i+1),returned=[13,37,25][i]*(d+1);
    const category=i===1?'lanche':'refeicao';
    const record=(kind,qty,k,props)=>({id:testId(base+k),kind,day,commission_id:c.id,superseded:false,items:[{category,quantity:qty,
      fair_cents:1650,participant_cents:0,issue_id:null,nominal:{}}],actor_name:'Operadora de validação',energy:null,...props});
    events.push(record('issue',quantity,1),record('return',returned,2,{source_id:testId(base+1)}),record('forecast',quantity+135,3));
    const p=points[i];const measured=[15.19,47.25,21.31][i]*(d+1);
    const charge=Math.round(measured*140);
    events.push({...record('energy',0,4),...p,items:[],energy:{mode:i===1?'informed':'measured',verification:'approved',kwh:measured,charged_cents:charge,calculated_cents:charge}});
    p.credit+=(quantity-returned)*1650;p.charged+=charge;p.balance=p.credit-p.charged;p.approved_balance=p.balance;
  }));
  return {events,header:{commissions,points,tariffs:[],versions:[]},cut:1,next:events.length,more:false};
}
function beverages(from,to){
  const rows=[];
  days.forEach((day,d)=>{
    if(!between(day,from,to))return;
    destinations.forEach((destination,i)=>['Água mineral','Refrigerante sem açúcar','Chope'].forEach((product,k)=>{
      const liters=k===2,factor=liters?20:k===0?12:6,qty=(d+1)*(i+1)*(k+1),back=(d+i+k)%3===1?1:0;
      rows.push({day,destination_id:testId(i+31),destination,product_id:testId(k+41),product,category:['agua','refrigerante','chope'][k],
        shipping_unit:liters?'barril':'fardo',unit:liters?'L':'un',out_packs:qty,returned_packs:back,out_content:qty*factor,returned_content:back*factor,known_cost:null,missing_cost_lines:1});
    }));
  });
  return {rows,as_of:'2028-05-10T00:00:00Z'};
}
async function visualFixtures(page){
  for(const [rpc,model] of [['gastro_finance_page',finances],['gastro_beverage_rollup',beverages]]){
    await page.route('**/__gastro_review/'+rpc,route=>{
      const {p_from,p_to}=route.request().postDataJSON();
      return route.fulfill({json:{data:model(p_from,p_to),error:null}});
    });
  }
  await page.route('**/__gastro_review/gastro_catalog',async route=>{
    const payload=await(await route.fetch()).json();
    const original=payload.data.points[0],supplier=payload.data.suppliers[0];
    const suppliers=structures.map((name,i)=>({...supplier,id:testId(i+21),name:'Empresa de teste '+(i+1),trade_name:'Cozinha de teste '+(i+1)}));
    const points=structures.flatMap((structure_name,i)=>Array.from({length:i+2},(_,j)=>({...original,id:testId(50+i*6+j),name:'Ponto '+(j+1),
      structure_name,structure_id:testId(70+i),status:j===0?'SOLD':'AVAILABLE',order_id:j===0?testId(i+100):null,
      operator_id:j===0?suppliers[i].id:null,commercial_operator_id:j===0?suppliers[i].id:null})));
    return route.fulfill({json:{...payload,data:{...payload.data,suppliers,points}}});
  });
}
async function readyMap(page) {
  await page.waitForFunction(()=>document.querySelector('[data-gastro-scene="3d"][data-state="ready"] canvas')?.isConnected,{},{timeout:30000});
}
module.exports={useMapSnapshot,useSceneSnapshot,visualFixtures,readyMap};
