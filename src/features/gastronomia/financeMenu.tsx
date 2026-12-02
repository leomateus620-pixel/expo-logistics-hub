import { useRef, useState, type ReactNode } from 'react';
import { useFinanceReport } from './useFinanceReport';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, ClipboardCheck, Clock3, Download, History, ListFilter, Plus, ReceiptText, RotateCcw, Search, Settings2, Ticket, Users, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useGastroCatalog, searchKey } from './catalog';
import { exportReport, type MenuProps, type ReportSection } from './shared';
import { periodLabel } from './period';
import { FinanceOriginsDialog, FinanceOriginTrigger, FinanceStat as Stat, financeOrigins, type OriginMetric, type Selection, type SourceScope } from './financeOrigins';
import { FinanceForm, type FormContext, type PointOption } from './financeForm';
import { categories, categoryKeys, commissionBalance, commissionJournal, dateBR, financeSections, financeIndicators, filterFinance, inPeriod, money, movements, number, readStatement, statementSections, timestamp, unitLabel, unknownQuantity, type Category, type FinEvent, type FinanceArea, type FinanceReport, type PointTotal, type Version } from './finance';

const actionNames = { entregar:'issue', devolver:'return', receber:'receipt', energia:'energy', tarifa:'tariff', previsao:'forecast' } as const;
const actionButtons = 'min-h-11 max-w-full whitespace-normal';
const card='min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 text-foreground shadow-sm';
const statusClass='inline-flex items-center gap-1.5 text-sm font-medium';
const labels:Record<string,string>={utilizados:'Com utilização',recebimentos:'Com recebimentos',cobrada:'Energia aprovada',medida:'Com medição',pagar:'Fenasoja a pagar',receber:'Fenasoja a receber',pendente:'A conferir'};
function Expand({title,children}:{title:string;children:ReactNode}) {return <details className="group/details border-t pt-1"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"><History size={16}/>{title}<ChevronDown className="ml-auto shrink-0 group-open/details:rotate-180" size={16}/></summary><div className="space-y-3 pt-1">{children}</div></details>;}
function Journal({events,report,action}:{events:FinEvent[];report:FinanceReport;action?:(ctx:FormContext)=>void}) {
 if(!events.length)return <p className="text-sm text-muted-foreground">Sem lançamentos no período.</p>;
 return <ul className="space-y-3">{events.slice().reverse().map(e=><li key={e.id} className="grid gap-1 rounded-lg border bg-background p-3 text-sm">
  <strong>{movements[e.kind]} · {dateBR(e.day)} {e.superseded?' · Substituído/estornado':''}</strong>
  <span>Registrado por {e.actor_name} em {timestamp(e.recorded_at)}</span>
  {e.responsible&&<span>{e.kind==='issue'?'Recebeu':'Entregou'} · {e.responsible}</span>}{e.shift&&<span>Turno · {e.shift==='almoco'?'Almoço':'Janta'}</span>}
  {e.consumption_day&&<span>Consumo · {dateBR(e.consumption_day)}</span>}
  {e.items.map(i=><div key={i.category}><span>{number(i.quantity)} × {categories[i.category]}{i.fair_cents!=null?' · '+money(i.fair_cents)+' por vale':''}{e.kind==='receipt'&&i.fair_cents!=null?' · '+money(i.quantity*i.fair_cents):''}</span>
   {i.issue_id&&<small className="block">Entrega {i.issue_id.slice(0,8)}</small>}{e.kind==='receipt'&&unknownQuantity(report,e,i)>0&&<small className="block">{unknownQuantity(report,e,i)} com origem não identificada</small>}
   {!!Object.keys(i.nominal).length&&<small className="block">{Object.entries(i.nominal).map(([id,n])=>(report.commissions.find(c=>c.id===e.commission_id)?.people.find(p=>p.id===id)?.name??id)+' · '+n).join(', ')}</small>}
  </div>)}
  {e.energy&&<><span>{dateBR(e.energy.starts_on)} a {dateBR(e.energy.ends_on)} · {e.energy.meter??'Medidor sem identificação'}</span>
   <span>Inicial {e.energy.initial_kwh==null?'a conferir':number(e.energy.initial_kwh)+' kWh'} {e.energy.initial_reader&&'· '+e.energy.initial_reader} / final {e.energy.final_kwh==null?'a conferir':number(e.energy.final_kwh)+' kWh'} {e.energy.final_reader&&'· '+e.energy.final_reader}</span>
   <span>{e.energy.kwh==null?'Consumo a conferir':number(e.energy.kwh)+' kWh'} × {e.energy.rate==null?'Tarifa a definir':number(e.energy.rate)+' R$/kWh'} · {e.energy.calculated_cents==null?'Valor a definir':money(e.energy.calculated_cents)}</span>
   <span>{e.energy.mode==='exempt'?'Isento':e.energy.verification==='approved'?'Aprovado':'A conferir'} · {e.energy.charged_cents==null?'Aguardando aprovação':money(e.energy.charged_cents)}{e.energy.amperes!=null?' · '+number(e.energy.amperes)+' A':''}{e.energy.connection?' · '+e.energy.connection:''}</span></>}
  {e.energy?.exchange&&<span>Troca em {dateBR(e.energy.exchange.exchanged_on)} por {e.energy.exchange.exchanged_by} · {e.energy.exchange.outgoing_meter}: {number(e.energy.exchange.outgoing_initial)} → {number(e.energy.exchange.outgoing_final)} kWh · {e.energy.exchange.incoming_meter}: {number(e.energy.exchange.incoming_initial)} → {number(e.energy.exchange.incoming_final)} kWh</span>}
  {e.note&&<span>{e.note}</span>}<span className="break-all text-xs text-muted-foreground">Lote {action?e.id.slice(0,8):e.id}{e.source_id?' · Origem '+(action?e.source_id.slice(0,8):e.source_id):''}</span>
  {action&&!e.superseded&&<div className="flex flex-wrap gap-2">
   {e.kind==='receipt'&&e.items.some(i=>unknownQuantity(report,e,i)>0)&&<Button type="button" variant="outline" className={actionButtons} onClick={()=>action({kind:'allocate',lot:e.lot_id!,operator:e.operator_id!,source:e})}>Identificar origem</Button>}
   {e.kind==='issue'&&<Button type="button" variant="outline" className={actionButtons} onClick={()=>action({kind:'return',unit:e.commission_id!,source:e})}>Devolver deste lote</Button>}
   {e.kind==='energy'&&<Button type="button" variant="outline" className={actionButtons} onClick={()=>action({kind:'energy',lot:e.lot_id!,operator:e.operator_id!,source:e})}>Revisar leitura</Button>}
   {['issue','forecast','return','receipt','allocate','energy'].includes(e.kind)&&<Button type="button" variant="ghost" className={actionButtons} onClick={()=>action({kind:'reverse',source:e,lot:e.lot_id??undefined,unit:e.commission_id??undefined})}>Estornar</Button>}
  </div>}
 </li>)}</ul>;
}
function CreditItems({events,open}:{events:FinEvent[];open:(category:Category,value:string)=>void}) {
 const rows=categoryKeys.map(c=>{const items=events.filter(e=>e.kind==='receipt'&&!e.superseded).flatMap(e=>e.items.filter(i=>i.category===c));return {cat:c,q:items.reduce((s,i)=>s+i.quantity,0),amount:items.reduce((s,i)=>s+i.quantity*(i.fair_cents??0),0)};}).filter(r=>r.q>0);
 return <div className="grid gap-1 text-sm">{rows.map(r=><button type="button" aria-haspopup="dialog" className="min-h-11 rounded-md text-left hover:underline" key={r.cat} onClick={()=>open(r.cat,money(r.amount))}>{categories[r.cat]} · {number(r.q)} vales · {money(r.amount)}</button>)}</div>;
}

export function FinanceMenu({menu,...props}:MenuProps&{menu:FinanceArea}) {
 const [params,setParams]=useSearchParams(),{user}=useAuth();
 const [form,setForm]=useState<FormContext|null>(null), [formKey,setFormKey]=useState(0),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const focus=useRef<HTMLElement|null>(null);
 const originFocus=useRef<HTMLElement|null>(null);
 const navigate=useNavigate(), location=useLocation();
 const originOwner=[props.userId,props.projectId,menu,props.from,props.to].join('/');
 const [origin,setOrigin]=useState<(Selection & {key:string;owner:string})|null>(null);
 const openOrigin=(scope:SourceScope)=>(metric:OriginMetric,title:string,value:string)=>{
   originFocus.current=document.activeElement as HTMLElement;
   const key=crypto.randomUUID();
   setOrigin({metric,title,value,...scope,key,owner:originOwner});
   navigate(location.pathname+location.search+location.hash,{state:{...location.state,financeOriginKey:key},preventScrollReset:true});
 };
 const sourceVisible=origin&&origin.owner===originOwner&&location.state?.financeOriginKey===origin.key;
 const reportQuery=useFinanceReport(props);
 const returnTo=location.state?.gastroPointReturn;
 const fromPoint=typeof returnTo==='string' && /^\/comissoes\/gastronomia\/(?:locais|locacoes|fornecedores)\?/.test(returnTo);
 const catalog=useGastroCatalog(props.projectId,props.day||props.to);
 const setFilter=(key:string,val:string)=>setParams(p=>{const n=new URLSearchParams(p);if(val)n.set(key,val);else n.delete(key);return n;},{replace:true,preventScrollReset:true,state:location.state});
 const action=(ctx:FormContext)=>{focus.current=document.activeElement as HTMLElement;setNotice('');setForm(ctx);setFormKey(x=>x+1);};
 const close=()=>{setForm(null);if(params.has('acao'))setFilter('acao','');};
 if(reportQuery.isError || (menu!=='consumo' && catalog.isError))return <div role="alert" className={card}>Erro ao consultar · {String((reportQuery.error??catalog.error)?.message)} <Button variant="outline" onClick={()=>{reportQuery.refetch();catalog.refetch();}}>Tentar novamente</Button></div>;
 if(!reportQuery.data || (menu!=='consumo'&&!catalog.data))return <p role="status">Carregando a apuração…</p>;
 const completeReport=reportQuery.data;
 const report=filterFinance(completeReport,menu,params,catalog.data?.points);
 const q=params.get('q')??'', filter=params.get('filtro')??'', cat=params.get('tipo') as Category|null, unit=params.get('comissao'), point=params.get('ponto'), supplier=params.get('fornecedor');
 const day=props.day||props.from;
 const requested=actionNames[params.get('acao') as keyof typeof actionNames];
 const shown=form??(requested?{kind:requested,lot:point??undefined,unit:unit??undefined,operator:supplier??undefined}:null);
 const events=report.events.filter(e=>inPeriod(report,e));
 const allPoints=catalog.data?.points??[];
 const remaining=report.points.filter(p=>!allPoints.some(x=>x.id===p.lot_id&&x.operator_id===p.operator_id));
 const lookup:PointOption[]=[...allPoints,...remaining.map(p=>({id:p.lot_id,name:p.point_name,structure_name:p.structure_name,operator_id:p.operator_id,operator_name:p.operator_name}))];
 const uniqueOptions=allPoints;
 const units=report.commissions.filter(c=>(!unit||unit===c.id)&&searchKey(c.name).includes(searchKey(q))).map(c=>({c,b:commissionBalance(report,c.id,cat??undefined)}))
  .filter(({b})=>filter!=='utilizados'||b.used>0).sort((a,b)=>b.b.used-a.b.used||a.c.name.localeCompare(b.c.name,'pt-BR'));
 const points=lookup.map(p=>{
  const total=completeReport.points.find(t=>t.lot_id===p.id&&t.operator_id===p.operator_id);
  const history=events.filter(e=>e.lot_id===p.id&&e.operator_id===p.operator_id);
  const readings=history.filter(e=>e.energy&&!e.superseded);
  const versions=report.versions.filter(v=>v.lot_id===p.id&&v.operator_id===p.operator_id);
  return {p,total,history,readings,versions};
 }).filter(({p,total,readings})=>(!point||p.id===point)&&(!supplier||p.operator_id===supplier)&&searchKey([p.name,p.structure_name,p.food_type,p.operator_name].join(' ')).includes(searchKey(q))
   && (!filter || filter==='pagar'&&(total?.energy_ready||total?.energy_partial)&&(total.approved_balance>0) || filter==='receber'&&(total?.energy_ready||total?.energy_partial)&&(total.approved_balance<0)||
   filter==='recebimentos'&&events.some(e=>e.kind==='receipt'&&e.lot_id===p.id&&e.operator_id===p.operator_id&&!e.superseded)||filter==='cobrada'&&(Boolean(total?.coverage?.length)||readings.some(e=>e.energy!.verification==='approved'))||
   filter==='medida'&&readings.some(e=>['measured','exchange'].includes(e.energy!.mode))||filter==='pendente'&&(Boolean(total?.pending_days.length)||readings.some(e=>e.energy?.verification==='pending'))));
 const issuePdf=async(title:string,sections:ReportSection[])=>{try{await exportReport({title,sections,period:periodLabel(props.from,props.to),userId:props.userId,projectId:props.projectId,operator:user?.user_metadata?.full_name??user?.email??props.userId});}catch(e){setError(e instanceof Error?e.message:'Erro ao emitir.');}};
 const versionPdf=async(v:Version)=>{try{const snapshot=await readStatement(props.projectId,v.event_id);await issuePdf('Acerto '+snapshot.point_name+' v'+v.version,statementSections(snapshot,v));}catch(e){setError(e instanceof Error?e.message:'Erro ao consultar versão.');}};
 const currentKind=menu==='consumo'?'issue':menu==='energia'?'energy':'receipt';
 const energyEvents=points.flatMap(p=>p.readings).map(e=>e.energy!);
 const sum=(vals:number[])=>vals.reduce((s,v)=>s+v,0);
 const indicators=financeIndicators(report);
 const indicator=(label:string)=>indicators.find(i=>i.label===label)!.value;
 const activeVouchers=events.filter(e=>e.kind==='receipt'&&!e.superseded&&(!point||e.lot_id===point)&&(!supplier||e.operator_id===supplier));
 const dayKeys=Array.from(new Set(events.filter(e=>e.kind==='issue'||e.kind==='return').map(e=>e.day))).sort();
 const daily=dayKeys.map(d=>{
  const balances=units.map(({c})=>commissionBalance(report,c.id,cat??undefined,d));
  return {day:d,count:sum(balances.map(b=>b.used)),value:balances.some(b=>b.value==null)?null:sum(balances.map(b=>b.value!))};
 });
 const maximum=Math.max(0,...daily.map(x=>x.count));
 return <FinanceOriginTrigger.Provider value={openOrigin({})}><section className="min-w-0 space-y-4">
  {fromPoint && <Link className="gastro-point-return" replace to={returnTo}><ArrowLeft size={16}/>Voltar à ficha do ponto</Link>}
  <div className="flex flex-wrap items-center gap-2">
   <Button className={actionButtons+' gastro-primary'} onClick={()=>action({kind:currentKind,lot:point??undefined,unit:unit??undefined,operator:supplier??undefined})}><Plus size={17}/>{menu==='consumo'?'Entregar vales':menu==='energia'?'Registrar leitura':'Receber vales de um ponto'}</Button>
   <Button variant="outline" className={actionButtons} onClick={()=>action({kind:'tariff'})}><Settings2 size={16}/>Configurar tarifas</Button>
   {menu==='energia'&&<Button variant="outline" className={actionButtons} onClick={()=>setFilter('filtro',filter==='pendente'?'':'pendente')}><Clock3 size={16}/>Leituras pendentes</Button>}
  </div>
  <dl className="grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 lg:grid-cols-4">
   {menu==='consumo'?<>
    <Stat metric="forecast" label="Previsto" value={number(sum(units.map(({b})=>b.forecast)))+' vales'}/><Stat metric="issue" label="Entregues" value={number(sum(units.map(({b})=>b.issued)))+' vales'}/>
    <Stat metric="return" label="Devolvidos" value={number(sum(units.map(({b})=>b.returned)))+' vales'}/><Stat metric="used" label="Utilizados apurados" value={number(sum(units.map(({b})=>b.used)))+' vales'}/>
    <Stat metric="identified" label="Identificados nos pontos" value={number(sum(units.map(({b})=>b.identified)))+' vales'}/><Stat metric="difference" label="A conciliar" value={number(sum(units.map(({b})=>b.difference)))+' vales'}/>
   </>:menu==='energia'?<>
    <Stat metric="measured" label="Consumo medido" value={number(sum(energyEvents.filter(k=>['measured','exchange'].includes(k.mode)).map(k=>k.kwh??0)))+' kWh'}/><Stat metric="informed" label="Consumo informado" value={number(sum(energyEvents.filter(k=>k.mode==='informed').map(k=>k.kwh??0)))+' kWh'}/>
    <Stat metric="calculated" label="Valor calculado" value={energyEvents.some(e=>e.calculated_cents!=null)?money(sum(energyEvents.map(k=>k.calculated_cents??0))):'A definir'}/><Stat metric="charged" label="Energia cobrável" value={energyEvents.some(e=>e.charged_cents!=null)?money(sum(energyEvents.map(k=>k.charged_cents??0))):'A conferir'}/>
    <Stat metric="exempt" label="Isenções aprovadas" value={String(energyEvents.filter(e=>e.mode==='exempt'&&e.verification==='approved').length)}/><Stat metric="pendingEnergy" label="Aguardando apuração" value={String(points.filter(p=>!p.total?.energy_ready).length)+' pontos'}/>
   </>:<>
    <Stat metric="credit" label="Crédito bruto" value={indicator('Crédito de vales conferidos')}/><Stat metric="charged" label="Energia deduzida" value={indicator('Energia deduzida')}/>
    <Stat metric="payable" label="Fenasoja a pagar" value={indicator('Fenasoja a pagar')}/><Stat metric="receivable" label="Fenasoja a receber" value={indicator('Fenasoja a receber')}/>
    <Stat metric="unidentified" label="Origem não identificada" value={String(sum(activeVouchers.flatMap(e=>e.items.map(i=>unknownQuantity(report,e,i)))))+' vales'}/>
    <Stat metric="pendingClose" label="Fechamentos pendentes" value={String(points.filter(({total,versions})=>total&&!['close','pay'].includes(versions[0]?.state)).length)+' pontos'}/>
   </>}
  </dl>
  <div className="flex flex-wrap items-end gap-2">
   <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium"><span>{menu==='consumo'?'Buscar comissão':'Buscar ponto, estrutura ou fornecedor'}</span><span className="flex min-h-11 items-center gap-2 rounded-md border bg-card px-3"><Search size={16}/><input className="w-full bg-transparent py-2 focus-visible:outline-ring" value={q} onChange={e=>setFilter('q',e.target.value)} /></span></label>
   {menu==='consumo'&&<label className="grid gap-1 text-sm font-medium">Tipo de vale<select className="min-h-11 rounded-md border bg-card px-3" value={cat??''} onChange={e=>setFilter('tipo',e.target.value)}><option value="">Todos os tipos</option>{categoryKeys.map(c=><option key={c} value={c}>{categories[c]}</option>)}</select></label>}
   {filter&&<Button variant="outline" className={actionButtons} onClick={()=>setFilter('filtro','')}><ListFilter size={16}/>{labels[filter]??filter} ×</Button>}
   {(unit||point||supplier)&&<Button variant="outline" className={actionButtons} onClick={()=>setParams(p=>{const n=new URLSearchParams(p);['comissao','ponto','fornecedor'].forEach(k=>n.delete(k));return n;},{replace:true})}>Ver todos</Button>}
  </div>
  {notice&&<p role="status" className={statusClass}><CheckCircle2 size={18}/>{notice}</p>}{error&&<p role="alert">{error}</p>}
  {menu==='consumo'?<>
   <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">Unidades institucionais</h2><span className="text-sm text-muted-foreground">Ranking por vales entregues menos devolvidos</span></div>
   {!!daily.length&&<Expand title="Comparar consumo diário">{daily.map(v=><button key={v.day} type="button" className="grid min-h-11 w-full grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-2 rounded text-left text-sm focus-visible:outline-ring" onClick={()=>setParams(p=>{const n=new URLSearchParams(p);n.set('periodo','dia');n.set('dia',v.day);return n;})}><span>{dateBR(v.day)}</span><progress className="w-full gastro-progress" max={maximum||1} value={v.count}/><span>{number(v.count)} vales{v.count===maximum&&maximum>0?' · pico':''}<small className="block">{v.value==null?'Valor a definir':money(v.value)}</small></span></button>)}</Expand>}
   <div className="grid gap-3 xl:grid-cols-2">{units.map(({c,b})=>{
    const history=commissionJournal(report,c.id,cat??undefined);
    return <FinanceOriginTrigger.Provider key={c.id} value={openOrigin({unit:c.id})}><article className={card}><div className="flex items-start gap-3"><Users className="mt-1 shrink-0 gastro-ink" size={20}/><div className="min-w-0"><h3 className="font-semibold">{c.name}</h3><p className="text-xs text-muted-foreground">{unitLabel(c.type)} · <button type="button" aria-haspopup="dialog" className="min-h-11 rounded-md text-left hover:underline" onClick={()=>openOrigin({unit:c.id})('used','Utilizados apurados',number(b.used)+' vales')}>{history.length?number(b.used)+' vales utilizados':'Sem lançamentos'}</button></p></div></div>
     <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat metric="forecast" label="Previsão" value={String(b.forecast)}/><Stat metric="issue" label="Entregues" value={String(b.issued)}/><Stat metric="return" label="Devolvidos" value={String(b.returned)}/><Stat metric="identified" label="Identificados" value={String(b.identified)}/></dl>
     <div className="flex flex-wrap items-center gap-x-3 text-sm">
      <button type="button" aria-haspopup="dialog" className={statusClass+' min-h-11 rounded-md hover:underline'} onClick={()=>openOrigin({unit:c.id})('difference','A conciliar',number(b.difference)+' vales')}>{b.difference?<AlertCircle size={16}/>:<Ticket size={16}/>} {b.difference?b.difference+' vales a conciliar':'Diferença de '+b.difference+' vales'}</button>
      <button type="button" aria-haspopup="dialog" className="min-h-11 rounded-md hover:underline" onClick={()=>openOrigin({unit:c.id})('usedValue','Valor da utilização',b.value==null?'Valor a definir':money(b.value))}>{b.value==null?'Valor a definir':money(b.value)}</button>
     </div>
     <div className="flex flex-wrap gap-2"><Button variant="outline" className={actionButtons} onClick={()=>action({kind:'issue',unit:c.id})}><Ticket size={16}/>Entregar vales</Button><Button variant="ghost" className={actionButtons} onClick={()=>action({kind:'return',unit:c.id})}><RotateCcw size={16}/>Registrar devolução</Button></div>
     <Expand title="Previsão e histórico"><div className="flex flex-wrap gap-2"><Button className={actionButtons} variant="outline" onClick={()=>action({kind:'forecast',unit:c.id})}>Registrar previsão</Button><Button className={actionButtons} variant="outline" onClick={()=>issuePdf(c.name,financeSections(report,'consumo',undefined,undefined,c.id,cat??undefined))}><Download size={16}/>Resumo da comissão</Button></div><Journal events={history} report={report} action={action}/></Expand>
    </article></FinanceOriginTrigger.Provider>;
   })}</div>{!units.length&&<p>Nenhuma unidade com os filtros selecionados.</p>}
  </>:<>
   <div className="grid gap-3 xl:grid-cols-2">{points.map(({p,total,history,readings,versions})=>{
    const k=readings[readings.length-1]?.energy;
    const coverage=total?.coverage??[];
    const v=versions.find(v=>v.day===day),state=v?.state;
    const balance=total?.balance??0, status=(k?.mode==='exempt'&&k.verification==='approved'||!k&&coverage.length>0&&coverage.every(b=>b.mode==='exempt'))?'Isento':total?.energy_ready?'Energia aprovada':total?.energy_partial?'Energia parcialmente apurada':k||total?.pending_days.length?'A conferir':'Sem lançamento de energia';
    return <FinanceOriginTrigger.Provider key={p.id+(p.operator_id??'')} value={openOrigin({lot:p.id,operator:p.operator_id||undefined})}><article className={card}><div className="flex items-start gap-3">{menu==='energia'?<Zap className="mt-1 shrink-0 gastro-ink" size={20}/>:<ReceiptText className="mt-1 shrink-0 gastro-ink" size={20}/>}<div className="min-w-0"><p className="text-xs text-muted-foreground">{p.structure_name}{p.food_type?' · '+p.food_type:''}</p><h3 className="font-semibold">{p.name}</h3><p className="text-sm">{p.operator_name??'Operador a vincular'}</p></div></div>
     {menu==='energia'?<><p className={statusClass}>{total?.energy_ready?<CheckCircle2 size={16}/>:<Clock3 size={16}/>} {status}</p><dl className="grid grid-cols-2 gap-3"><Stat metric="meter" label="Inicial / final" value={k?.initial_kwh!=null?number(k.initial_kwh)+' / '+(k.final_kwh==null?'a conferir':number(k.final_kwh))+' kWh':coverage.length?'Contabilizada em '+dateBR(coverage[0].accounted_on):k||total?.pending_days.length?'Leitura pendente':'Sem leitura registrada'}/><Stat metric="consumption" label="Consumo do período" value={readings.some(e=>e.energy!.kwh!=null)?number(sum(readings.map(e=>e.energy!.kwh??0)))+' kWh':readings.length?'A conferir':'Sem lançamentos'}/><Stat metric="charged" label="Energia cobrada" value={coverage.length||readings.some(e=>e.energy?.charged_cents!=null)?money(total!.charged):'A definir'}/></dl>
      <Button variant="outline" className={actionButtons} onClick={()=>action({kind:'energy',lot:p.id,operator:p.operator_id??undefined,source:k?.verification==='pending'?readings[readings.length-1]:undefined})}><Zap size={16}/>Registrar leitura</Button>
     </>:<><p className={statusClass}>{state==='close'||state==='pay'?<CheckCircle2 size={16}/>:<ClipboardCheck size={16}/>} {state?movements[state]:'Em apuração'} · {total?.energy_ready?status:total?.energy_partial?'Energia parcialmente apurada':total?.pending_days.length||k?'Aguardando apuração de energia':'Sem lançamento de energia'}</p>
      <dl className="grid grid-cols-2 gap-3"><Stat metric="credit" label="Crédito bruto" value={total&&history.some(e=>e.kind==='receipt'&&!e.superseded)?money(total.credit):'Sem lançamentos'}/><Stat metric="charged" label="Energia deduzida" value={total?.energy_ready||total?.charged?money(total.charged):'A conferir'}/><Stat metric="balance" label={!total?.energy_ready?'Saldo parcial':balance<0?'Fornecedor deve à Fenasoja':balance>0?'Fenasoja paga ao fornecedor':'Saldo do ponto'} value={total?money(total.energy_ready?Math.abs(balance):balance):'Sem lançamentos'}/></dl>
      {total?.energy_partial&&<p className="text-sm"><button type="button" aria-haspopup="dialog" className="min-h-11 rounded-md text-left font-medium hover:underline" onClick={()=>openOrigin({lot:p.id,operator:p.operator_id||undefined})('approvedBalance','Saldo com energia conferida',money(total.approved_balance))}>Saldo com energia conferida · {money(total.approved_balance)}</button>. Dias pendentes · {total.pending_days.map(dateBR).join(', ')||'Leitura a conferir'}.</p>}
      <div className="flex flex-wrap gap-2">{(!state||state==='reopen')&&<Button variant="outline" className={actionButtons} onClick={()=>action({kind:'receipt',lot:p.id,operator:p.operator_id??undefined})}><Ticket size={16}/>Receber vales</Button>}
       {props.from===props.to&&p.operator_id&&<>{(!state||state==='reopen'||state==='review')&&<Button variant="outline" className={actionButtons} onClick={()=>action({kind:state==='review'?'close':'review',lot:p.id,operator:p.operator_id!,version:v})}>{state==='review'?'Fechar acerto':'Conferir acerto'}</Button>}{(state==='review'||state==='close')&&<Button variant="ghost" className={actionButtons} onClick={()=>action({kind:'reopen',lot:p.id,operator:p.operator_id!,version:v})}>Reabrir</Button>}{state==='close'&&<Button variant="outline" className={actionButtons} onClick={()=>action({kind:'pay',lot:p.id,operator:p.operator_id!,version:v})}>Registrar liquidação</Button>}</>}
      </div>
     </>}
     <Expand title={menu==='energia'?'Leituras e responsáveis':'Memória de cálculo e versões'}>
      {menu!=='energia'&&<><CreditItems events={history} open={(category,value)=>openOrigin({lot:p.id,operator:p.operator_id||undefined,category})('credit','Crédito de '+categories[category],value)}/><div className="flex flex-wrap gap-2"><Button variant="outline" className={actionButtons} onClick={()=>issuePdf(p.name,financeSections(report,'gastos-por-ponto',p.id,p.operator_id??undefined))}><Download size={16}/>PDF do ponto</Button>{p.operator_id&&<Button variant="outline" className={actionButtons} onClick={()=>issuePdf(p.operator_name??p.name,financeSections(report,'gastos-por-ponto',undefined,p.operator_id!))}>PDF do fornecedor</Button>}</div>
       {versions.map(v=><Button variant="outline" className={actionButtons} key={v.event_id} onClick={()=>versionPdf(v)}>Versão {v.version} · {movements[v.state]} · {dateBR(v.day)}</Button>)}</>}
      {coverage.map(bill=><p key={bill.id} className="grid gap-1 rounded-lg border p-3 text-sm">
        <strong>Energia aprovada de {dateBR(bill.starts_on)} a {dateBR(bill.ends_on)}</strong>
        <span>{bill.mode==='exempt'?'Isento':bill.kwh==null?'Consumo sem medição':number(bill.kwh)+' kWh'} · {bill.actor_name} · {timestamp(bill.recorded_at)}</span>
        <Link className="inline-flex min-h-11 items-center font-semibold underline" to={'/comissoes/gastronomia/energia?'+new URLSearchParams({periodo:'dia',dia:bill.accounted_on,ponto:p.id,fornecedor:p.operator_id??''})}>
          Ver cobrança de {money(bill.charged_cents)} em {dateBR(bill.accounted_on)}
        </Link>
      </p>)}
      <Journal events={history.filter(e=>menu!=='energia'||e.kind==='energy')} report={report} action={action}/>
     </Expand>
    </article></FinanceOriginTrigger.Provider>;
   })}</div>{!points.length&&<p>Nenhum ponto com os filtros selecionados.</p>}
  </>}
  {sourceVisible&&<FinanceOriginsDialog selection={origin} results={financeOrigins(origin,report,points,units,cat??undefined)} period={periodLabel(props.from,props.to)}
    close={()=>navigate(-1)} returnFocus={()=>originFocus.current?.focus({preventScroll:true})} journal={entries=><Journal events={entries} report={report}/>}/>}
  {shown&&<FinanceForm key={formKey} ctx={shown} report={completeReport} points={uniqueOptions} scope={props} returnFocus={()=>focus.current?.focus({preventScroll:true})} onClose={close} onComplete={(again,next)=>{setNotice('Lançamento registrado.');if(again){setForm(next);setFormKey(n=>n+1);}else close();}}/>}
 </section></FinanceOriginTrigger.Provider>;
}
