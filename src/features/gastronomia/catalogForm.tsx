import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDocument, isValidDocument, isValidEmail, isValidPhoneBr, onlyDigits } from '@/features/commercial-map/sales/salesValidation';
import { catalogRpc, supplierName, type CatalogPoint, type CatalogSupplier, type GastroCatalog } from './catalog';

export type CatalogAction = 'cadastrar'|'editar'|'vincular'|'encerrar'|'arquivar';
interface Props { action:CatalogAction; projectId:string; userId:string; day:string; catalog:GastroCatalog; initialPoint?:CatalogPoint; initialSupplier?:CatalogSupplier; onSaved:(another:boolean)=>void; onBusyChange:(busy:boolean)=>void }
type Identity = Pick<CatalogSupplier,'id'|'name'|'trade_name'|'document_number'|'version'>;
const selectClass='h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm';
const fieldClass='grid min-w-0 gap-1.5 text-sm font-medium';
export default function CatalogForm({action,projectId,userId,day,catalog,initialPoint,initialSupplier,onSaved,onBusyChange}:Props) {
  const isProfile=action==='editar'||action==='cadastrar';
  const [form,setForm]=useState(()=>({document_number:initialSupplier?.document_number||'',name:initialSupplier?.name||'',trade_name:initialSupplier?.trade_name||'',
    responsible:initialSupplier?.responsible||'',address:initialSupplier?.address||'',phone:initialSupplier?.phone||'',email:initialSupplier?.email||'',supply_type:initialSupplier?.supply_type||'',
    structure_id:initialPoint?.structure_id||'',lot_id:initialPoint?.id||'',supplier_id:initialSupplier?.id||'',starts_on:day,ends_on:day}));
  const [used,setUsed]=useState<Identity|undefined>(initialSupplier);
  const [error,setError]=useState(''),[saving,setSaving]=useState(false);
  const request=useRef<{key:string;payload:string}|null>(null);
  const busy=useRef(false);
  const cache=useQueryClient();
  function field<K extends keyof typeof form>(key:K,value:string) {setForm(f=>({...f,[key]:value})); setError('');}
  const digits=onlyDigits(form.document_number);
  const lookup=useQuery({queryKey:['gastronomia',userId,projectId,'documento',digits],meta:{persist:false},
    enabled:isProfile&&!initialSupplier&&(digits.length===11||digits.length===14),retry:1,
    queryFn:()=>catalogRpc<Identity|null>('gastro_find_document',{p_project:projectId,p_document:digits})});
  const existing=lookup.data && catalog.suppliers.find(s=>s.id===lookup.data!.id);
  function reuse(person:Identity) {
    setUsed(person); setForm(f=>({...f,...Object.fromEntries(Object.keys(f).filter(k=>k in person).map(k=>[k,person[k as keyof Identity]??''])),
      document_number:person.document_number,supplier_id:person.id}));setError('');
  }
  const selectedPoint=catalog.points.find(p=>p.id===form.lot_id);
  const structures=[...new Map(catalog.points.map(p=>[p.structure_id,p.structure_name])).entries()];
  async function submit(another=false) {
    if(busy.current) return;
    setError('');
    let kind:string, payload:Record<string,unknown>;
    if((form.lot_id || action==='vincular') && action!=='encerrar' && !form.starts_on) {
      setError('Selecione o primeiro dia de responsabilidade pelo ponto.');return;
    }
    if(isProfile) {
      if(lookup.isFetching || (!initialSupplier&&lookup.isError)) {setError('Aguarde a consulta do documento ou tente novamente.'); return;}
      if(lookup.data&&!used){setError('Use o fornecedor existente para continuar.');return;}
      if(!used&&!isValidDocument(digits)){setError('Informe um CPF ou CNPJ válido.');return;}
      if(form.name.trim().length<2||!form.supply_type.trim()){setError('Informe razão social e tipo de fornecimento.');return;}
      if(!isValidEmail(form.email)||(form.phone&&!isValidPhoneBr(form.phone))){setError('Confira o telefone com DDD e o e-mail.');return;}
      if(form.structure_id&&!form.lot_id){setError('Selecione o ponto da estrutura.');return;}
      kind='fornecedor'; payload={...form,document_number:form.document_number,supplier_id:used?.id??null,version:used?.version??0,
        lot_id:form.lot_id||null, expected_link:selectedPoint?.link_id??null};
    } else if(action==='arquivar') {
      kind='arquivar'; payload={supplier_id:initialSupplier?.id,version:initialSupplier?.version};
    } else {
      if(!form.lot_id || (action==='vincular'&&!form.supplier_id)){setError('Selecione fornecedor, estrutura e ponto.');return;}
      kind=action==='encerrar'?'encerrar_vinculo':'vinculo';
      payload={lot_id:form.lot_id,supplier_id:form.supplier_id||null,starts_on:form.starts_on,ends_on:action==='encerrar'?form.ends_on:null,expected_link:selectedPoint?.link_id??null};
    }
    const serialized=JSON.stringify([kind,payload]);
    if(request.current?.payload!==serialized) request.current={key:crypto.randomUUID(),payload:serialized};
    busy.current=true;setSaving(true);onBusyChange(true);
    try {
      await catalogRpc('gastro_save_catalog',{p_project:projectId,p_request:request.current.key,p_kind:kind,p_data:payload});
      await cache.invalidateQueries({queryKey:['gastronomia',userId,projectId]});
      onSaved(another);
    } catch(e){setError(e instanceof Error?e.message:'Erro ao salvar o cadastro. Tente novamente.');}
    finally {busy.current=false;setSaving(false);onBusyChange(false);}
  }
  return <form className="mt-6 grid gap-4" onSubmit={e=>{e.preventDefault();void submit()}}>
    {isProfile && <>
      <label className={fieldClass}>CNPJ ou CPF<Input className="h-11" autoComplete="off" inputMode="numeric" required disabled={!!initialSupplier} value={form.document_number}
        onChange={e=>{setUsed(undefined);field('document_number',formatDocument(e.target.value))}}/></label>
      {lookup.isFetching && <p role="status">Consultando documento…</p>}
      {lookup.isError&&<Button type="button" variant="outline" onClick={()=>void lookup.refetch()}>Tentar consultar documento</Button>}
      {lookup.data&&!used && <div className="rounded-lg border bg-muted/50 p-3"><strong>{lookup.data.trade_name||lookup.data.name}</strong>
        <Button type="button" variant="outline" className="mt-2 min-h-11" onClick={()=>reuse(existing||lookup.data!)}><Check/>Usar fornecedor existente</Button></div>}
      {(['trade_name','name','responsible','address','phone','email','supply_type'] as const).map(k=><label key={k} className={fieldClass}>{({
        trade_name:'Nome fantasia',name:'Razão social',responsible:'Proprietário ou responsável',address:'Endereço do estabelecimento',
        phone:'Telefone com DDD',email:'E-mail',supply_type:'Tipo de fornecimento ou gastronomia'} as const)[k]}
        <Input className="h-11" value={form[k]} maxLength={k==='address'?350:180} type={k==='email'?'email':k==='phone'?'tel':'text'}
          required={k==='name'||k==='supply_type'} onChange={e=>field(k,e.target.value)} /></label>)}
    </>}
    {action==='vincular'&&<label className={fieldClass}>Fornecedor<select className={selectClass} value={form.supplier_id} onChange={e=>field('supplier_id',e.target.value)} required>
      <option value="">Selecione o fornecedor</option>{catalog.suppliers.map(s=><option key={s.id} value={s.id}>{supplierName(s)}</option>)}</select></label>}
    {(isProfile||action==='vincular')&&<>
      <label className={fieldClass}>Estrutura no parque<select className={selectClass} value={form.structure_id} onChange={e=>setForm(f=>({...f,structure_id:e.target.value,lot_id:''}))}>
        <option value="">{isProfile?'Sem novo vínculo':'Selecione a estrutura'}</option>{structures.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
      {form.structure_id&&<label className={fieldClass}>Ponto de operação<select className={selectClass} value={form.lot_id} onChange={e=>field('lot_id',e.target.value)}>
        <option value="">Selecione o ponto</option>{catalog.points.filter(p=>p.structure_id===form.structure_id).map(p=><option key={p.id} value={p.id}>{p.name} · {p.food_type||p.public_identifier}</option>)}</select></label>}
      {form.lot_id&&<><label className={fieldClass}>Início da responsabilidade<Input type="date" className="h-11" required value={form.starts_on} onChange={e=>field('starts_on',e.target.value)}/></label>
        {selectedPoint?.operator_name&&<p className="rounded-lg bg-muted p-3 text-sm">Operador atualmente identificado: <strong>{selectedPoint.operator_name}</strong>. O novo vínculo passa a valer na data selecionada.</p>}</>}
    </>}
    {action==='encerrar'&&<label className={fieldClass}>Último dia sob responsabilidade de {initialPoint?.operator_name}
      <Input type="date" value={form.ends_on} min={initialPoint?.link_since||undefined} required onChange={e=>field('ends_on',e.target.value)}/></label>}
    {action==='arquivar'&&<p>Arquivar {initialSupplier && supplierName(initialSupplier)} encerra sua exibição no cadastro ativo. Seu histórico fica disponível para conferência.</p>}
    {error&&<p role="alert" className="flex gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle className="size-5 shrink-0"/>{error}</p>}
    <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-card py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <Button className="min-h-11 gastro-primary" disabled={saving} type="submit">{saving?<Loader2 className="animate-spin"/>:<Save/>}{saving?'Salvando…':action==='arquivar'?'Confirmar arquivamento':'Salvar'}</Button>
      {(action==='cadastrar'||action==='vincular')&&<Button disabled={saving} type="button" variant="outline" className="min-h-11"
        onClick={e=>{if(e.currentTarget.form?.reportValidity()) void submit(true)}}>Salvar e lançar outro</Button>}
    </div>
  </form>;
}
