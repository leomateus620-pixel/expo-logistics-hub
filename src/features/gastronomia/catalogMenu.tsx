import { useFinanceReport } from './useFinanceReport';
import { PointPeriodSummary } from './PointPeriodSummary';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Archive, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, Clock3, FileText, GlassWater, History, Link2, MapPin, Navigation, Pencil, Plus, ReceiptText, Store, Unlink, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useCapabilities } from '@/hooks/useCapabilities';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { FoodStructureIcon } from '@/features/commercial-map/components/commercial/FoodStructureIcon';
import CatalogForm, { type CatalogAction } from './catalogForm';
import { catalogBase, catalogIndicators, catalogRpc, changeLabel, currency, dateBr, filterCatalog, incomplete, stageLabel, statusLabel, supplierName, useGastroCatalog, type CatalogChange, type CatalogPoint, type CatalogSection, type CatalogSupplier } from './catalog';
import type { MenuProps } from './shared';

const actions:Record<CatalogAction,string>={cadastrar:'Cadastrar fornecedor',editar:'Completar cadastro',vincular:'Vincular operador',encerrar:'Encerrar vínculo',arquivar:'Arquivar cadastro'};
const touch='min-h-11 h-auto whitespace-normal text-left';
const select='h-11 max-w-full rounded-md border border-input bg-background px-2 text-sm';
function HistoryList({changes}:{changes:CatalogChange[]}) {
  if(!changes.length) return <p className="text-sm text-muted-foreground">Sem alterações registradas neste período.</p>;
  return <ul className="space-y-2">{changes.map(h=><li key={h.id} className="border-l-2 gastro-gold-edge pl-3 text-sm">
    <strong>{changeLabel(h.kind)}</strong><div>{h.source||'Gastronomia'}</div><div>{new Date(h.at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} · {h.actor}</div>
    {(h.starts_on||h.ends_on)&&<span>{h.starts_on&&'Início '+dateBr(h.starts_on)} {h.ends_on&&'Fim '+dateBr(h.ends_on)}</span>}
  </li>)}</ul>;
}
export default function CatalogMenu({menu,projectId,userId,day,from,to}:MenuProps&{menu:CatalogSection}) {
  const {hasCapability}=useCapabilities();
  const positionDay=day || to;
  const catalog=useGastroCatalog(projectId,positionDay,from,to);
  const [params,setParams]=useSearchParams();
  const locationEntry=useLocation();
  const navigate=useNavigate();
  const [restoredGroup,setRestoredGroup]=useState('');
  const restorePoint=useRef<string|null>(null);
  const [notice,setNotice]=useState(''),[formSerial,setFormSerial]=useState(0);
  const trigger=useRef<HTMLElement|null>(null);
  const saving=useRef(false);
  const data=catalog.data;
  const shown=data?filterCatalog(data,menu,params):null;
  const action=params.get('acao')||'', requestedSupplier=params.get('alvoFornecedor')||params.get('fornecedor');
  const supplier=data?.suppliers.find(s=>s.id===requestedSupplier);
  const point=data?.points.find(p=>p.id===(params.get('alvoPonto')||params.get('ponto')));
  const finance=useFinanceReport({projectId,userId,from,to},menu!=='fornecedores'||action==='ficha');
  const formOpen=Object.prototype.hasOwnProperty.call(actions,action);
  const paneOpen=formOpen||action==='historico'||action==='ficha';
  const history=useQuery({queryKey:['gastronomia',userId,projectId,'historico',requestedSupplier],enabled:action==='historico'&&Boolean(requestedSupplier),
    meta:{persist:false},queryFn:async()=>{
      const records:CatalogChange[]=[];
      for(let offset=0; ; offset+=100){
        const page=await catalogRpc<CatalogChange[]>('gastro_catalog_activity',{p_project:projectId,p_from:'2000-01-01',p_to:'2100-12-31',p_supplier:requestedSupplier,p_offset:offset,p_limit:100});
        records.push(...page);
        if(page.length<100) return records;
      }
    }});
  function setFilter(key:string,value:string) {
    const next=new URLSearchParams(params);
    if(value) next.set(key,value); else next.delete(key);
    setParams(next,{replace:true,preventScrollReset:true});
  }
  function open(what:string,target?:{supplier?:string;lot?:string}) {
    if(!paneOpen) trigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const next=new URLSearchParams(params); next.set('acao',what);
    if(target?.supplier) next.set('alvoFornecedor',target.supplier); else next.delete('alvoFornecedor');
    if(target?.lot) {
      next.set('alvoPonto',target.lot);
      const group=data?.points.find(p=>p.id===target.lot)?.structure_id;
      if(group) next.set('grupo',group);
    } else next.delete('alvoPonto');
    setParams(next,{replace:paneOpen,preventScrollReset:true,state:{catalogDrawer:!paneOpen||locationEntry.state?.catalogDrawer===true}});setNotice('');
  }
  function close() {
    if(point){setRestoredGroup(point.structure_id);restorePoint.current=point.id;}
    if(locationEntry.state?.catalogDrawer){navigate(-1);return;}
    const next=new URLSearchParams(params); ['acao','alvoFornecedor','alvoPonto'].forEach(key=>next.delete(key));
    setParams(next,{replace:true,preventScrollReset:true});
  }
  function path(dest:string, filters:Record<string,string>={}) {
    const next=new URLSearchParams();
    ['dia','de','ate','periodo'].forEach(k=>{const v=params.get(k); if(v)next.set(k,v)});
    for(const [k,v] of Object.entries(filters)) next.set(k,v);
    return catalogBase+'/'+dest+'?'+next;
  }
  useEffect(()=>{ if(action==='estruturas') document.getElementById('gastro-catalogo-estruturas')?.focus(); },[action]);
  if(catalog.isLoading) return <p role="status" className="p-4">Carregando cadastros…</p>;
  if(catalog.error||!data||!shown) return <div role="alert" className="rounded-xl border bg-card p-4"><strong>Erro ao consultar o catálogo</strong>
    <p>{catalog.error?.message}</p><Button variant="outline" onClick={()=>void catalog.refetch()}>Tentar novamente</Button></div>;
  const location=menu==='locais', providers=menu==='fornecedores';
  const structureIds=[...new Set(shown.points.map(p=>p.structure_id))];
  const isFiltered=Boolean(params.get('ponto')||params.get('q')||params.get('estrutura')||params.get('fornecedor'));
  const details=(p:CatalogPoint)=><div className="space-y-3 break-words">
    <div><span className="text-sm text-muted-foreground">{p.structure_name} · {p.structure_code}</span><h3 className="text-lg font-semibold">{p.name}</h3>
    <p>{p.public_identifier && <strong>{p.public_identifier} · </strong>}{p.food_type||'Tipo a conferir'}</p></div>
    <div className="text-sm"><span className="text-muted-foreground">Operação no dia · </span><strong>{p.operator_name||'Sem operador identificado'}</strong></div>
    <PointPeriodSummary point={p} query={finance} params={params} returnTo={locationEntry.pathname+locationEntry.search} />
    <details className="gastro-disclosure"><summary><FileText size={17}/>Cadastro, contrato e origem do preço<ChevronDown size={16}/></summary>
    <dl className="grid gap-2 text-sm">
      {p.operator_conflict&&<div className="rounded-lg border gastro-attention p-3"><dt className="flex items-center gap-1 font-semibold"><AlertCircle size={16}/>Vínculo a conciliar</dt>
        <dd>Operacional: {p.operator_name} · Comercial: {p.commercial_operator_name}</dd></div>}
      <div><dt className="text-muted-foreground">Situação comercial</dt><dd>{statusLabel(p)}{p.cession_id&&' · '+(p.cession_beneficiary||'Cessão')}</dd></div>
      <div><dt className="text-muted-foreground">Preço comercial · {stageLabel(p.stage)}</dt><dd>{p.package_role==='COMPONENT'?'Incluído no pacote':currency(p.reference_price)}</dd></div>
      <div><dt className="text-muted-foreground">{p.contract_state==='PENDING_SIGNATURE'?'Negócio em aberto':'Valor contratado'}</dt>
        <dd>{p.package_role==='COMPONENT'?'Sem valor atribuído ao componente':p.cession_id?currency(0):p.contracted==null?'Sem negócio vigente':currency(p.contracted)}</dd></div>
      <div><dt className="text-muted-foreground">Origem do preço</dt><dd>{[p.price_workbook,p.price_sheet,p.price_cell].filter(Boolean).join(' · ')||'Sem referência registrada'}</dd></div>
      <div><dt className="text-muted-foreground">Referência física</dt><dd>{p.physical_reference||p.structure_name} · {p.precision}</dd></div>
      {p.link_since&&<div><dt className="text-muted-foreground">Vigência do vínculo operacional</dt><dd>{dateBr(p.link_since)} até {p.link_until?dateBr(p.link_until):'encerramento'}</dd></div>}
    </dl></details>
    <div className="mt-3 flex flex-wrap gap-1.5">
      <Button asChild variant="outline" className={touch}><Link to={catalogBase+'/mapa-comercial?lote='+p.id}><Navigation/>Ver no mapa 3D</Link></Button>
      {(p.order_id||p.cession_id) && hasCapability('map.view') && (hasCapability('map.manage_sales')||hasCapability('map.manage_contracts'))&&
        <Button asChild variant="outline" className={touch}><Link to={'/mapa-comercial?lote='+p.id}><FileText/>Consultar contrato no mapa</Link></Button>}
      {p.operator_id&&<Button asChild variant="outline" className={touch}><Link to={path('fornecedores',{fornecedor:p.operator_id})}><Users/>Fornecedor</Link></Button>}
      <Button asChild variant="outline" className={touch}><Link to={path('locacoes',{ponto:p.id})}><FileText/>Locação</Link></Button>
      <Button type="button" variant="outline" className={touch} onClick={()=>open('vincular',{lot:p.id,supplier:p.operator_id||undefined})}><Link2/>Vincular operador</Button>
      {p.link_id&&<Button type="button" variant="outline" className={touch} onClick={()=>open('encerrar',{lot:p.id})}><Unlink/>Encerrar vínculo</Button>}
    </div>
    <details className="gastro-disclosure"><summary><History size={17}/>Histórico do ponto<ChevronDown size={16}/></summary>
      <HistoryList changes={data.changes.filter(change=>change.lot_id===p.id)}/></details>
  </div>;
  const providerCard=(s:CatalogSupplier)=>{
    const points=data.points.filter(p=>p.operator_id===s.id||p.commercial_operator_id===s.id);
    return <article key={s.id} className="min-w-0 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-start gap-3"><span className="rounded-lg gastro-icon-tile p-2"><Store/></span>
        <div className="min-w-0 break-words"><h3 className="font-semibold">{supplierName(s)}</h3><p className="text-sm text-muted-foreground">{s.supply_type||[...new Set(points.map(p=>p.food_type).filter(Boolean))].join(' · ')||'Tipo a completar'}</p></div></div>
      <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold">{incomplete(s)?<CircleHelp size={15}/>:<CheckCircle2 size={15}/>}
        {incomplete(s)?'Cadastro a completar':'Cadastro completo'}</p>
      <div className="my-2 grid gap-1 break-words text-sm"><p>{s.trade_name&&s.trade_name!==s.name?s.name+' · ':''}{s.document_number}</p>
        {(s.phone||s.email)&&<p>{[s.phone,s.email].filter(Boolean).join(' · ')}</p>}
        {!points.length&&<p className="flex items-center gap-1"><GlassWater size={16}/>Suprimento sem ponto comercial</p>}
        {points.map(p=><button key={p.id} className="inline-flex min-h-11 items-center gap-2 text-left font-medium text-primary hover:underline" onClick={()=>open('ficha',{lot:p.id})}>
          <MapPin className="size-4 shrink-0"/>{p.structure_name} · {p.name}<ChevronRight className="size-4 shrink-0"/></button>)}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="outline" className={touch} onClick={()=>open('editar',{supplier:s.id})}><Pencil/>Completar cadastro</Button>
        <Button variant="ghost" className={touch} onClick={()=>open('vincular',{supplier:s.id})}><Link2/>Vincular ponto</Button>
        <Button variant="ghost" className={touch} onClick={()=>open('historico',{supplier:s.id})}><History/>Histórico</Button>
      </div>
    </article>;
  };
  return <section className="grid min-w-0 gap-4" aria-label={providers?'Cadastro de fornecedores':location?'Guia do parque':'Locações comerciais'}>
    <div className="flex flex-wrap items-center gap-2">
      {providers?<><Button className="min-h-11 gastro-primary" onClick={()=>open('cadastrar')}><Plus/>Cadastrar fornecedor</Button>
        <Button className={touch} variant="outline" onClick={()=>open('vincular')}><Link2/>Vincular ponto</Button></>:
        <Button className={touch} variant="outline" onClick={()=>open('vincular',{lot:params.get('ponto')||undefined})}><Link2/>Vincular operador</Button>}
    </div>
    {notice&&<p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950"><CheckCircle2 size={16}/>{notice}</p>}
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
      {catalogIndicators(shown).filter(i=>i.menu===menu).map(i=><button key={i.label} className="min-w-0 rounded-xl border bg-card p-3 text-left gastro-card-link"
        onClick={()=>setFilter('situacao',i.params?.situacao||'')}><span className="block text-sm text-muted-foreground">{i.label}</span><strong className="mt-1 block break-words text-lg tabular-nums">{i.value}</strong></button>)}
    </div>
    {!providers&&<div id="gastro-catalogo-estruturas" tabIndex={-1} className="flex min-w-0 flex-wrap gap-2">
      <label className="grid max-w-full gap-1 text-xs font-semibold">Estrutura<select className={select} value={params.get('estrutura')||''} onChange={e=>setFilter('estrutura',e.target.value)}>
        <option value="">Todas as estruturas</option>{[...new Map(data.points.map(p=>[p.structure_id,p.structure_name]))].map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
      {!location&&<><label className="grid gap-1 text-xs font-semibold">Situação<select className={select} value={params.get('situacao')||''} onChange={e=>setFilter('situacao',e.target.value)}>
        <option value="">Todas</option><option value="AVAILABLE">Disponível</option><option value="contratado">Contratado</option><option value="SALE_OPEN">Venda em aberto</option><option value="BLOCKED">Bloqueado</option><option value="UNAVAILABLE">Indisponível / cedido</option>
      </select></label><label className="grid gap-1 text-xs font-semibold">Etapa<select className={select} value={params.get('etapa')||''} onChange={e=>setFilter('etapa',e.target.value)}>
        <option value="">Todas</option><option value="RENOVACAO">Renovação</option><option value="SEGUNDA_ETAPA">Segunda etapa</option><option value="FIXO">Preço por ponto</option></select></label></>}
    </div>}
    {(params.get('situacao')||params.get('ponto')||params.get('fornecedor')||params.get('estrutura')||params.get('etapa'))&&
      <Button variant="outline" className="min-h-11 justify-self-start" onClick={()=>{const next=new URLSearchParams(params);['situacao','ponto','fornecedor','estrutura','etapa'].forEach(k=>next.delete(k));setParams(next)}}>Limpar filtros do cadastro</Button>}
    {!location&&<p className="text-xs text-muted-foreground">Posição comercial atual consultada em {new Date(data.consulted_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}. Vínculos operacionais em {dateBr(positionDay)}.</p>}
    {providers?<div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3">{shown.suppliers.map(providerCard)}</div>:
    <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
      {structureIds.map(id=>{
        const points=shown.points.filter(p=>p.structure_id===id),p=points[0];
        const occupied=points.filter(x=>x.order_id||x.cession_id).length;
        const total=points.filter(x=>x.contract_state!=='PENDING_SIGNATURE').reduce((n,x)=>n+Math.round((x.contracted??0)*100),0)/100;
        return <details key={id+String(isFiltered)} open={isFiltered||params.get('grupo')===id||restoredGroup===id||undefined} className="group min-w-0 rounded-xl border bg-card open:shadow-sm">
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-xl p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
            <span className="rounded-lg gastro-icon-tile p-2"><FoodStructureIcon classification={p.structure_type} className="size-5 shrink-0"/></span>
            <div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{p.structure_name}</h3><p className="mt-1 text-sm text-muted-foreground">
              {points.length} {points.length===1?'ponto':'pontos'} · {location?[...new Set(points.map(x=>x.food_type||'Tipo a conferir'))].join(' · '):occupied+' com ocupação · '+currency(total)+' contratado'}</p>
              {location&&<p className="mt-1 break-words text-sm">{[...new Set(points.map(x=>x.operator_name).filter(Boolean))].join(' · ')||'Operador a identificar'}</p>}</div>
            <ChevronDown aria-hidden="true" className="size-5 shrink-0 group-open:rotate-180"/>
          </summary>
          <ul className="divide-y border-t">{points.map(x=><li key={x.id} className="space-y-2 p-4 text-sm">
            <h4 className="break-words font-semibold">{x.name} · {x.food_type||'Tipo a conferir'}</h4>
            <p>{[x.public_identifier,x.operator_name||'Sem vínculo operacional'].filter(Boolean).join(' · ')}</p>
            {x.operator_conflict ? <p className="gastro-point-state"><AlertCircle size={15}/>Vínculo a conciliar</p> :
              finance.data?.points.some(total=>total.lot_id===x.id&&total.operator_id===x.operator_id&&total.pending_days.length>0) &&
              <p className="gastro-point-state"><Clock3 size={15}/>Energia a conferir</p>}
            {location?<p className="text-muted-foreground">{x.physical_reference||x.structure_name} · {x.precision}</p>:<>
              <p className="flex flex-wrap items-center gap-1.5"><ClipboardCheck size={16}/>{statusLabel(x)} · {stageLabel(x.stage)}</p>
              <p className="tabular-nums">{x.package_role==='COMPONENT'?'Valor incluído no pacote comercial':x.reference_price==null?'Valor de tabela a definir':'Tabela '+currency(x.reference_price)}
                {x.contracted!=null&&' · '+(x.contract_state==='PENDING_SIGNATURE'?'Aberto ':'Contratado ')+currency(x.contracted)}</p></>}
            <Button data-gastro-point={x.id} variant="outline" className={touch} onClick={()=>open('ficha',{lot:x.id})}><ReceiptText/>Ficha do ponto</Button>
          </li>)}</ul>
        </details>;
      })}
    </div>}
    {(providers?!shown.suppliers.length:!shown.points.length)&&<div className="rounded-lg border border-dashed bg-card p-5 text-sm">Nenhum {providers?'fornecedor':'ponto'} encontrado para os filtros selecionados.
      {providers&&<Button className="ml-2 min-h-11" variant="outline" onClick={()=>open('cadastrar')}><Plus/>Cadastrar fornecedor</Button>}</div>}
    <details className="group rounded-xl border bg-card p-3"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
      <History size={18}/>Alterações no período · {shown.changes.length}<ChevronDown className="ml-auto size-4 group-open:rotate-180"/></summary><HistoryList changes={shown.changes}/></details>
    <Sheet open={paneOpen} onOpenChange={v=>{if(!v&&!saving.current) close()}}>
      <SheetContent className="gastro-sheet z-[120] w-full sm:max-w-lg [&>button:last-child]:size-11" overlayClassName="z-[119]" onCloseAutoFocus={e=>{
        e.preventDefault();
        requestAnimationFrame(()=>{
          const button=trigger.current?.isConnected?trigger.current:restorePoint.current
            ?document.querySelector<HTMLElement>(`[data-gastro-point="${CSS.escape(restorePoint.current)}"]`):null;
          button?.focus({preventScroll:true});
        });
      }}>
        <SheetHeader><SheetTitle>{formOpen?actions[action as CatalogAction]:action==='historico'?'Histórico do fornecedor':'Ficha do ponto'}</SheetTitle>
          <SheetDescription>{[supplier&&supplierName(supplier),point&&point.structure_name,day?dateBr(day):null].filter(Boolean).join(' · ')}</SheetDescription></SheetHeader>
        {formOpen&&((action==='editar'||action==='arquivar')&&!supplier||action==='encerrar'&&!point
          ?<p className="mt-6">Registro indisponível neste catálogo.</p>:<CatalogForm key={action+String(requestedSupplier)+String(point?.id)+formSerial} {...{projectId,userId,day,catalog:data,action:action as CatalogAction}}
          initialSupplier={action==='cadastrar'?undefined:supplier} initialPoint={point} onBusyChange={busy=>{saving.current=busy}}
          onSaved={another=>{setNotice('Operação registrada.');if(another){setFormSerial(s=>s+1)}else close()}}/>)}
        {action==='ficha'&&<Button className="mt-2 min-h-11" variant="ghost" onClick={close}><ArrowLeft/>Voltar à lista</Button>}
        {action==='ficha'&&<div className="mt-3">{point?details(point):<p>Ponto indisponível neste catálogo.</p>}</div>}
        {action==='historico'&&<div className="mt-6 space-y-4">{history.isLoading?<p>Carregando histórico…</p>:history.isError?<Button variant="outline" onClick={()=>void history.refetch()}>Erro ao consultar · Tentar novamente</Button>:
        <HistoryList changes={history.data||[]}/>}
        {supplier&&supplier.version>0&&<Button variant="outline" className={touch} onClick={()=>open('arquivar',{supplier:supplier.id})}><Archive/>Arquivar cadastro</Button>}</div>}
      </SheetContent>
    </Sheet>
  </section>;
}
