import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { categories, categoryKeys, dateBR, financeReport, issueRemaining, money, movements, number, saveFinance, tariffAt, unknownQuantity, type Category, type FinanceReport, type FinEvent, type Movement, type Version } from './finance';
import { useGastroCatalog } from './catalog';
import type { MenuProps } from './shared';

export type PointOption={id:string;name:string;structure_name:string;operator_id:string|null;operator_name:string|null;food_type?:string|null};
export type FormContext = {kind:Movement;lot?:string;unit?:string;operator?:string;source?:FinEvent;version?:Version;day?:string};
const inputClass='min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring';
export function Field({label,children}:{label:string;children:ReactNode}) {return <label className="grid min-w-0 gap-1.5 text-sm font-medium text-foreground"><span>{label}</span>{children}</label>;}
const formTitles:Partial<Record<Movement,string>>={issue:'Entregar vales',return:'Registrar devolução',receipt:'Receber vales de um ponto',energy:'Registrar leitura',forecast:'Registrar previsão',allocate:'Identificar origem',tariff:'Configurar tarifa',review:'Conferir acerto',close:'Fechar acerto',reopen:'Reabrir acerto',pay:'Registrar liquidação',reverse:'Estornar lançamento'};
type FieldValues=Record<string,string>;
const asNumber=(s:string|undefined)=>s?.trim()?Number(s.replace(',','.')):null;

export function FinanceForm({ctx,report,points,scope,onClose,onComplete,returnFocus}:{ctx:FormContext;report:FinanceReport;points:PointOption[];scope:MenuProps;onClose:()=>void;onComplete:(again:boolean,next:FormContext)=>void;returnFocus:()=>void}) {
 const q=useQueryClient();
 const kind=ctx.kind, energy=ctx.source?.energy;
 const [values,setValues]=useState<FieldValues>(()=>({
  day:ctx.day??ctx.source?.day??ctx.version?.day??scope.day,lot:ctx.lot??'',unit:ctx.unit??'',source:ctx.source?.id??'',
  originDay:ctx.source?.consumption_day??ctx.source?.day??scope.day,category:'refeicao',mode:energy?.mode??'measured',verification:energy?.verification??'pending',
  starts_on:energy?.starts_on??scope.day,ends_on:energy?.ends_on??scope.day,
  meter:energy?.meter??'',amperes:energy?.amperes?.toString()??'',connection:energy?.connection??'',
  initial_kwh:energy?.initial_kwh?.toString()??'',final_kwh:energy?.final_kwh?.toString()??'',initial_reader:energy?.initial_reader??'',final_reader:energy?.final_reader??'',
  kwh:energy?.kwh?.toString()??'',exchanged_on:energy?.exchange?.exchanged_on??scope.day,
  outgoing_meter:energy?.exchange?.outgoing_meter??energy?.meter??'',incoming_meter:energy?.exchange?.incoming_meter??'',
  outgoing_initial:String(energy?.exchange?.outgoing_initial??energy?.initial_kwh??''),outgoing_final:String(energy?.exchange?.outgoing_final??''),
  incoming_initial:String(energy?.exchange?.incoming_initial??''),incoming_final:String(energy?.exchange?.incoming_final??''),exchanged_by:energy?.exchange?.exchanged_by??'',
  paid_on:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date()),
 }));
 const [quant,setQuant]=useState<Partial<Record<Category,string>>>({});
 const [nominal,setNominal]=useState<Record<string,string>>({});
 const [error,setError]=useState(''),[saving,setSaving]=useState(false),[uncertain,setUncertain]=useState(false);
 const busy=useRef(false), retry=useRef<{key:string;body:Record<string,unknown>;again:boolean}|null>(null);
 const set=(key:string,value:string)=>setValues(v=>({...v,[key]:value}));
 const textField=(key:string,label:string,type='text',required=false,extra:Record<string,unknown>={})=><Field label={label}><input aria-label={label} className={inputClass} type={type} required={required} value={values[key]??''} onChange={e=>set(key,e.target.value)} {...extra}/></Field>;
 const decimal=(key:string,label:string,required=false,precision='0.0001')=>textField(key,label,'number',required,{inputMode:'decimal',min:'0',step:precision});
 const select=(key:string,label:string,options:ReactNode,required=false)=><Field label={label}><select aria-label={label} className={inputClass} required={required} value={values[key]??''} onChange={e=>set(key,e.target.value)}>{options}</select></Field>;
 const voucher=['issue','forecast','return','receipt','allocate'].includes(kind);
 const unitNeeded=['issue','forecast','return'].includes(kind);
 const pointNeeded=kind==='energy'||kind==='receipt';
 const unit=report.commissions.find(u=>u.id===values.unit);
 const hasOrigin=kind==='allocate'||Boolean(values.knownOrigin);
 const originDay=(kind==='receipt'||kind==='allocate')?values.originDay:values.day;
 const extra=useQuery({queryKey:['gastronomia',scope.userId,scope.projectId,'finance',originDay,originDay],queryFn:()=>financeReport(scope.projectId,originDay,originDay),
   enabled:(kind==='return'||hasOrigin) && !!originDay && (originDay<report.from||originDay>report.to),retry:false});
 const origins=extra.data??report;
 const issueList=origins.events.filter(e=>e.kind==='issue'&&!e.superseded&&e.day===originDay&&(!unitNeeded||e.commission_id===values.unit));
 const orig=issueList.find(e=>e.id===(kind==='return'?values.source:values.issue));
 const effectiveDay=kind==='receipt'?(values.consumption_day||values.day):kind==='energy'?values.ends_on:values.day;
 const lookup=useGastroCatalog(scope.projectId,pointNeeded && effectiveDay!==scope.day?effectiveDay:'');
 const effectivePoints=lookup.data?.points??points;
 const pointed=effectivePoints.find(p=>p.id===values.lot);
 const selectedItems=categoryKeys.flatMap(category=>{
  const quantity=asNumber(quant[category]);
  if(quantity==null||quantity===0)return [];
  const people=values.detail?Object.fromEntries((unit?.people??[]).filter(p=>Number(nominal[category+p.id])>0).map(p=>[p.id,Number(nominal[category+p.id])])):{};
  return [{category,quantity,...(hasOrigin?{issue_id:values.issue}:{}),...(Object.keys(people).length?{nominal:people}:{})}];
 });
 const tariffDay=kind==='receipt'&&values.consumption_day?values.consumption_day:values.day;
 const unitTariff=tariffAt(report,'energia',values.ends_on)?.fair_rate;
 const initial=asNumber(values.initial_kwh),final=asNumber(values.final_kwh);
 const exchangeReadings=['outgoing_initial','outgoing_final','incoming_initial','incoming_final'].map(key=>asNumber(values[key]));
 const exchangeKwh=exchangeReadings.some(n=>n==null)?null:exchangeReadings[1]!-exchangeReadings[0]!+exchangeReadings[3]!-exchangeReadings[2]!;
 const kwh=values.mode==='exchange'?exchangeKwh:values.mode==='measured'?(initial!=null&&final!=null?final-initial:null):asNumber(values.kwh);
 const energyCents=kwh!=null&&unitTariff!=null?Math.round((kwh*unitTariff+Number.EPSILON)*100):null;
 const availableQty=(category:Category)=>kind==='allocate'&&ctx.source?unknownQuantity(report,ctx.source,ctx.source.items.find(i=>i.category===category)??{category,quantity:0,issue_id:null,fair_cents:null,participant_cents:null,nominal:{}}):undefined;
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(busy.current)return;
  const again=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null)?.value==='again';
  setError('');
  try {
   if(pointNeeded && ctx.operator && ctx.lot===values.lot && pointed?.operator_id!==ctx.operator) {
     throw Error('O operador selecionado não é o responsável nesta data. Confira o dia e o vínculo do ponto.');
   }
   if(voucher&&!selectedItems.length) throw Error('Informe pelo menos uma quantidade.');
   if(values.detail && selectedItems.some(item=>Object.values(item.nominal??{}).reduce((a,b)=>a+b,0)!==item.quantity))throw Error('Distribua a quantidade de cada tipo entre os integrantes selecionados.');
   if(kind==='energy'&&kwh!=null&&kwh<0)throw Error('A leitura final é menor que a inicial. Corrija as leituras ou registre a troca do medidor.');
   const body:Record<string,unknown>={kind,day:values.day,note:values.note?.trim()||null};
   if(unitNeeded) body.commission_id=values.unit;
   if(pointNeeded||ctx.lot) body.lot_id=values.lot||ctx.lot;
   if(pointNeeded && pointed?.operator_id)body.operator_id=pointed.operator_id;
   else if(!pointNeeded && ctx.operator)body.operator_id=ctx.operator;
   if(values.person_id)body.person_id=values.person_id;
   if(voucher) Object.assign(body,{items:selectedItems,responsible:values.responsible||null,shift:values.shift||null});
   if(kind==='return'||ctx.source) body.source_id=values.source||ctx.source?.id;
   if(kind==='receipt'&&values.consumption_day)body.consumption_day=values.consumption_day;
   if(kind==='energy') body.energy={starts_on:values.starts_on,ends_on:values.ends_on,mode:values.mode,verification:values.verification,
    meter:values.meter||null,connection:values.connection||null,initial_reader:values.initial_reader||null,final_reader:values.final_reader||null,
    initial_kwh:values.mode==='measured'?initial:null,final_kwh:values.mode==='measured'?final:null,
    kwh:values.mode==='measured'?null:kwh,amperes:asNumber(values.amperes),
    ...(values.mode==='exchange'?{exchange:{exchanged_on:values.exchanged_on,exchanged_by:values.exchanged_by,
      outgoing_meter:values.outgoing_meter,incoming_meter:values.incoming_meter,outgoing_initial:exchangeReadings[0],outgoing_final:exchangeReadings[1],
      incoming_initial:exchangeReadings[2],incoming_final:exchangeReadings[3]}}:{}),
    approved_cents:asNumber(values.approved)==null?null:Math.round(asNumber(values.approved)!*100)};
   if(kind==='tariff')Object.assign(body,{category:values.category,fair_rate:asNumber(values.fair_rate),participant_rate:asNumber(values.participant_rate)??0});
   if(['review','close','reopen','pay'].includes(kind))body.expected_version=ctx.version?.version??0;
   if(kind==='pay')Object.assign(body,{paid_on:values.paid_on,reference:values.reference});
   const attempt=retry.current??{key:crypto.randomUUID(),body,again};
   retry.current=attempt;busy.current=true;setSaving(true);
   try {await saveFinance(scope.projectId,attempt.key,attempt.body);}
   catch(err){
    const rejected=err instanceof Error && 'definitive' in err && err.definitive===true;
    setUncertain(!rejected);if(rejected)retry.current=null;
    throw err;
   }
   retry.current=null;setUncertain(false);
   await q.invalidateQueries({queryKey:['gastronomia',scope.userId,scope.projectId]});
   onComplete(attempt.again,{...ctx,lot:values.lot||undefined,unit:values.unit||undefined,operator:pointed?.operator_id??undefined,day:values.day,source:undefined});
  } catch(err){setError(err instanceof Error?err.message:'Erro ao salvar. O formulário continua disponível.');}
  finally{busy.current=false;setSaving(false);}
 };
 const listUnits=<><option value="">Selecione a unidade</option>{report.commissions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</>;
 const sourceList=<><option value="">Selecione uma entrega</option>{issueList.map(e=><option key={e.id} value={e.id}>{report.commissions.find(c=>c.id===e.commission_id)?.name} · {e.responsible} · {e.id.slice(0,8)}</option>)}</>;
 return <Sheet open onOpenChange={open=>{if(!open&&!busy.current&&!uncertain)onClose()}}><SheetContent className="gastro-sheet z-[90] w-full p-4 sm:max-w-lg sm:p-6" overlayClassName="z-[89]" onCloseAutoFocus={e=>{e.preventDefault();returnFocus()}}>
  <SheetHeader className="pr-10 text-left"><SheetTitle>{formTitles[kind]??movements[kind]}</SheetTitle><SheetDescription>{pointed?pointed.structure_name+' · '+pointed.name:unit?.name??'Gastronomia · Fenasoja 2028'}</SheetDescription></SheetHeader>
  <form className="mt-5 grid gap-4" onSubmit={submit}>
   <fieldset disabled={saving||uncertain} className="grid min-w-0 gap-4">
   {textField('day',kind==='tariff'?'Início da vigência':kind==='energy'?'Dia de contabilização':'Dia operacional','date',true,{readOnly:!!ctx.version||kind==='allocate'||kind==='reverse'||kind==='return'&&!!ctx.source})}
   {pointNeeded&&select('lot','Ponto de alimentação',<><option value="">Selecione o ponto</option>{effectivePoints.map(p=><option key={p.id} value={p.id}>{p.structure_name} · {p.name} · {p.operator_name??'Vínculo pendente'}</option>)}</>,true)}
   {pointNeeded&&<p className="text-sm text-muted-foreground">{lookup.isError?'Erro ao consultar o operador do período.':lookup.isFetching?'Consultando o vínculo…':pointed?.operator_name?'Operador do período · '+pointed.operator_name:'Selecione um ponto com operador vinculado.'}</p>}
   {unitNeeded&&select('unit','Comissão ou assessoria',listUnits,true)}
   {kind==='receipt'&&textField('consumption_day','Dia de consumo, quando conhecido','date')}
   {kind==='return'&&select('source','Entrega de origem',sourceList,true)}
   {kind==='receipt'&&<label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!values.knownOrigin} onChange={e=>set('knownOrigin',e.target.checked?'1':'')}/> Conheço a entrega de origem</label>}
   {hasOrigin&&<>{textField('originDay','Dia da entrega de origem','date',true)}{select('issue','Entrega de origem',sourceList,true)}</>}
   {extra.isError&&<p role="alert">Erro ao consultar as entregas. <Button type="button" variant="link" onClick={()=>extra.refetch()}>Tentar novamente</Button></p>}
   {voucher&&<fieldset className="grid gap-3"><legend className="mb-2 font-semibold">Tipos e quantidades</legend><div className="grid grid-cols-2 gap-3">{categoryKeys.map(c=>{
    const remaining=availableQty(c)??(orig?issueRemaining(origins,orig.id,c):undefined);
    return <Field key={c} label={categories[c]}><input aria-label={categories[c]} className={inputClass} type="number" inputMode="numeric" step="1" min="0" max={remaining??1000000} placeholder="0" value={quant[c]??''} onChange={e=>setQuant(v=>({...v,[c]:e.target.value}))}/>{remaining!=null&&<small>{remaining} disponíveis</small>}</Field>;
   })}</div></fieldset>}
   {kind==='issue'&&unit&&!!unit.people.length&&<><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!values.detail} onChange={e=>set('detail',e.target.checked?'1':'')}/> Detalhar por integrante</label>
    {values.detail&&selectedItems.map(i=><fieldset key={i.category} className="rounded-md border p-3"><legend>{categories[i.category]} · {i.quantity} vales</legend>{unit.people.map(p=><Field key={p.id} label={p.name}><input className={inputClass} type="number" inputMode="numeric" min="0" value={nominal[i.category+p.id]??''} onChange={e=>setNominal(v=>({...v,[i.category+p.id]:e.target.value}))}/></Field>)}</fieldset>)}</>}
   {['issue','return','receipt'].includes(kind)&&<>{unitNeeded&&!!unit?.people.length&&select('person_id','Responsável da comissão',<><option value="">Informar nome manualmente</option>{unit.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</>)}
    {!values.person_id&&textField('responsible',kind==='issue'?'Quem recebeu os vales':'Quem entregou os vales','text',true)}</>}
   {voucher&&select('shift','Turno',<><option value="">Não especificado</option><option value="almoco">Almoço</option><option value="janta">Janta</option></>)}
   {kind==='receipt'&&selectedItems.length>0&&<div className="rounded-md bg-muted p-3 text-sm">{selectedItems.map(i=>{const t=tariffAt(report,i.category,tariffDay);return <p key={i.category}>{categories[i.category]} · {i.quantity} × {t?money(Math.round(t.fair_rate*100)):'Valor a definir'}{t?' = '+money(i.quantity*Math.round(t.fair_rate*100)):''}</p>;})}{!hasOrigin&&<p className="mt-2 font-medium">Origem não identificada</p>}</div>}
   {kind==='tariff'&&<>{select('category','Tipo de tarifa',<>{categoryKeys.map(c=><option key={c} value={c}>{categories[c]}</option>)}<option value="energia">Energia</option></>,true)}
    {decimal('fair_rate',values.category==='energia'?'Tarifa de energia (R$/kWh)':'Ressarcimento da Fenasoja (R$/vale)',true,values.category==='energia'?'0.00001':'0.01')}
    {values.category!=='energia'&&decimal('participant_rate','Coparticipação do participante (R$/vale)',false,'0.01')}</>}
   {kind==='energy'&&<>
    {select('mode','Condição da medição',<><option value="measured">Leitura de medidor</option><option value="exchange">Troca de medidor</option><option value="informed">Consumo informado</option><option value="exempt">Isenção</option></>)}
    <div className="grid gap-3 sm:grid-cols-2">{textField('starts_on','Início do consumo','date',true)}{textField('ends_on','Fim do consumo','date',true)}</div>
    {values.mode!=='exchange'&&textField('meter','Identificação do medidor')}{decimal('amperes','Demanda declarada (A)')}{select('connection','Ligação',<><option value="">A conferir</option>{['Monofásica','Bifásica','Trifásica'].map(x=><option key={x}>{x}</option>)}</>)}
    {values.mode==='exchange'?<>
     {textField('exchanged_on','Dia da troca','date',true)}{textField('exchanged_by','Responsável pela troca','text',true)}
     {textField('outgoing_meter','Medidor retirado','text',true)}
     <div className="grid grid-cols-2 gap-3">{decimal('outgoing_initial','Inicial anterior (kWh)',true)}{decimal('outgoing_final','Na retirada (kWh)',true)}</div>
     {textField('incoming_meter','Medidor instalado','text',true)}
     <div className="grid grid-cols-2 gap-3">{decimal('incoming_initial','Na instalação (kWh)',true)}{decimal('incoming_final','Final do novo (kWh)',true)}</div>
     {textField('initial_reader','Responsável pela leitura inicial','text',true)}{textField('final_reader','Responsável pela leitura final','text',true)}
    </>:values.mode==='measured'?<><div className="grid grid-cols-2 gap-3">{decimal('initial_kwh','Leitura inicial (kWh)',true)}{decimal('final_kwh','Leitura final (kWh)',values.verification==='approved')}</div>{textField('initial_reader','Responsável pela leitura inicial','text',true)}{textField('final_reader','Responsável pela leitura final','text',final!=null)}</>:decimal('kwh','Consumo informado (kWh)',values.mode==='informed')}
    {select('verification','Verificação',<><option value="pending">A conferir</option><option value="approved">Aprovada para o acerto</option></>)}
    {values.verification==='approved'&&values.mode!=='exempt'&&decimal('approved','Cobrança ajustada, se aplicável (R$)',false,'0.01')}
    <div className="rounded-lg bg-muted p-3 text-sm"><strong>{kwh==null?'Consumo a conferir':number(kwh)+' kWh'}</strong> · {unitTariff==null?'Tarifa a definir':number(unitTariff)+' R$/kWh'}<p>Valor calculado · {energyCents==null?'A definir':money(energyCents)}</p><p>Cobrança · {values.mode==='exempt'?money(0):values.verification==='pending'?'A conferir':asNumber(values.approved)!=null?money(Math.round(asNumber(values.approved)!*100)):energyCents==null?'A definir':money(energyCents)}</p></div>
   </>}
   {kind==='pay'&&<>{textField('paid_on','Data da liquidação','date',true)}{textField('reference','Referência do comprovante','text',true)}</>}
   {textField('note',kind==='reopen'||kind==='reverse'||values.mode==='exempt'?'Motivo':'Observações','text',kind==='reopen'||kind==='reverse'||kind==='energy'&&(values.mode==='exempt'||!!values.approved))}
   </fieldset>
   {error&&<p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{uncertain?'Confirmação pendente. Confira o envio para recuperar a mesma operação. ':''}{error}</p>}
   <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-background py-3">
    <Button disabled={saving} type="submit" value="done" className="min-h-11 gastro-primary">{kind==='close'?<Check size={16}/>:<Save size={16}/>} {saving?'Salvando…':uncertain?'Conferir envio':'Salvar'}</Button>
    {!uncertain&&['issue','receipt','forecast','energy','tariff'].includes(kind)&&<Button disabled={saving} type="submit" variant="outline" value="again" className="min-h-11"><Plus size={16}/>Salvar e lançar outro</Button>}
   </div>
  </form></SheetContent></Sheet>;
}
