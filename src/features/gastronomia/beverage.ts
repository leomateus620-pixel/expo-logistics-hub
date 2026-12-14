import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { ReportSection } from './shared';

export const beverageTypes = {
  agua: 'Água', refrigerante: 'Refrigerante', energetico: 'Energético', suco: 'Suco',
  cerveja: 'Cerveja', chope: 'Chope', outra: 'Outra bebida',
} as const;
export type BeverageType = keyof typeof beverageTypes;
export type ShippingUnit = 'fardo' | 'caixa' | 'barril' | 'unidade';
export type Unit = 'un' | 'L';
export type BeverageAction = 'destination' | 'product' | 'pack' | 'out' | 'return' | 'archive';
type Named = {id: string; name: string};
export type Destination = Named & {park_reference: string; responsible: string; archived: boolean; structure_id?: string; commission_id?: string};
export type Product = Named & {category: BeverageType; archived: boolean};
export type Pack = {id: string; product_id: string; label: string; shipping_unit: ShippingUnit; content: number; unit: Unit; archived: boolean};
export type BeverageCatalog = {destinations: Destination[]; products: Product[]; packs: Pack[]; commissions: Named[]; structures: Named[]};
export type BeverageRow = {
  day: string; destination_id: string; destination: string; product_id: string; product: string; category: BeverageType;
  shipping_unit: ShippingUnit; unit: Unit; out_packs: number; returned_packs: number; out_content: number;
  returned_content: number; known_cost: number | null; missing_cost_lines: number;
};
export type BeverageReceipt = {
  id: string; original_id: string | null; destination_id: string; destination: string; direction: 'out'|'return';
  day: string; at_time: string; dispatcher: string; recipient: string; origin: string | null; invoice: string | null;
  actor_id: string; actor_name: string; recorded_at: string;
  lines: {pack_id: string; product: string; label: string; shipping_unit: ShippingUnit; quantity: number; content: number;
    unit: Unit; unit_cost: number | null; cost_basis: string | null; cost_brl: number | null; remaining: number | null}[];
};
export const amount = (value: number) => value.toLocaleString('pt-BR', {maximumFractionDigits: 3});
export const brl = (value: number) => value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
// Quantity is integral, pack content has three decimals and basis cost four.
// Round only the extended line to cents, matching PostgreSQL numeric/round.
export function lineCostCents(quantity: number, content: number, unitCost: number, perContent: boolean) {
  const milliContent=perContent?Math.round(content*1000):1000;
  const scaledCost=Math.round(unitCost*10000);
  if(!Number.isFinite(quantity)||!Number.isFinite(milliContent)||!Number.isFinite(scaledCost)) return 0;
  const cost=BigInt(scaledCost);
  const extended=BigInt(Math.max(0,Math.trunc(quantity)))*BigInt(milliContent)*cost;
  return Number((extended+50000n)/100000n);
}
export const shortDay = (day: string) => day.split('-').reverse().join('/');
export const shipping = (n: number, unit: ShippingUnit) => amount(n)+' '+(Math.abs(n)===1 ? unit : {fardo:'fardos',caixa:'caixas',barril:'barris',unidade:'unidades'}[unit]);

async function rpc<T>(name: string, args: Record<string,unknown>): Promise<T> {
  // Generated Supabase types predate these RPCs. Centralize this boundary.
  const { data, error } = await supabase.rpc(name as never, args as never);
  if (error) {
    const message = error.code === '23505' ? 'Já existe um cadastro ou apresentação com essa identificação.' : error.message;
    throw new Error(message);
  }
  return data as T;
}
export const beverageKey = (project: string, user: string) => ['gastronomia',user,project,'bebidas'] as const;
export const beverageSave = (project: string, request: string, kind: BeverageAction, input: Record<string,unknown>) =>
  rpc<string>('gastro_beverage_save',{p_project:project,p_request:request,p_kind:kind,p_input:input});

export function useBeverageCatalog(project: string, user: string) {
  return useQuery({queryKey:[...beverageKey(project,user),'catalogo'],enabled:Boolean(project&&user),meta:{persist:false}, queryFn:async () => {
    const result: BeverageCatalog = {destinations:[],products:[],packs:[],commissions:[],structures:[]};
    const keys = Object.keys(result) as (keyof BeverageCatalog)[];
    const size = 100;
    for (let offset=0; ; offset+=size) {
      const page = await rpc<BeverageCatalog>('gastro_beverage_catalog',{p_project:project,p_offset:offset,p_limit:size});
      for (const key of keys) (result[key] as {id: string}[]).push(...page[key]);
      if (keys.every(key=>page[key].length<size)) break;
    }
    return result;
  }});
}
export async function loadBeverageReport(project: string, from?: string, to?: string) {
  const result: BeverageRow[] = [];
  const limit = 250;
  let asOf: string | null = null;
  for (let offset=0; ; offset+=limit) {
    const page: {rows:BeverageRow[];as_of:string} = await rpc<{rows:BeverageRow[];as_of:string}>('gastro_beverage_rollup',{
      p_project:project,p_from:from||null,p_to:to||null,p_offset:offset,p_limit:limit,p_as_of:asOf,
    });
    result.push(...page.rows);
    if (page.rows.length<limit) return result;
    asOf=page.as_of;
  }
}
export function useBeverageReport(project: string, from: string, to: string, user: string) {
  return useQuery({queryKey:[...beverageKey(project,user),'periodo',from,to],enabled:Boolean(project&&user),meta:{persist:false},queryFn:()=>loadBeverageReport(project,from,to)});
}
export const beverageHistory = (project: string, destination: string, from: string, to: string, offset=0) =>
  rpc<BeverageReceipt[]>('gastro_beverage_history',{p_project:project,p_destination:destination,p_from:from||null,p_to:to||null,p_offset:offset,p_limit:25});

export function beverageTotals(rows: BeverageRow[]) {
  const total = {un:0,L:0,costCents:0,known:false,missing:0,packages:{fardo:0,caixa:0,barril:0,unidade:0},destinations:new Set<string>()};
  for (const row of rows) {
    total[row.unit] += Math.round((row.out_content-row.returned_content)*1000);
    total.packages[row.shipping_unit] += row.out_packs-row.returned_packs;
    if (row.out_packs>0) total.destinations.add(row.destination_id);
    total.missing+=row.missing_cost_lines;
    if (row.known_cost!==null) {
      total.known=true;
      total.costCents+=Math.round(row.known_cost*100);
    }
  }
  return {...total,un:total.un/1000,L:total.L/1000};
}
export function beverageRanking(rows: BeverageRow[], group: 'product'|'destination'|'day', unit: Unit) {
  const buckets = new Map<string,{id:string;name:string;value:number}>();
  for (const row of rows.filter(row=>row.unit===unit)) {
    const id = group==='day' ? row.day : row[group==='product'?'product_id':'destination_id'];
    const item = buckets.get(id) ?? {id,name:row[group],value:0};
    item.value+=Math.round((row.out_content-row.returned_content)*1000);
    buckets.set(id,item);
  }
  return Array.from(buckets.values(),item=>({...item,value:item.value/1000})).sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name,'pt-BR'));
}
export function leaders(rows: BeverageRow[], category: BeverageType, unit: Unit) {
  const ranking = beverageRanking(rows.filter(r=>r.category===category),'destination',unit);
  if (!ranking.length) return 'Sem lançamentos';
  const first = ranking[0].value;
  const tied = ranking.filter(r=>r.value===first);
  return (tied.length>1?'Empate · ':'')+tied.map(item=>item.name).join(', ')+' · '+amount(first)+' '+unit;
}
export function beverageIndicators(report: BeverageRow[]) {
  const t = beverageTotals(report);
  const menu = 'distribuicao-bebidas';
  return [
    {menu,params:{indicadorBebida:'destinos'},label:'Destinos com saída',value:report.length?amount(t.destinations.size):'Sem lançamentos'},
    {menu,params:{indicadorBebida:'un'},label:'Unidades líquidas',value:report.length?amount(t.un)+' un':'Sem lançamentos'},
    {menu,params:{indicadorBebida:'L'},label:'Litros líquidos',value:report.length?amount(t.L)+' L':'Sem lançamentos'},
    {menu,params:{indicadorBebida:'custo'},label:'Custo líquido conhecido',value:t.known?brl(t.costCents/100):report.length?'A conferir':'Sem lançamentos'},
  ];
}
export function beverageSections(report: BeverageRow[]): ReportSection[] {
  const source='Entregas e retornos físicos registrados pela Gastronomia';
  const t=beverageTotals(report);
  const rankings: string[][] = [];
  const daily: string[][] = [];
  for (const unit of ['un','L'] as const) {
    for (const group of ['product','destination'] as const) {
      const ranked=beverageRanking(report,group,unit);
      let position=0;
      ranked.forEach((r,i)=>{
        const tie=i>0 && r.value===ranked[i-1].value;
        if(!tie) position=i+1;
        const tied=tie||ranked[i+1]?.value===r.value;
        rankings.push([group==='product'?'Bebida':'Destino',position+'º'+(tied?' · empate':''),r.name,amount(r.value)+' '+unit]);
      });
    }
    for(const day of Array.from(new Set(report.map(r=>r.day))).sort()) {
      for(const entry of beverageRanking(report.filter(r=>r.day===day),'product',unit)) {
        daily.push([shortDay(day),entry.name,amount(entry.value)+' '+unit]);
      }
    }
  }
  return [
    {title:'Distribuição de bebidas',source,columns:['Indicador','Período selecionado'],rows:[
      ...beverageIndicators(report).map(i=>[i.label,i.value]),
      ...(['fardo','caixa','barril','unidade'] as const).filter(key=>report.some(r=>r.shipping_unit===key))
        .map(key=>['Expedição líquida em '+key,shipping(t.packages[key],key)]),
      ['Itens sem custo informado',amount(t.missing)],
      ...(['agua','cerveja'] as const).flatMap(category=>(['un','L'] as const).map(unit=>[
        'Maior destino de '+beverageTypes[category].toLocaleLowerCase()+' em '+unit,leaders(report,category,unit),
      ])),
    ]},
    {title:'Movimentação por destino e bebida',source,columns:['Dia e destino','Bebida','Saída','Retorno','Líquido','Custo conhecido'],
      rows:report.map(r=>[shortDay(r.day)+' · '+r.destination,r.product,shipping(r.out_packs,r.shipping_unit)+' · '+amount(r.out_content)+' '+r.unit,
        shipping(r.returned_packs,r.shipping_unit)+' · '+amount(r.returned_content)+' '+r.unit,amount(r.out_content-r.returned_content)+' '+r.unit,
        r.known_cost===null?'A conferir':brl(r.known_cost)+(r.missing_cost_lines?' (parcial)':'')])},
    {title:'Ranking de distribuição líquida',source,columns:['Agrupamento','Posição','Nome','Saída menos retorno'],rows:rankings},
    {title:'Totais diários por bebida',source,columns:['Dia','Bebida','Distribuído líquido'],rows:daily},
  ];
}
export function filterBeverageRows(rows: BeverageRow[], filters: URLSearchParams) {
  const destination=filters.get('destino'), product=filters.get('bebida'), day=filters.get('diaBebida');
  return rows.filter(row=>(!destination||row.destination_id===destination)&&(!product||row.product_id===product)&&(!day||row.day===day));
}
