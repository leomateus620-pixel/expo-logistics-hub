import { supabase } from '@/integrations/supabase/client';
import type { ReportSection } from './shared';

export const categories = { refeicao: 'Refeição', agua: 'Água/refrigerante', chope: 'Chope/cerveja', lanche: 'Lanche' } as const;
export type Category = keyof typeof categories;
export const categoryKeys = Object.keys(categories) as Category[];
export const unitLabel=(type:string)=>({comissao:'Comissão',assessoria:'Assessoria',conselho:'Conselho'})[type]??type;
export const movements = {
  forecast: 'Previsão', issue: 'Entrega', return: 'Devolução de não usados', receipt: 'Recebimento no ponto',
  allocate: 'Conciliação de origem', energy: 'Medição de energia', tariff: 'Tarifa',
  review: 'Conferido', close: 'Fechado', reopen: 'Reaberto', pay: 'Liquidado', reverse: 'Estorno',
};
export type Movement = keyof typeof movements;
export type FinanceArea = 'consumo' | 'energia' | 'gastos-por-ponto';
export type Person = { id: string; name: string; role: string };
export type Commission = { id: string; name: string; type: string; people: Person[] };
export type VoucherItem = { category: Category; quantity: number; fair_cents: number | null; participant_cents: number | null; issue_id: string | null; nominal: Record<string,number> };
export type EnergyRecord = {
  starts_on: string; ends_on: string; mode: 'measured'|'informed'|'exempt'|'exchange';
  exchange?:{exchanged_on:string;outgoing_meter:string;incoming_meter:string;outgoing_initial:number;outgoing_final:number;incoming_initial:number;incoming_final:number;exchanged_by:string}; verification: 'approved'|'pending';
  initial_kwh: number|null; final_kwh: number|null; meter: string|null; initial_reader:string|null; final_reader:string|null;
  amperes: number|null; connection: string|null; kwh: number|null; rate: number|null; calculated_cents: number|null; charged_cents: number|null;
};
export type FinEvent = {
  id:string; kind:Movement; day:string; consumption_day:string|null; recorded_at:string; actor_id:string; actor_name:string;
  commission_id:string|null; person_id:string|null; lot_id:string|null; operator_id:string|null; point_name:string|null;
  operator_name:string|null; structure_name:string|null; responsible:string|null; note:string|null; shift:string|null;
  source_id:string|null; superseded:boolean; items:VoucherItem[]; energy:EnergyRecord|null;
};
export type EnergyCoverage = {
  id:string; starts_on:string; ends_on:string; accounted_on:string; actor_id:string; actor_name:string;
  recorded_at:string; kwh:number|null; mode:EnergyRecord['mode']; charged_cents:number;
};
type CoveredPoint = {point_name:string;operator_name:string;coverage?:EnergyCoverage[]};
export type PointTotal = CoveredPoint & {lot_id:string;operator_id:string;point_name:string;structure_name:string;operator_name:string;credit:number;charged:number;balance:number;approved_balance:number;pending_days:string[];energy_partial:boolean;energy_ready:boolean};
export type Version = {event_id:string; lot_id:string; operator_id:string; day:string; version:number; state:'review'|'close'|'reopen'|'pay'; actor:string; recorded_at:string;note:string|null;reference:string|null;paid_on:string|null};
export type Statement = CoveredPoint & {point_name:string;structure_name:string;operator_name:string;day:string;actor:string;credit:number;charged:number;balance:number;energy_ready:boolean;events:FinEvent[]};
export type Tariff = {category:Category|'energia'; valid_from:string; fair_rate:number; participant_rate:number;event_id:string};
export type FinanceReport = {commissions:Commission[];points:PointTotal[];events:FinEvent[];tariffs:Tariff[];versions:Version[];totals?:{payable:number;receivable:number};from:string;to:string};

const client = supabase as unknown as {
  rpc<T>(name:string, params:Record<string, unknown>):Promise<{data:T;status?:number;error:{message:string;code:string}|null}>;
  from(name:'gastro_fin_statements'):{select(cols:string):{eq(col:string,id:string):{eq(col:string,id:string):{single():Promise<{data:{statement:Statement}|null;error:{message:string}|null}>}}}};
};
export async function financeReport(projectId:string, from:string,to:string): Promise<FinanceReport> {
  type Header=Omit<FinanceReport,'from'|'to'|'events'>;
  type Page={header:Header|null;cut:number;next:number;more:boolean;events:FinEvent[]};
  let after=0,cut:number|null=null,header:Header|null=null;
  const events:FinEvent[]=[];
  for (;;) {
    const {data,error}:{data:Page;error:{message:string;code:string}|null}=await client.rpc<Page>('gastro_finance_page',{p_project:projectId,p_from:from,p_to:to,p_after:after,p_cut:cut,p_limit:120});
    if(error)throw Error(error.message);
    if(cut!==null && data.cut!==cut)throw Error('O corte da consulta mudou. Consulte o período novamente.');
    header??=data.header;cut=data.cut;events.push(...data.events);
    if(!data.more)break;
    if(data.next<=after)throw Error('Não foi possível continuar a consulta dos lançamentos.');
    after=data.next;
  }
  if(!header)throw Error('Resumo financeiro indisponível.');
  return {...header,events,from,to};
}
export async function saveFinance(projectId:string, requestId:string, body:Record<string, unknown>) {
  const {data,error,status}=await client.rpc<string>(body.kind==='energy' && (body.energy as {mode?:string})?.mode==='exchange'?'gastro_fin_exchange_meter':'gastro_fin_save',{p_project:projectId,p_request:requestId,p_body:body});
  if(error) {
    const code=error.code || '';
    const sqlRejection=/^(?:[0-9]{2}|P0)[A-Z0-9]{3}$/.test(code) && !code.startsWith('08');
    const apiRejection=code.startsWith('PGRST') && status!=null && status>=400 && status<500;
    throw Object.assign(Error(error.message),{code,definitive:sqlRejection || apiRejection});
  }
  if(!data)throw Error('O servidor ainda não confirmou o lançamento.');
  return data;
}
export async function readStatement(projectId:string,id:string) {
  const {data,error}=await client.from('gastro_fin_statements').select('statement').eq('project_id',projectId).eq('event_id',id).single();
  if(error || !data) throw Error(error?.message || 'Demonstrativo indisponível.');
  return data.statement;
}
export const money=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
export const number=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:5});
export const dateBR=(day:string)=>day.split('-').reverse().join('/');
export const timestamp=(s:string)=>new Date(s).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
export function tariffAt(report:FinanceReport,category:Tariff['category'],day:string) {
  return report.tariffs.filter(t=>t.category===category && t.valid_from<=day).sort((a,b)=>b.valid_from.localeCompare(a.valid_from))[0];
}
export function inPeriod(report:FinanceReport,e:FinEvent) { return e.day>=report.from && e.day<=report.to; }
export function issueRemaining(report:FinanceReport,id:string,category:Category) {
  const source=report.events.find(e=>e.id===id && e.kind==='issue' && !e.superseded)?.items.find(i=>i.category===category);
  return (source?.quantity ?? 0)-report.events.filter(e=>!e.superseded).flatMap(e=>e.items).reduce((sum,i)=>sum+(i.issue_id===id && i.category===category?i.quantity:0),0);
}
export function unknownQuantity(report:FinanceReport,e:FinEvent,item:VoucherItem) {
  if(e.kind!=='receipt'||e.superseded||item.issue_id) return 0;
  return item.quantity-report.events.filter(a=>a.kind==='allocate'&&!a.superseded&&a.source_id===e.id)
    .flatMap(a=>a.items).reduce((sum,i)=>sum+(i.category===item.category?i.quantity:0),0);
}
export function commissionJournal(report:FinanceReport,unit:string,category?:Category):FinEvent[] {
  const issues=new Set(report.events.filter(e=>e.kind==='issue' && e.commission_id===unit && inPeriod(report,e)).map(e=>e.id));
  return report.events.flatMap(e=>{
    const own=e.commission_id===unit&&inPeriod(report,e);
    const selected=e.items.filter(i=>(!category||i.category===category) && (own||i.issue_id&&issues.has(i.issue_id)));
    return selected.length||own&&!category?[{...e,items:selected}]:[];
  });
}
export function commissionBalance(report:FinanceReport,id:string,category?:Category,day?:string) {
  const selected=report.events.filter(e=>!e.superseded && e.commission_id===id && inPeriod(report,e) && (!day||e.day===day));
  const total=(kind:Movement)=>selected.filter(e=>e.kind===kind).flatMap(e=>e.items).reduce((s,i)=>s+(!category||i.category===category?i.quantity:0),0);
  const issued=total('issue'), returned=total('return'), forecast=total('forecast');
  const ids=new Set(selected.filter(e=>e.kind==='issue').map(e=>e.id));
  const lines=report.events.filter(e=>!e.superseded && (e.kind==='receipt'||e.kind==='allocate')).flatMap(e=>e.items)
    .filter(i=>i.issue_id && ids.has(i.issue_id) && (!category||i.category===category));
  const identified=lines.reduce((s,i)=>s+i.quantity,0);
  let value:number|null=0;
  for(const e of selected.filter(e=>['issue','return'].includes(e.kind))) for(const i of e.items) {
    if(category && i.category!==category) continue;
    const rate = (e.kind==='return'?report.events.find(x=>x.id===e.source_id)?.items.find(x=>x.category===i.category):i)?.fair_cents;
    if(rate==null) value=null;
    else if(value!=null) value+=(e.kind==='return'?-1:1)*i.quantity*rate;
  }
  return {issued,returned,forecast,used:issued-returned,identified,difference:issued-returned-identified,value};
}
export function filterFinance(report:FinanceReport, menu:FinanceArea, filters:URLSearchParams, catalog:{id:string;food_type?:string|null}[] = []):FinanceReport {
  const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const query=normalize(filters.get('q')??''), unit=filters.get('comissao'),point=filters.get('ponto'),supplier=filters.get('fornecedor'),state=filters.get('filtro');
  const category=categoryKeys.find(k=>k===filters.get('tipo'));
  const commissions=menu!=='consumo'?report.commissions:report.commissions.filter(c=>(!unit||c.id===unit)&&normalize(c.name).includes(query)&&
    (state!=='utilizados'||commissionBalance(report,c.id,category).used>0));
  const points=menu==='consumo'?report.points:report.points.filter(p=>{
    if((point&&point!==p.lot_id)||(supplier&&supplier!==p.operator_id))return false;
    const food=catalog.find(c=>c.id===p.lot_id)?.food_type;
    if(!normalize([p.point_name,p.structure_name,p.operator_name,food].join(' ')).includes(query))return false;
    const history=report.events.filter(e=>inPeriod(report,e)&&!e.superseded&&e.lot_id===p.lot_id&&e.operator_id===p.operator_id);
    if(state==='medida')return history.some(e=>['measured','exchange'].includes(e.energy?.mode??''));
    if(state==='cobrada')return Boolean(p.coverage?.length)||history.some(e=>e.energy?.verification==='approved');
    if(state==='pendente')return !p.energy_ready;
    if(state==='recebimentos')return history.some(e=>e.kind==='receipt');
    if(state==='pagar')return (p.energy_partial||p.energy_ready)&&p.approved_balance>0;
    if(state==='receber')return (p.energy_partial||p.energy_ready)&&p.approved_balance<0;
    return true;
  });
  const unitIds=new Set(commissions.map(c=>c.id)),pointKeys=new Set(points.map(p=>p.lot_id+'/'+p.operator_id));
  const events=report.events.filter(e=>menu==='consumo'?(!e.commission_id||unitIds.has(e.commission_id)):(!e.lot_id||pointKeys.has(e.lot_id+'/'+e.operator_id)));
  return {...report,commissions,points,events,totals:undefined};
}

export function financeIndicators(report:FinanceReport) {
  const units=report.commissions.map(c=>commissionBalance(report,c.id));
  const sum=(values:number[])=>values.reduce((s,v)=>s+v,0);
  const period=report.events.filter(e=>inPeriod(report,e)&&!e.superseded);
  const energies=period.filter(e=>e.energy);
  const receipts=period.some(e=>e.kind==='receipt');
  const ready=report.points.filter(p=>p.energy_ready||p.energy_partial);
  const payable=(value:number)=>ready.length?money(value):report.points.length?'Em apuração':'Sem lançamentos';
  return [
    {label:'Vales utilizados apurados',value:period.some(e=>e.kind==='issue'||e.kind==='return')?number(sum(units.map(c=>c.used)))+' vales':'Sem lançamentos',menu:'consumo',params:{filtro:'utilizados'}},
    {label:'Crédito de vales conferidos',value:receipts?money(sum(report.points.map(p=>p.credit))):'Sem lançamentos',menu:'gastos-por-ponto',params:{filtro:'recebimentos'}},
    {label:'Energia deduzida',value:ready.length||energies.some(e=>e.energy!.verification==='approved')?money(sum(report.points.map(p=>p.charged))):report.points.length?'A conferir':'Sem lançamentos',menu:'energia',params:{filtro:'cobrada'}},
    {label:'Fenasoja a pagar',value:payable(report.totals?.payable??sum(ready.map(p=>Math.max(0,p.approved_balance)))),menu:'gastos-por-ponto',params:{filtro:'pagar'}},
    {label:'Fenasoja a receber',value:payable(report.totals?.receivable??sum(ready.map(p=>Math.max(0,-p.approved_balance)))),menu:'gastos-por-ponto',params:{filtro:'receber'}},
    {label:'Consumo medido',value:energies.some(e=>['measured','exchange'].includes(e.energy!.mode)&&e.energy!.kwh!=null)?number(sum(energies.filter(e=>['measured','exchange'].includes(e.energy!.mode)).map(e=>e.energy!.kwh??0)))+' kWh':energies.length?'A conferir':'Sem lançamentos',menu:'energia',params:{filtro:'medida'}},
  ];
}
export function eventRows(events:FinEvent[], report?:FinanceReport):string[][] {
  return events.flatMap(e=>{
    const state=e.superseded?' · substituído/estornado':'';
    const common=[dateBR(e.day),movements[e.kind]+state,e.point_name??report?.commissions.find(c=>c.id===e.commission_id)?.name??'Edição',e.actor_name,timestamp(e.recorded_at)];
    const source=e.source_id?' · origem '+e.source_id.slice(0,8):'';
    if(e.energy) {
      const k=e.energy;
      const change=k.exchange;
      const register=change?'Troca de '+change.outgoing_meter+' ('+number(change.outgoing_initial)+' → '+number(change.outgoing_final)+' kWh) para '+change.incoming_meter+' ('+number(change.incoming_initial)+' → '+number(change.incoming_final)+' kWh) em '+dateBR(change.exchanged_on)+' · '+change.exchanged_by:'';
      return [[...common,`${dateBR(k.starts_on)} a ${dateBR(k.ends_on)} · ${k.kwh==null?'A medir':number(k.kwh)+' kWh'} · ${k.mode==='exempt'?'Isento':k.verification==='approved'?'Aprovada':'A conferir'} · ${k.charged_cents==null?'A definir':money(k.charged_cents)}`,[e.note,register].filter(Boolean).join(' · ')||'—']];
    }
    if(!e.items.length) return [[...common,e.note??'—',source||'—']];
    return e.items.map(i=>{
      const origin=i.issue_id?'Lote '+i.issue_id.slice(0,8):e.kind==='receipt'?'Origem não identificada':'';
      const credit=i.fair_cents==null?'Valor a definir':money(i.fair_cents)+' por vale · '+money(i.fair_cents*i.quantity);
      return [...common,`${categories[i.category]} · ${number(i.quantity)} vales · ${credit}`,[e.responsible,e.note,origin,source].filter(Boolean).join(' · ')||'—'];
    });
  });
}
const historyColumns=['Dia','Operação','Ponto ou comissão','Registrado por','Data real','Memória de cálculo','Responsável e origem'];
function coverageSections(points:CoveredPoint[]):ReportSection[] {
  const rows=points.flatMap(point=>(point.coverage??[]).map(bill=>[
    point.point_name+' · '+point.operator_name,dateBR(bill.starts_on)+' a '+dateBR(bill.ends_on),dateBR(bill.accounted_on),
    bill.mode==='exempt'?'Isento · '+money(bill.charged_cents):money(bill.charged_cents),
    bill.actor_name+' · '+timestamp(bill.recorded_at),bill.id,
  ]));
  if(!rows.length) return [];
  return [{title:'Energia contabilizada fora do período',source:'Medições aprovadas que cobrem os vales deste período. A dedução consta na data de contabilização.',
    columns:['Ponto / operador','Período de consumo','Contabilização','Valor nessa data','Registrado por','Referência'],rows}];
}
export function statementSections(s:Statement,version:Version):ReportSection[] {
  return [
    {title:s.point_name+' · '+s.operator_name,source:s.structure_name+' · versão '+version.version+' · '+movements[version.state]+' · '+s.actor,
      columns:['Crédito bruto','Energia deduzida','Saldo do ponto'],rows:[[money(s.credit),money(s.charged),money(s.balance)]]},
    {title:'Origem dos valores',source:'Movimentos preservados na emissão de '+timestamp(version.recorded_at),columns:historyColumns,rows:eventRows(s.events)},
    ...coverageSections([s]),
  ];
}
export function financeSections(report:FinanceReport,menu?:string,pointId?:string,supplierId?:string,unitId?:string,category?:Category):ReportSection[] {
  const points=report.points.filter(p=>(!pointId||p.lot_id===pointId)&&(!supplierId||p.operator_id===supplierId));
  const events=report.events.filter(e=>inPeriod(report,e)&&(!pointId||pointId===e.lot_id)&&(!supplierId||supplierId===e.operator_id));
  const sections:ReportSection[]=[];
  if(!menu||menu==='consumo') sections.push({title:'Consumo por comissão',source:'Entregas menos devoluções de vales não usados. Identificados vinculam recebimentos às entregas.',
    columns:['Unidade','Previsão','Entregues','Devolvidos','Utilizados','Identificados','Diferença','Valor apurado'],
    rows:report.commissions.filter(c=>!unitId||c.id===unitId).map(c=>{const b=commissionBalance(report,c.id,category);return [c.name+' · '+unitLabel(c.type),...[b.forecast,b.issued,b.returned,b.used,b.identified,b.difference].map(n=>number(n)+' vales'),b.value==null?'Valor a definir':money(b.value)];})});
  if(!menu||menu==='energia') sections.push({title:'Energia por ponto',source:'Medições e cobranças pela data de contabilização.',columns:historyColumns,rows:eventRows(events.filter(e=>e.kind==='energy'))});
  if(!menu||menu==='gastos-por-ponto') {
    sections.push({title:'Acerto por ponto e operador',source:'Crédito dos vales recebidos menos a energia aprovada.',columns:['Estrutura / ponto','Operador','Crédito bruto','Energia','Saldo','Conferência'],
      rows:points.map(p=>[p.structure_name+' · '+p.point_name,p.operator_name,money(p.credit),p.energy_ready||p.charged?money(p.charged):'A conferir',p.energy_ready?money(p.balance):'Parcial '+money(p.balance),p.energy_ready?'Energia apurada':p.energy_partial?'Parcial · '+p.pending_days.map(dateBR).join(', '):'Aguardando apuração de energia'])});
    const settled=points.filter(p=>p.energy_ready||p.energy_partial);
    const pay=settled.reduce((s,p)=>s+Math.max(0,p.approved_balance),0),receive=settled.reduce((s,p)=>s+Math.max(0,-p.approved_balance),0);
    sections.push({title:'Saldos apurados',source:'Valores por ponto no período',columns:['Fenasoja a pagar','Fenasoja a receber'],rows:[settled.length?[money(pay),money(receive)]:Array(2).fill(points.length?'Em apuração':'Sem lançamentos')]});
  }
  if(menu!=='consumo') sections.push(...coverageSections(points));
  const kinds=menu==='consumo'?['issue','return','forecast']:menu==='gastos-por-ponto'?['receipt','allocate','reverse','energy']:['receipt','allocate','reverse'];
  if(menu!=='energia') {
    const journal=menu==='consumo'&&unitId?commissionJournal(report,unitId,category):
      events.filter(e=>kinds.includes(e.kind)).map(e=>({...e,items:e.items.filter(i=>!category||i.category===category)}));
    sections.push({title:'Lançamentos e responsáveis',source:'Diário da Gastronomia',columns:historyColumns,rows:eventRows(journal,report)});
  }
  return sections;
}
