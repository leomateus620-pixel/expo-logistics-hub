import { createContext, useContext, useId, type ReactNode } from 'react';
import { ChevronRight, ClipboardList } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { commissionBalance, commissionJournal, dateBR, inPeriod, money, number, timestamp, unknownQuantity, type Category, type EnergyCoverage, type FinEvent, type FinanceReport, type PointTotal, type Version } from './finance';

export const originMetrics = [
  'forecast','issue','return','used','identified','difference','usedValue','measured','informed','calculated','charged','exempt',
  'pendingEnergy','credit','payable','receivable','unidentified','pendingClose','meter','consumption','balance','approvedBalance',
] as const;
export type OriginMetric = typeof originMetrics[number];
export type SourceScope = {unit?:string;lot?:string;operator?:string;category?:Category};
export type Selection = SourceScope & {metric:OriginMetric;title:string;value:string};
export const FinanceOriginTrigger = createContext<(metric:OriginMetric,title:string,value:string)=>void>(()=>{});
export function FinanceStat({label,value,metric}:{label:string;value:string;metric:OriginMetric}) {
  const open=useContext(FinanceOriginTrigger);
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt>
    <dd><button type="button" aria-label={'Ver lançamentos · '+label+' · '+value} aria-haspopup="dialog" className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-md text-left font-semibold tabular-nums hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" onClick={()=>open(metric,label,value)}>
      <span className="break-words">{value}</span><ChevronRight aria-hidden size={14} className="shrink-0 text-muted-foreground"/></button></dd></div>;
}

type Point = {p:{id:string;name:string;structure_name:string;operator_id?:string|null;operator_name?:string|null}; total?:PointTotal;
  history:FinEvent[];readings:FinEvent[];versions:Version[]};
type Result = {id:string;title:string;detail?:string;events:FinEvent[];coverage?:EnergyCoverage[]};
const unitMetrics: readonly OriginMetric[]=['forecast','issue','return','used','identified','difference','usedValue'];

export function financeOrigins(selection:Selection,report:FinanceReport,points:Point[],units:{c:{id:string;name:string}}[],category?:Category):Result[]{
  const {metric}=selection;
  if(unitMetrics.includes(metric)) {
    return units.filter(({c})=>!selection.unit||selection.unit===c.id).flatMap(({c})=>{
      const b=commissionBalance(report,c.id,category);
      const issues=new Set(report.events.filter(e=>e.kind==='issue'&&e.commission_id===c.id&&!e.superseded&&inPeriod(report,e)).map(e=>e.id));
      const events=commissionJournal(report,c.id,category).filter(e=>!e.superseded).flatMap(e=>{
        if(e.kind==='receipt'||e.kind==='allocate'){
          if(metric!=='identified'&&metric!=='difference')return [];
          const items=e.items.filter(i=>Boolean(i.issue_id&&issues.has(i.issue_id)));
          return items.length?[{...e,items}]:[];
        }
        if(e.commission_id!==c.id||!inPeriod(report,e))return [];
        if(['used','difference','usedValue'].includes(metric))return ['issue','return'].includes(e.kind)?[e]:[];
        return metric===e.kind?[e]:[];
      });
      if(!selection.unit&&!events.length)return [];
      const detail=metric==='difference'?number(b.issued)+' entregues − '+number(b.returned)+' devolvidos − '+number(b.identified)+' identificados = '+number(b.difference)+' vales a conciliar':
        metric==='used'||metric==='usedValue'?number(b.issued)+' entregues − '+number(b.returned)+' devolvidos = '+number(b.used)+' utilizados':undefined;
      return [{id:c.id,title:c.name,detail,events}];
    });
  }
  return points.filter(({p})=>!selection.lot||(p.id===selection.lot&&(p.operator_id||'')===(selection.operator||''))).flatMap(({p,total,history,readings,versions})=>{
    const active=history.filter(e=>!e.superseded),bills=readings.filter(e=>!e.superseded&&e.energy),coverage=total?.coverage??[];
    let events:FinEvent[]=[];let detail:string|undefined;let includeCoverage=false;
    switch(metric){
      case 'meter': events=bills.slice(-1);includeCoverage=!events.length;break;
      case 'measured':events=bills.filter(e=>['exchange','measured'].includes(e.energy!.mode));break;
      case 'informed':events=bills.filter(e=>e.energy!.mode==='informed');break;
      case 'consumption':events=bills;break;
      case 'calculated':events=bills.filter(e=>e.energy!.calculated_cents!=null);break;
      case 'charged':
        events=bills.filter(e=>e.energy!.verification==='approved'&&e.energy!.charged_cents!=null);
        if(selection.lot&&coverage.length&&!events.length){includeCoverage=true;detail='Cobertura aprovada com contabilização em outro período.';}
        break;
      case 'exempt':events=bills.filter(e=>e.energy!.mode==='exempt'&&e.energy!.verification==='approved');break;
      case 'pendingEnergy':
        if(total?.energy_ready)return [];
        events=bills.filter(e=>e.energy!.verification!=='approved');
        detail=total?.pending_days?.length?'Consumo aguardando medição em '+total.pending_days.map(dateBR).join(', '):
          events.length?'Aprovação da energia pendente.':'Leitura ou vínculo de operador pendente.';
        break;
      case 'pendingClose':
        if(!total||['close','pay'].includes(versions[0]?.state))return [];
        events=active.filter(e=>['receipt','energy','review','reopen'].includes(e.kind));
        detail='Fechamento pendente';break;
      case 'credit':
        events=active.filter(e=>e.kind==='receipt').flatMap(e=>{
          const items=e.items.filter(i=>!selection.category||i.category===selection.category);
          return items.length?[{...e,items}]:[];
        });break;
      case 'unidentified':
        events=active.filter(e=>e.kind==='receipt').flatMap(e=>{
          const items=e.items.filter(i=>unknownQuantity(report,e,i)>0);
          return items.length?[{...e,items}]:[];
        });break;
      case 'payable':case 'receivable':case 'approvedBalance':case 'balance': {
        const approvedOnly=metric!=='balance';
        if(approvedOnly&&(!total||(!total.energy_ready&&!total.energy_partial)||metric==='payable'&&total.approved_balance<=0||metric==='receivable'&&total.approved_balance>=0))return [];
        includeCoverage=true;
        events=active.filter(e=>(e.kind==='energy'&&e.energy?.verification==='approved')||
          (e.kind==='receipt'&&(!approvedOnly||!total?.pending_days.includes(e.consumption_day??e.day))));
        if(total){
          const balance=approvedOnly?total.approved_balance:total.balance;
          detail=money(balance+total.charged)+' em vales − '+money(total.charged)+' de energia = '+money(balance);
          if(total.pending_days.length)detail+=' · Energia pendente em '+total.pending_days.map(dateBR).join(', ');
        }
        break;
      }
    }
    if(!events.length&&!detail&&!selection.lot)return [];
    return [{id:p.id+'/'+(p.operator_id||''),title:[p.structure_name,p.name,p.operator_name||'Operador a vincular'].join(' · '),detail,events,coverage:includeCoverage?coverage:[]}];
  });
}
export function FinanceOriginsDialog({selection,results,period,close,returnFocus,journal}:{selection:Selection;results:Result[];period:string;close:()=>void;returnFocus:()=>void;journal:(events:FinEvent[])=>ReactNode}) {
  const id=useId();
  return <Sheet open onOpenChange={open=>{if(!open)close();}}>
    <SheetContent aria-describedby={id} className="gastro-sheet z-[120] h-[100dvh] w-full overflow-y-auto sm:max-w-xl" overlayClassName="z-[119]" onCloseAutoFocus={e=>{e.preventDefault();returnFocus();}}>
      <SheetHeader className="pr-10 text-left"><SheetTitle className="flex items-center gap-2"><ClipboardList size={20}/>{selection.title}</SheetTitle><SheetDescription id={id}>{selection.value} · {period}</SheetDescription></SheetHeader>
      {!results.length&&<p className="mt-4 text-sm">Sem lançamentos que componham este indicador no período.</p>}
      {results.map(r=><section key={r.id} className="mt-4 grid gap-2 rounded-xl border bg-card p-3">
        <h3 className="break-words font-semibold">{r.title}</h3>{r.detail&&<p className="text-sm">{r.detail}</p>}
        {r.events.length?journal(r.events):!r.coverage?.length&&<p className="text-sm text-muted-foreground">Sem lançamentos para este valor.</p>}
        {r.coverage?.map(b=><p key={b.id} className="rounded-md bg-muted p-2 text-sm">Energia de {dateBR(b.starts_on)} a {dateBR(b.ends_on)} · {money(b.charged_cents)} contabilizados em {dateBR(b.accounted_on)}.
          {' '}Registrado por {b.actor_name} em {timestamp(b.recorded_at)} · lote {b.id}</p>)}
      </section>)}
    </SheetContent>
  </Sheet>;
}
