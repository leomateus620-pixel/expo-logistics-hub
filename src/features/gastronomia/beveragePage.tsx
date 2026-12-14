import { useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useSearchParams } from '@/lib/app-router';
import { Archive, ArrowDownLeft, ArrowUpRight, Beer, ChartNoAxesColumn, Check, ChevronDown, CircleAlert, ClipboardList, Droplets, FileDown, MapPin, Package, PackagePlus, Plus, RotateCcw, Search, Truck, UserRound, Wine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { type MenuProps, exportReport } from './shared';
import {
  amount, beverageHistory, beverageIndicators, beverageKey, beverageRanking, beverageSections, beverageTotals, beverageTypes,
  brl, filterBeverageRows, leaders, loadBeverageReport, shipping, shortDay, useBeverageCatalog, useBeverageReport,
  type BeverageAction, type BeverageCatalog, type BeverageReceipt, type BeverageRow, type Unit,
} from './beverage';
import { BeverageForm, Field } from './beverageForm';

const selectStyle='h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring';
const panel='min-w-0 rounded-xl border bg-card p-4 shadow-sm';
const modes: Record<string,BeverageAction> = {distribuir:'out',retornar:'return',destino:'destination',produto:'product',apresentacao:'pack',arquivar:'archive'};
const modeUrl=(kind:BeverageAction)=>Object.keys(modes).find(key=>modes[key]===kind);
const searchText=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
function Expand({icon,title,children,initial=false}: {icon:ReactNode;title:string;children:ReactNode;initial?:boolean}) {
  return <details className="group min-w-0" open={initial||undefined}>
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg font-semibold focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
      {icon}<span>{title}</span><ChevronDown className="ml-auto size-4 shrink-0 transition group-open:rotate-180"/></summary>
    {children}
  </details>;
}
function ReceiptList({projectId,userId,from,to,id,catalog,product,openReturn}:MenuProps&{id:string;catalog:BeverageCatalog;product:string|null;openReturn:(r:BeverageReceipt)=>void}){
  const [all,setAll]=useState(false);
  const [lo,hi]=all?['','']:[from,to];
  const history=useInfiniteQuery({
    queryKey:[...beverageKey(projectId,userId),'historico',id,lo,hi],meta:{persist:false},initialPageParam:0,
    queryFn:({pageParam})=>beverageHistory(projectId,id,lo,hi,pageParam),
    getNextPageParam:(page,pages)=>page.length===25?pages.length*25:undefined,
  });
  const entries=history.data?.pages.flat().filter(r=>!product||r.lines.some(l=>catalog.packs.find(p=>p.id===l.pack_id)?.product_id===product));
  return <div className="mt-3 space-y-3 border-t pt-3">
    <label className="flex min-h-11 items-center gap-2 text-sm"><input className="size-4" type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>Incluir lançamentos de toda a edição</label>
    {history.isLoading&&<p role="status">Carregando lançamentos…</p>}
    {history.isError&&<p role="alert">Erro ao consultar lançamentos. <Button variant="outline" onClick={()=>history.refetch()}>Tentar novamente</Button></p>}
    {entries?.length===0&&<p className="text-sm">Sem lançamentos para este corte.</p>}
    {entries?.map(r=><article key={r.id} className="grid gap-1 rounded-lg border p-3 text-sm">
      <strong className="flex items-center gap-1.5">{r.direction==='out'?<ArrowUpRight size={17}/>:<ArrowDownLeft size={17}/>}
        {r.direction==='out'?'Saída':'Retorno'} · {shortDay(r.day)} · {r.at_time.slice(0,5)}</strong>
      {r.lines.map(l=><p key={l.pack_id}>{l.product} · {l.label} · {shipping(l.quantity,l.shipping_unit)} × {amount(l.content)} {l.unit} = <strong>{amount(l.quantity*l.content)} {l.unit}</strong>
        {l.cost_brl!==null?' · '+brl(l.cost_brl)+' ('+amount(l.unit_cost!)+' R$/'+(l.cost_basis==='volume'?l.shipping_unit:l.unit)+')':' · Custo a conferir'}</p>)}
      <p>Saída por {r.dispatcher} · recebido por {r.recipient}</p>
      <p>Registrado por {r.actor_name} em {new Date(r.recorded_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</p>
      {r.origin&&<p>Origem · {r.origin}</p>}{r.invoice&&<p>Comprovante · {r.invoice}</p>}
      {r.original_id&&<p className="break-all text-xs">Entrega de origem · {r.original_id}</p>}
      {r.direction==='out'&&r.lines.some(l=>l.remaining!>0)&&<Button variant="outline" className="mt-2 w-fit" onClick={()=>openReturn(r)}><RotateCcw/>Registrar retorno</Button>}
    </article>)}
    {history.hasNextPage&&<Button variant="outline" onClick={()=>history.fetchNextPage()} disabled={history.isFetchingNextPage}>Ver mais lançamentos</Button>}
  </div>;
}
function Ranking({rows,unit,by,choose}: {rows:BeverageRow[];unit:Unit;by:'product'|'destination'|'day';choose:(id:string)=>void}) {
  const list=beverageRanking(rows,by,unit);
  if(by==='day')list.sort((a,b)=>a.id.localeCompare(b.id));
  const max=Math.max(...list.map(r=>Math.abs(r.value)),1);
  return <div className="space-y-1">
    {!list.length&&<p className="py-2 text-sm text-muted-foreground">Sem lançamentos em {unit}.</p>}
    {list.map(r=><button className="block min-h-11 w-full rounded-md px-1 py-1 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" key={r.id} onClick={()=>choose(r.id)}>
      <span className="flex justify-between gap-3 text-sm"><span>{by==='day'?shortDay(r.name):r.name}</span><strong className="shrink-0 tabular-nums">{amount(r.value)} {unit}</strong></span>
      <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full gastro-series" style={{width:(Math.abs(r.value)*100/max)+'%'}}/></span>
    </button>)}
  </div>;
}

export function BeveragePage(props: MenuProps) {
  const [filters,setFilters]=useSearchParams();
  const auth=useAuth();
  const report=useBeverageReport(props.projectId,props.from,props.to,props.userId);
  const catalog=useBeverageCatalog(props.projectId,props.userId);
  const [original,setOriginal]=useState<BeverageReceipt>();
  const [archive,setArchive]=useState<{entity:string;id:string;name:string}>();
  const [draftProduct,setDraftProduct]=useState<string>();
  const [cardHistory,setCardHistory]=useState<string>();
  const [metric,setMetric]=useState<Unit>('un');
  const [notice,setNotice]=useState(''),[error,setError]=useState('');
  const [exporting,setExporting]=useState(false);
  const anchor=useRef<HTMLElement|null>(null), listRef=useRef<HTMLDivElement>(null);
  const destination=filters.get('destino'), product=filters.get('bebida');
  const action=modes[filters.get('acao')||''];
  const query=filters.get('buscaBebida')||'';
  const update=(changes:Record<string,string|null|undefined>,replace=true)=>{
    setFilters(previous=>{
      const next=new URLSearchParams(previous);
      for(const [key,val] of Object.entries(changes)) {if(val)next.set(key,val);else next.delete(key);}
      return next;
    },{replace,preventScrollReset:true});
  };
  const launch=(kind:BeverageAction,id?:string)=>{
    anchor.current=document.activeElement as HTMLElement;
    setNotice('');setError('');update({acao:modeUrl(kind),destinoForm:id||null},false);
  };
  const close=()=>update({acao:null,destinoForm:null});
  const focusOrigin=()=>{if(anchor.current?.isConnected)anchor.current.focus({preventScroll:true});};
  async function pdf(edition:boolean){
    setExporting(true);setError('');
    try{
      const date=edition?'':props.day;
      const raw=await loadBeverageReport(props.projectId,date,date);
      const current=new URLSearchParams(filters);current.delete('diaBebida');
      const operator=auth.user?.user_metadata?.full_name||auth.user?.email||props.userId;
      const labels=[edition?'Edição inteira':shortDay(props.day),catalog.data?.destinations.find(d=>d.id===destination)?.name,catalog.data?.products.find(p=>p.id===product)?.name].filter(Boolean);
      await exportReport({title:'Distribuição de bebidas',projectId:props.projectId,userId:props.userId,period:labels.join(' · '),operator,sections:beverageSections(filterBeverageRows(raw,current))});
    }catch(cause){setError(cause instanceof Error?cause.message:'Erro ao emitir relatório.');}finally{setExporting(false);}
  }
  if(catalog.isError||report.isError)return <div role="alert" className={panel}><CircleAlert className="mb-2"/>Erro ao consultar a distribuição de bebidas. <Button variant="outline" onClick={()=>{catalog.refetch();report.refetch();}}>Tentar novamente</Button></div>;
  if(!catalog.data||!report.data)return <p role="status" className={panel}>Carregando distribuição de bebidas…</p>;
  const data=catalog.data;
  const rows=filterBeverageRows(report.data,filters);
  const indicators=beverageIndicators(rows);
  const drill=filters.get('indicadorBebida');
  const indicator=indicators.find(i=>i.params.indicadorBebida===drill);
  const sourceRows=rows.filter(r=>drill==='destinos'?r.out_packs>0:drill==='custo'?r.known_cost!==null:r.unit===drill);
  const destinations=data.destinations.filter(d=>(!d.archived||report.data.some(r=>r.destination_id===d.id))&&(!destination||d.id===destination)&&
    (!product||rows.some(r=>r.destination_id===d.id))&&searchText([d.name,d.park_reference,d.responsible,data.commissions.find(c=>c.id===d.commission_id)?.name].join(' ')).includes(searchText(query)));
  return <div className="space-y-4">
    {notice&&<p role="status" className="flex items-center gap-2 rounded-lg border bg-card p-3 text-sm"><Check size={17}/>{notice}</p>}
    {error&&<p role="alert" className="rounded-lg border border-destructive p-3 text-sm">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2"><Button className="gastro-primary" onClick={()=>launch('out',destination||undefined)}><Truck/>Distribuir bebidas</Button></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{indicators.map(i=><button type="button" key={i.label} className={panel+' text-left gastro-card-link focus-visible:ring-2 focus-visible:ring-ring'} onClick={()=>{anchor.current=document.activeElement as HTMLElement;update({indicadorBebida:i.params.indicadorBebida},false);}}>
      <span className="block text-sm text-muted-foreground">{i.label}</span><strong className="mt-1 block text-xl tabular-nums">{i.value}</strong></button>)}</div>
    <div className={panel+' grid gap-3 sm:grid-cols-2'}>
      <Field title="Buscar destino"><span className="relative"><Search size={16} className="absolute left-3 top-3.5 text-muted-foreground"/><Input className="h-11 pl-9" value={query} onChange={e=>update({buscaBebida:e.target.value})} placeholder="Nome, local ou comissão"/></span></Field>
      <Field title="Filtrar bebida"><select className={selectStyle} value={product||''} onChange={e=>update({bebida:e.target.value})}><option value="">Todas as bebidas</option>{data.products.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></Field>
      {(destination||filters.get('diaBebida'))&&<div className="sm:col-span-2"><Button variant="outline" onClick={()=>update({destino:null,diaBebida:null})}><RotateCcw/>Limpar filtro · {data.destinations.find(d=>d.id===destination)?.name||shortDay(filters.get('diaBebida')||'')}</Button></div>}
    </div>
    <div id="bebida-destinos" ref={listRef} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Destinos no parque</h2><Button variant="outline" onClick={()=>launch('destination')}><Plus/>Cadastrar destino</Button></div>
      {!destinations.length&&<div className={panel}><MapPin className="mb-2 gastro-ink"/><strong>{data.destinations.length?'Nenhum destino neste filtro':'Nenhum destino cadastrado'}</strong>
        <p className="mt-1 text-sm text-muted-foreground">{data.destinations.length?'Ajuste a busca ou os filtros para localizar o ponto.':'Cadastre o local de suprimento e o responsável para registrar a primeira entrega.'}</p></div>}
      <div className="grid items-start gap-3 lg:grid-cols-2">{destinations.map(d=>{
        const matches=rows.filter(r=>r.destination_id===d.id), total=beverageTotals(matches);
        const opened=cardHistory===d.id;
        return <article key={d.id} className={panel+' space-y-3'}>
          <div className="flex items-start gap-3"><MapPin aria-hidden className="mt-1 size-5 shrink-0 gastro-ink"/><div className="min-w-0"><h3 className="break-words text-lg font-semibold">{d.name}</h3><p className="text-sm">{d.park_reference}</p></div></div>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><UserRound size={16}/>{d.responsible}{d.archived?' · Arquivado':''}</p>
          <div className="rounded-lg bg-muted/55 px-3 py-2 text-sm">{matches.length?<><span className="block text-muted-foreground">Distribuição líquida</span><strong>{amount(total.un)} un · {amount(total.L)} L</strong></>:<span>Sem lançamentos no período</span>}</div>
          <div className="flex flex-wrap gap-2">{!d.archived&&<Button variant="outline" onClick={()=>launch('out',d.id)}><Truck/>Registrar entrega</Button>}
            <Button variant="ghost" aria-expanded={opened} onClick={()=>setCardHistory(opened?'':d.id)}><ClipboardList/>Histórico<ChevronDown className={opened?'rotate-180':''}/></Button></div>
          {opened&&!d.archived&&<Button variant="ghost" onClick={()=>{setArchive({id:d.id,name:d.name,entity:'destination'});launch('archive');}}><Archive/>Arquivar destino</Button>}
          {opened&&<ReceiptList {...props} from={filters.get('diaBebida')||props.from} to={filters.get('diaBebida')||props.to} id={d.id} catalog={data} product={product} openReturn={r=>{setOriginal(r);launch('return',d.id);}}/>}
        </article>;
      })}</div>
    </div>
    <div className={panel}><Expand title="Bebidas e apresentações" icon={<PackagePlus size={19}/>}>
      <div className="space-y-3 border-t pt-3"><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>launch('product')}><Plus/>Cadastrar bebida</Button>
        <Button variant="outline" onClick={()=>launch('pack')}><PackagePlus/>Cadastrar apresentação</Button></div>
        {!data.products.some(p=>!p.archived)&&<p className="text-sm text-muted-foreground">Nenhuma bebida cadastrada.</p>}
        {data.products.filter(p=>!p.archived).map(p=><div key={p.id} className="rounded-lg bg-muted/45 p-3"><strong>{p.name}</strong><p className="text-sm">{beverageTypes[p.category]}</p>
          {data.packs.filter(k=>k.product_id===p.id&&!k.archived).map(k=><div key={k.id} className="flex min-h-11 items-center justify-between gap-2 border-b text-sm"><span>{k.label} · {amount(k.content)} {k.unit}/{k.shipping_unit}</span>
            <Button aria-label={'Arquivar '+k.label} size="icon" variant="ghost" className="h-11 w-11 shrink-0" onClick={()=>{setArchive({id:k.id,name:k.label,entity:'pack'});launch('archive');}}><Archive/></Button></div>)}
          <div className="flex flex-wrap gap-1"><Button variant="ghost" onClick={()=>{setDraftProduct(p.id);launch('pack');}}><Plus/>Vincular apresentação</Button>
            <Button variant="ghost" onClick={()=>{setArchive({id:p.id,name:p.name,entity:'product'});launch('archive');}}><Archive/>Arquivar bebida</Button></div></div>)}
      </div></Expand>
    </div>
    <section id="bebida-ranking" className={panel+' space-y-3'}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold"><ChartNoAxesColumn size={20}/>Distribuição no período</h2>
      <div aria-label="Critério de comparação" className="flex rounded-lg border">{(['un','L'] as const).map(u=><Button key={u} aria-pressed={metric===u} className={metric===u?'bg-muted':''} variant="ghost" onClick={()=>setMetric(u)}>{u==='un'?'Unidades':'Litros'}</Button>)}</div></div>
      <p className="text-sm text-muted-foreground">Critério · saída menos retorno físico em {metric==='un'?'unidades':'litros'}.</p>
      <div className="grid gap-3 md:grid-cols-2">{(['agua','cerveja'] as const).map(c=><div className="rounded-lg bg-muted/45 p-3" key={c}><span className="flex items-center gap-2 text-sm">{c==='agua'?<Droplets size={16}/>:<Beer size={16}/>}Maior destino de {beverageTypes[c].toLocaleLowerCase()}</span><strong>{leaders(rows,c,metric)}</strong></div>)}</div>
      <Expand title="Ranking por bebida" icon={<Wine size={18}/>} initial><Ranking rows={rows} by="product" unit={metric} choose={id=>update({bebida:id})}/></Expand>
      <Expand title="Ranking por destino" icon={<MapPin size={18}/>}><Ranking rows={rows} by="destination" unit={metric} choose={id=>{update({destino:id});setCardHistory(id);listRef.current?.scrollIntoView();}}/></Expand>
      <Expand title="Distribuição por dia" icon={<ChartNoAxesColumn size={18}/>}><Ranking rows={rows} by="day" unit={metric} choose={id=>{update({diaBebida:id});listRef.current?.scrollIntoView();}}/></Expand>
    </section>
    <div className={panel+' flex flex-wrap items-center gap-2'}>{!props.day&&<p className="w-full text-sm">Escolha o dia de lançamento para emitir o PDF diário.</p>}<Button variant="outline" disabled={exporting||!props.day} onClick={()=>pdf(false)}><FileDown/>PDF do dia</Button><Button variant="outline" disabled={exporting} onClick={()=>pdf(true)}><FileDown/>PDF da edição</Button></div>
    {indicator&&<Sheet open onOpenChange={show=>{if(!show)update({indicadorBebida:null});}}>
      <SheetContent className="gastro-sheet z-[120] w-full sm:max-w-lg" overlayClassName="z-[119]" onCloseAutoFocus={e=>{e.preventDefault();focusOrigin();}}>
        <SheetHeader className="pr-8 text-left"><SheetTitle>{indicator.label}</SheetTitle><SheetDescription>{indicator.value} · {shortDay(props.from)} a {shortDay(props.to)}</SheetDescription></SheetHeader>
        {!sourceRows.length&&<p className="mt-4">Sem lançamentos para o indicador.</p>}
        <div className="mt-4 space-y-2">{sourceRows.map(r=><button key={[r.day,r.destination_id,r.product_id,r.shipping_unit,r.unit].join('/')} className={panel+' block w-full text-left focus-visible:ring-2 focus-visible:ring-ring'}
          onClick={()=>{update({indicadorBebida:null,destino:r.destination_id,diaBebida:r.day,bebida:r.product_id});setCardHistory(r.destination_id);requestAnimationFrame(()=>listRef.current?.scrollIntoView());}}>
          <strong>{r.destination} · {r.product}</strong><span className="block text-sm">{shortDay(r.day)} · saída {shipping(r.out_packs,r.shipping_unit)} · retorno {shipping(r.returned_packs,r.shipping_unit)}</span>
          <span className="block text-sm">{amount(r.out_content-r.returned_content)} {r.unit}{r.known_cost!==null?' · '+brl(r.known_cost):''} · Ver lançamentos</span>
        </button>)}</div>
      </SheetContent></Sheet>}
    {action&&(action!=='return'||original)&&(action!=='archive'||archive)&&<BeverageForm key={[props.userId,props.projectId,action].join('-')} {...props} catalog={data} destinationId={(filters.get('destinoForm')||destination)??undefined} productId={draftProduct} archive={archive} original={action==='return'?original:undefined} kind={action} onClose={close} changeKind={k=>update({acao:modeUrl(k)})} returnFocus={focusOrigin}
      onSaved={(kind,id)=>{
        if(kind==='product'){setDraftProduct(id);setNotice('Bebida cadastrada.');update({acao:'apresentacao'});return;}
        if(kind==='pack')setDraftProduct(undefined);
        setNotice(kind==='out'?'Entrega registrada.':kind==='return'?'Retorno registrado.':kind==='archive'?'Cadastro arquivado.':'Cadastro salvo.');
        if(kind==='destination')setCardHistory(undefined);
        close();
      }}/>}
  </div>;
}
