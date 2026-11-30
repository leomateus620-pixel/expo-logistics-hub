import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { gastroRpc, type ReportSection } from './shared';

export type CatalogSection = 'fornecedores'|'locacoes'|'locais';
export type CatalogPoint = {
  id:string; name:string; entity_id:string; public_identifier:string; food_type:string|null; display_order:number;
  structure_id:string; structure_name:string; structure_code:string; structure_type:string; physical_reference:string; precision:string;
  status:string; package_role:string|null; reference_price:number|null; contracted:number|null; stage:string|null; contract_state:string|null;
  price_workbook:string|null; price_sheet:string|null; price_cell:string|null; order_id:string|null; cession_id:string|null;
  cession_beneficiary:string|null; operator_id:string|null; operator_name:string|null; commercial_operator_id:string|null;
  commercial_operator_name:string|null; operator_conflict:boolean; link_id:string|null; link_since:string|null; link_until:string|null;
  updated_at:string;
};
export type CatalogSupplier = {
  id:string; name:string; trade_name:string|null; document_number:string; phone:string|null; email:string|null;
  responsible:string|null; address:string|null; supply_type:string|null; version:number; updated_at:string|null;
};
export type CatalogChange = {id:string; source?:string; kind:string; at:string; actor:string; actor_id:string; supplier_id:string|null;
  lot_id:string|null; starts_on:string|null; ends_on:string|null};
export type GastroCatalog = {points:CatalogPoint[]; suppliers:CatalogSupplier[]; changes:CatalogChange[]; consulted_at:string};
export const catalogBase = '/comissoes/gastronomia';
export const currency = (value:number|null|undefined) => value==null ? 'Valor a definir' : value.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const dateBr = (day:string) => day.slice(0,10).split('-').reverse().join('/');
export const stageLabel = (stage:string|null) => stage==='RENOVACAO'?'Renovação':stage==='SEGUNDA_ETAPA'?'Segunda etapa':'Preço por ponto';
export const statusLabel = (p:CatalogPoint) => p.cession_id ? 'Cedido' : p.package_role==='COMPONENT' ? 'Incluído na locação' :
  ({AVAILABLE:'Disponível',SOLD:'Contratado',SALE_OPEN:'Venda em aberto',BLOCKED:'Bloqueado',UNAVAILABLE:'Indisponível',
    RESERVED:'Reservado',IN_NEGOTIATION:'Em negociação'}[p.status]??p.status);
export const supplierName = (s:CatalogSupplier) => s.trade_name || s.name;
export const incomplete = (s:CatalogSupplier) => !s.name || !s.responsible || !s.address || !s.supply_type || (!s.email && !s.phone);
export const searchKey = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export const catalogRpc = gastroRpc;
export async function fetchCatalog(project:string,day:string,from?:string,to?:string) {
  const size=100;
  const catalog:GastroCatalog={points:[],suppliers:[],changes:[],consulted_at:''};
  for(let offset=0; ; offset+=size) {
    const page=await catalogRpc<GastroCatalog>('gastro_catalog',{p_project:project,p_day:day,p_offset:offset,p_limit:size});
    catalog.points.push(...page.points); catalog.suppliers.push(...page.suppliers); catalog.consulted_at=page.consulted_at;
    if(page.points.length<size && page.suppliers.length<size) break;
  }
  if(from && to) {
    for(let offset=0; ; offset+=size) {
      const page=await catalogRpc<CatalogChange[]>('gastro_catalog_changes',{p_project:project,p_from:from,p_to:to,p_offset:offset,p_limit:size});
      catalog.changes.push(...page);
      if(page.length<size) break;
    }
  }
  return catalog;
}
export function useGastroCatalog(projectId:string,day:string,from?:string,to?:string) {
  const {user}=useAuth();
  return useQuery({queryKey:['gastronomia',user?.id,projectId,'catalogo',day,from,to],enabled:Boolean(projectId&&day&&user),
    queryFn:()=>fetchCatalog(projectId,day,from,to), meta:{persist:false},retry:1});
}
function linkedPoints(c:GastroCatalog,id:string) {
  return c.points.filter(p=>p.operator_id===id||p.commercial_operator_id===id);
}
export function filterCatalog(c:GastroCatalog,menu:CatalogSection,params:URLSearchParams) {
  const query=searchKey(params.get('q')||'').trim(), structure=params.get('estrutura'),status=params.get('situacao'),stage=params.get('etapa');
  const supplierId=params.get('fornecedor'), pointId=params.get('ponto');
  const suppliers=c.suppliers.filter(s=>{
    const points=linkedPoints(c,s.id);
    const numeric=query.replace(/\D/g,'');
    const matches=!query || searchKey([s.name,s.trade_name,s.supply_type,s.document_number,...points.map(p=>[p.name,p.structure_name,p.food_type].join(' '))].join(' ')).includes(query)
      || (numeric.length>=3 && s.document_number.replace(/\D/g,'').includes(numeric));
    return (!supplierId||s.id===supplierId) && (!pointId||points.some(p=>p.id===pointId))
      && (menu!=='fornecedores'|| (matches && (!status || (status==='completo' ? !incomplete(s) : status==='incompleto' ? incomplete(s) : status==='suprimento' ? points.length===0 : points.length>0))));
  });
  const points=c.points.filter(p=>(!structure||structure===p.structure_id) && (!pointId||p.id===pointId)
    && (!supplierId||[p.operator_id,p.commercial_operator_id].includes(supplierId)) && (menu==='fornecedores'
      ? suppliers.some(s=>s.id===p.operator_id||s.id===p.commercial_operator_id)
      : (!query||searchKey([p.name,p.food_type,p.structure_name,p.public_identifier,p.operator_name,p.commercial_operator_name,p.physical_reference].join(' ')).includes(query))
       && (!stage||stage===(p.stage??'FIXO'))
       && (!status || (status==='pendente' ? !p.operator_id || p.operator_conflict : status==='contratado' ? Boolean(p.order_id)&&p.contract_state!=='PENDING_SIGNATURE' : status===p.status))));
  const visibleSupplierIds=new Set(suppliers.map(s=>s.id)), visiblePoints=new Set(points.map(p=>p.id));
  const filtered=Boolean(query||structure||status||stage||supplierId||pointId);
  const changes=c.changes.filter(h=>{
    if(!filtered) return menu==='fornecedores'?Boolean(h.supplier_id):Boolean(h.lot_id);
    return Boolean(h.lot_id&&visiblePoints.has(h.lot_id)||menu==='fornecedores'&&h.supplier_id&&visibleSupplierIds.has(h.supplier_id));
  });
  return {...c,suppliers,points,changes};
}
export function catalogIndicators(c:GastroCatalog) {
  const {points,suppliers}=c;
  const linked=suppliers.filter(s=>linkedPoints(c,s.id).length>0).length;
  const available=points.filter(p=>p.status==='AVAILABLE'), priced=available.filter(p=>p.reference_price!=null);
  const contracted=points.filter(p=>p.order_id&&p.contract_state!=='PENDING_SIGNATURE');
  const sum=(xs:CatalogPoint[],key:'reference_price'|'contracted')=>xs.reduce((t,p)=>t+Math.round((p[key]??0)*100),0)/100;
  const item=(menu:CatalogSection,label:string,value:number|string,params?:Record<string,string>)=>({menu,label,value:String(value),params});
  return [
    item('fornecedores','Fornecedores ativos',suppliers.length),
    item('fornecedores','Vinculados a ponto',linked,{situacao:'vinculado'}),
    item('fornecedores','Somente suprimento',suppliers.length-linked,{situacao:'suprimento'}),
    item('fornecedores','Cadastros a completar',suppliers.filter(incomplete).length,{situacao:'incompleto'}),
    item('locacoes','Pontos disponíveis',available.length,{situacao:'AVAILABLE'}),
    item('locacoes','Pontos contratados',contracted.length,{situacao:'contratado'}),
    item('locacoes','Tabela dos disponíveis',!priced.length&&available.length?'Valor a definir':currency(sum(priced,'reference_price'))+(priced.length<available.length?' · parcial':''),{situacao:'AVAILABLE'}),
    item('locacoes','Valor contratado',currency(sum(contracted,'contracted')),{situacao:'contratado'}),
    item('locais','Estruturas com pontos',new Set(points.map(p=>p.structure_id)).size),
    item('locais','Pontos no parque',points.length),
    item('locais','Vínculos a conferir',points.filter(p=>!p.operator_id||p.operator_conflict).length,{situacao:'pendente'}),
  ];
}
export function catalogSections(c:GastroCatalog,menu?:string):ReportSection[] {
  const source=c.consulted_at?'Posição comercial atual consultada em '+new Date(c.consulted_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Posição comercial atual';
  const sections:ReportSection[]=[];
  if(!menu||menu==='fornecedores') sections.push({title:'Fornecedores',source:'Expositores vigentes e cadastros da Gastronomia · '+source,columns:['Fornecedor','Tipo','Pontos','Cadastro'],
    rows:c.suppliers.map(s=>[supplierName(s),s.supply_type||'A completar',linkedPoints(c,s.id).map(p=>p.structure_name+' · '+p.name).join(', ')||'Suprimento',incomplete(s)?'A completar':'Completo'])});
  if(!menu||menu==='locacoes') sections.push({title:'Locações comerciais',source:'Itens comerciais e preço vigente por ponto · '+source,
    columns:['Estrutura / ponto','Situação','Etapa','Tabela','Contratado'],rows:c.points.map(p=>[p.structure_name+' · '+p.name,statusLabel(p),stageLabel(p.stage),
     p.package_role==='COMPONENT'?'No pacote':currency(p.reference_price),p.cession_id?currency(0):p.package_role==='COMPONENT'?'No pacote':p.contracted==null?'Sem negócio':p.contract_state==='PENDING_SIGNATURE'?'Em aberto · '+currency(p.contracted):currency(p.contracted)])});
  if(!menu||menu==='locais') sections.push({title:'Locais',source:'Lotes ativos e âncoras do Mapa Comercial · '+source,columns:['Estrutura / ponto','Tipo','Operador','Localização'],
    rows:c.points.map(p=>[p.structure_name+' · '+p.name,p.food_type||'A conferir',p.operator_name||'Sem vínculo',p.precision])});
  sections.push({title:'Alterações de cadastro no período',source:'Auditoria da Gastronomia e do Mapa Comercial',columns:['Data','Fonte / ação','Fornecedor / ponto','Registrado por'],
    rows:c.changes.map(h=>[dateBr(h.at),(h.source||'Gastronomia')+' · '+changeLabel(h.kind),c.points.find(p=>p.id===h.lot_id)?.name || c.suppliers.find(s=>s.id===h.supplier_id)?.name || h.supplier_id || h.lot_id || 'Edição',h.actor])});
  return sections;
}
export const changeLabel=(kind:string)=>({fornecedor:'Cadastro atualizado',vinculo:'Vínculo iniciado',encerrar_vinculo:'Vínculo encerrado',calendario:'Calendário atualizado',arquivar:'Cadastro arquivado',
  LOT_SALE_OPEN:'Venda em aberto',LOT_SALE_CONFIRMED:'Assinatura confirmada',LOT_SOLD:'Venda registrada',LOT_SALE_CANCELLED:'Venda cancelada',
  LOT_SALE_REVERTED:'Venda revertida',SALE_EXHIBITOR_EDITED:'Expositor atualizado',CONTRACT_UPLOADED:'Contrato anexado',
  LOT_STATUS_CHANGED:'Situação comercial alterada',price_override_set:'Preço comercial alterado'}[kind]||kind);
