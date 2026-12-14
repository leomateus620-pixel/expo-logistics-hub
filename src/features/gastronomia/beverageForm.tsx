import { cloneElement, isValidElement, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, PackagePlus, Plus, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle, SheetHeader, SheetDescription } from '@/components/ui/sheet';
import { amount, beverageSave, beverageTypes, brl, lineCostCents, shipping, type BeverageAction, type BeverageCatalog, type BeverageReceipt, type BeverageType, type ShippingUnit, type Unit } from './beverage';
import type { MenuProps } from './shared';
import { useGastroCatalog } from './catalog';

const selectStyle='h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base font-normal focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';
export function Field({title,children}: {title:string;children:ReactNode}) {
  const id=useId();
  const input=isValidElement<{id?:string}>(children)&&children.type!=='span' ? children : null;
  if(!input) return <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{title}{children}</label>;
  return <div className="grid min-w-0 gap-1.5 text-sm font-semibold"><label htmlFor={id}>{title}</label>{cloneElement(input,{id})}</div>;
}
const titles: Record<BeverageAction,string> = {out:'Registrar entrega',return:'Registrar retorno físico',destination:'Cadastrar destino',product:'Cadastrar bebida',pack:'Cadastrar apresentação',archive:'Arquivar cadastro'};
type FormProps = MenuProps & {
  kind: BeverageAction; catalog: BeverageCatalog; destinationId?: string; productId?:string; original?:BeverageReceipt;
  onClose:()=>void; onSaved:(kind:BeverageAction,id:string)=>void;
  changeKind:(kind:BeverageAction)=>void;returnFocus:()=>void; archive?:{id:string; entity:string; name:string};
};
interface DraftLine { key:string; pack_id:string;quantity:string;unit_cost:string;cost_basis:string }
const line = ():DraftLine =>({key:crypto.randomUUID(),pack_id:'',quantity:'1',unit_cost:'',cost_basis:'volume'});
const localTime=()=> new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});

export function BeverageForm(props:FormProps) {
  const {kind,catalog,original}=props;
  const client=useQueryClient();
  const [destination,setDestination]=useState(original?.destination_id||props.destinationId||'');
  const [lines,setLines]=useState<DraftLine[]>([line()]);
  const [returns,setReturns]=useState<Record<string,string>>({});
  const [day,setDay]=useState(props.day);
  const supplierCatalog=useGastroCatalog(props.projectId,kind==='out'?day:'');
  const [atTime,setAtTime]=useState(localTime);
  const [supplier,setSupplier]=useState('');
  const [product,setProduct]=useState(props.productId||'');
  const [shippingUnit,setShippingUnit]=useState<ShippingUnit>('fardo');
  const [unit,setUnit]=useState<Unit>('un');
  const [error,setError]=useState(''), [saved,setSaved]=useState('');
  const [busy,setBusy]=useState(false);
  const guard=useRef(false);
  const retry=useRef<{encoded:string;id:string}>(undefined);
  const [uncertain,setUncertain]=useState(false);
  const form=useRef<HTMLFormElement>(null);
  const availablePacks=catalog.packs.filter(p=>!p.archived&&catalog.products.some(b=>b.id===p.product_id&&!b.archived));
  const destinations=catalog.destinations.filter(d=>!d.archived);
  const products=catalog.products.filter(b=>!b.archived);
  const move=kind==='out'||kind==='return';
  const ready=kind==='out' ? Boolean(destinations.length&&availablePacks.length) : kind==='pack' ? products.length>0 : true;
  const changeLine=(id:string, data:Partial<DraftLine>)=>setLines(prev=>prev.map(l=>l.key===id?{...l,...data}:l));
  const title=titles[kind];
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(guard.current||!ready) return;
    const current=e.currentTarget;
    const values=Object.fromEntries(new FormData(current).entries());
    let input:Record<string,unknown>={...values};
    if (uncertain && retry.current) input=JSON.parse(retry.current.encoded);
    else if (kind==='out') {
      input={...values,day,at_time:atTime,supplier_id:supplier||null,destination_id:destination,
        lines:lines.map(l=>({pack_id:l.pack_id,quantity:Number(l.quantity),unit_cost:l.unit_cost===''?null:Number(l.unit_cost),cost_basis:l.unit_cost===''?null:l.cost_basis}))};
      if(new Set(lines.map(l=>l.pack_id)).size!==lines.length){setError('Cada apresentação deve aparecer uma vez. Ajuste a quantidade na linha existente.');return;}
    } else if (kind==='return') {
      input={...values,day,at_time:atTime,destination_id:original!.destination_id,original_id:original!.id,
        lines:Object.entries(returns).filter(([,q])=>Number(q)>0).map(([pack_id,q])=>({pack_id,quantity:Number(q)}))};
      if(!(input.lines as unknown[]).length){setError('Informe a quantidade devolvida de pelo menos uma apresentação.');return;}
    } else if (kind==='pack') input={...values,product_id:product,shipping_unit:shippingUnit,unit,content:Number(values.content)};
    else if(kind==='archive') input={entity:props.archive?.entity,id:props.archive?.id};
    const encoded=JSON.stringify(input);
    if(!retry.current||retry.current.encoded!==encoded) retry.current={encoded,id:crypto.randomUUID()};
    const again=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)?.value==='again';
    guard.current=true; setBusy(true);setSaved('');setError('');
    try {
      const id=await beverageSave(props.projectId,retry.current.id,kind,input);
      retry.current=undefined;setUncertain(false);
      await client.invalidateQueries({queryKey:['gastronomia',props.userId,props.projectId]});
      if(again && kind==='out'){
        setLines([line()]);setAtTime(localTime());setSaved('Entrega registrada. Informe os itens da próxima entrega.');
        current.querySelector<HTMLSelectElement>('[aria-label="Apresentação 1"]')?.focus();
      } else props.onSaved(kind,id);
    } catch(cause){
      const message=cause instanceof Error?cause.message:'Falha ao registrar. Tente novamente.';
      setError(message);
      setUncertain(/fetch|network|timeout|response|conexão|gateway/i.test(message));
    } finally{guard.current=false;setBusy(false);}
  }
  const preview=lines.reduce((acc,l)=>{
    const pack=availablePacks.find(p=>p.id===l.pack_id);
    if(!pack)return acc;
    const qty=Number(l.quantity)||0;
    acc[pack.unit]+=qty*pack.content;
    if(l.unit_cost!==''){acc.known=true;acc.cents+=lineCostCents(qty,pack.content,Number(l.unit_cost),l.cost_basis==='conteudo');}
    return acc;
  },{un:0,L:0,known:false,cents:0});
  if(kind==='return'&&original){
    for(const item of original.lines){
      const count=Math.min(item.remaining!,Math.max(0,Number(returns[item.pack_id])||0));
      preview[item.unit]+=count*item.content;
      if(count>0&&item.unit_cost!==null){
        preview.known=true;
        preview.cents+=lineCostCents(item.remaining!,item.content,item.unit_cost,item.cost_basis==='conteudo')-
          lineCostCents(item.remaining!-count,item.content,item.unit_cost,item.cost_basis==='conteudo');
      }
    }
  }
  const textField=(name:string,label:string,required=false,maxLength=160)=><Field title={label}><Input name={name} required={required} maxLength={maxLength} className="h-11 text-base" /></Field>;
  return <Sheet open onOpenChange={open=>{if(!open&&!busy&&!uncertain)props.onClose();}}>
    <SheetContent className="gastro-sheet z-[120] flex h-[100dvh] w-full max-w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg" overlayClassName="z-[119]" onCloseAutoFocus={event=>{event.preventDefault();props.returnFocus();}}>
      <SheetHeader className="border-b p-5 pr-14 text-left">
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription>{original ? original.destination+' · entrega de '+original.day.split('-').reverse().join('/') :
          destination&&move?catalog.destinations.find(d=>d.id===destination)?.name:'Distribuição de bebidas · Fenasoja 2028'}</SheetDescription>
      </SheetHeader>
      <form ref={form} onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
          <fieldset disabled={busy||uncertain} className="grid min-w-0 gap-4">
            {move&&<div className="grid grid-cols-2 gap-3">
              <Field title="Dia da operação"><Input className="min-w-0" type="date" value={day} required onChange={e=>setDay(e.target.value)}/></Field>
              <Field title="Hora"><Input type="time" value={atTime} required onChange={e=>setAtTime(e.target.value)}/></Field>
            </div>}
            {kind==='destination'&&<>
              {textField('name','Nome do destino',true)}
              {textField('park_reference','Referência no parque',true,250)}
              {textField('responsible','Responsável pelo local',true)}
              <Field title="Estrutura vinculada"><select className={selectStyle} name="structure_id"><option value="">Sem vínculo</option>{catalog.structures.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <Field title="Comissão vinculada"><select className={selectStyle} name="commission_id"><option value="">Sem vínculo</option>{catalog.commissions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            </>}
            {kind==='product'&&<>
              {textField('name','Nome da bebida ou marca',true)}
              <Field title="Categoria"><select name="category" className={selectStyle}>{Object.entries(beverageTypes).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
            </>}
            {kind==='pack'&&<>
              <Field title="Bebida"><select required className={selectStyle} value={product} onChange={e=>setProduct(e.target.value)}><option value="">Selecione a bebida</option>{products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              {!products.length&&<Button onClick={()=>props.changeKind('product')} type="button" variant="outline"><Plus/>Cadastrar bebida</Button>}
              {textField('label','Nome da apresentação ou variante',true)}
              <Field title="Unidade de expedição"><select className={selectStyle} value={shippingUnit} onChange={e=>setShippingUnit(e.target.value as ShippingUnit)}>{['fardo','caixa','barril','unidade'].map(v=><option key={v}>{v}</option>)}</select></Field>
              <Field title="Conteúdo por embalagem"><Input required name="content" type="number" inputMode={unit==='un'?'numeric':'decimal'} min={unit==='un'?1:0.001} max={999999999} step={unit==='un'?1:0.001}/></Field>
              <Field title="Medida do conteúdo"><select className={selectStyle} value={unit} onChange={e=>setUnit(e.target.value as Unit)}><option value="un">Unidades</option><option value="L">Litros</option></select></Field>
            </>}
            {kind==='out'&&<>
              <Field title="Destino"><select required className={selectStyle} value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Selecione o destino</option>{destinations.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
              {!destinations.length&&<Button type="button" variant="outline" onClick={()=>props.changeKind('destination')}><Plus/>Cadastrar destino</Button>}
              {!availablePacks.length&&<Button type="button" variant="outline" onClick={()=>props.changeKind(products.length?'pack':'product')}><PackagePlus/>{products.length?'Cadastrar apresentação':'Cadastrar bebida'}</Button>}
              {availablePacks.length>0&&lines.map((l,i)=>{
                const pack=availablePacks.find(p=>p.id===l.pack_id);
                return <div key={l.key} className="grid gap-3 rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center justify-between"><strong>Bebida {i+1}</strong>{lines.length>1&&<Button type="button" className="h-11 w-11" size="icon" variant="ghost" aria-label={'Remover bebida '+(i+1)} onClick={()=>setLines(lines.filter(item=>item.key!==l.key))}><Trash2/></Button>}</div>
                  <Field title="Apresentação"><select aria-label={'Apresentação '+(i+1)} className={selectStyle} required value={l.pack_id} onChange={e=>changeLine(l.key,{pack_id:e.target.value})}>
                    <option value="">Selecione</option>{availablePacks.filter(p=>p.id===l.pack_id||!lines.some(other=>other.pack_id===p.id)).map(p=><option key={p.id} value={p.id}>{products.find(b=>b.id===p.product_id)?.name} · {p.label} · {p.content} {p.unit}/{p.shipping_unit}</option>)}</select></Field>
                  <Field title={'Quantidade de '+(pack?shipping(2,pack.shipping_unit).split(' ')[1]:'embalagens')}><Input required aria-label={'Quantidade '+(i+1)} type="number" inputMode="numeric" min="1" max="1000000" step="1" value={l.quantity} onChange={e=>changeLine(l.key,{quantity:e.target.value})}/></Field>
                  <Field title="Custo informado (R$)"><Input aria-label={'Custo '+(i+1)} type="number" inputMode="decimal" min="0" max="9999999999.9999" step="0.0001" value={l.unit_cost} placeholder="A definir" onChange={e=>changeLine(l.key,{unit_cost:e.target.value})}/></Field>
                  {l.unit_cost!==''&&<Field title="Base do custo"><select className={selectStyle} value={l.cost_basis} onChange={e=>changeLine(l.key,{cost_basis:e.target.value})}><option value="volume">Por {pack?.shipping_unit||'embalagem'}</option><option value="conteudo">Por {pack?.unit==='L'?'litro':'unidade de conteúdo'}</option></select></Field>}
                </div>;
              })}
              {lines.length<availablePacks.length&&<Button type="button" variant="outline" onClick={()=>setLines([...lines,line()])}><Plus/>Adicionar outra bebida</Button>}
              <Field title="Fornecedor cadastrado"><select className={selectStyle} value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Selecionar, se conhecido</option>{supplierCatalog.data?.suppliers.map(s=><option key={s.id} value={s.id}>{s.trade_name||s.name}</option>)}</select></Field>
              {supplierCatalog.isError&&<p className="text-sm" role="status">Erro ao consultar fornecedores. Informe a origem abaixo.</p>}
              {!supplier&&textField('origin','Outra origem (opcional)',false,200)}
            </>}
            {kind==='return'&&original?.lines.filter(l=>l.remaining!>0).map(l=><Field key={l.pack_id} title={l.product+' · '+l.label+' · saldo '+shipping(l.remaining!,l.shipping_unit)}><Input type="number" inputMode="numeric" min="0" max={l.remaining!} step="1" placeholder="0" value={returns[l.pack_id]||''} onChange={e=>setReturns({...returns,[l.pack_id]:e.target.value})}/></Field>)}
            {move&&<>
              {textField('dispatcher',kind==='out'?'Responsável pela saída':'Quem devolveu',true)}
              {textField('recipient','Quem recebeu',true)}
              {textField('invoice','Referência da nota ou comprovante (opcional)',false,120)}
            </>}
            {kind==='archive'&&<p>Arquivar <strong>{props.archive?.name}</strong>? Os lançamentos continuarão disponíveis no histórico.</p>}
          </fieldset>
        </div>
        <div className="shrink-0 space-y-2 border-t bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {move&&<div aria-live="polite" className="flex flex-wrap gap-x-3 text-sm"><strong>{kind==='return'?'Retorno':'Prévia'}</strong><span>{amount(preview.un)} un</span><span>{amount(preview.L)} L</span><span>{preview.known?brl(preview.cents/100):'Custo a definir'}</span></div>}
          {error&&<p role="alert" className="flex items-start gap-2 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0"/>{uncertain?'Confirmação pendente. Repita o envio para conferir a mesma operação. ':''}{error}</p>}
          {saved&&<p role="status" className="flex gap-2 text-sm"><Check className="size-4 shrink-0"/>{saved}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="gastro-primary" disabled={busy||!ready}><Save/>{busy?'Salvando…':uncertain?'Conferir envio':kind==='archive'?'Confirmar arquivo':'Salvar'}</Button>
            {kind==='out'&&!uncertain&&<Button type="submit" value="again" variant="outline" disabled={busy||!ready}>Salvar e lançar outro</Button>}
          </div>
        </div>
      </form>
    </SheetContent>
  </Sheet>;
}
