import { incomplete, type CatalogPoint, type CatalogSection, type GastroCatalog } from './catalog';
import type { ChartFilter, ChartOption, OperationChart } from './chartTypes';

function selector(params:URLSearchParams,key:string,label:string,options:ChartOption[]):ChartFilter {
  const selected=params.get(key);
  return {key,label,options,value:options.some(o=>o.value===selected)?selected!:options[0].value};
}

function groupPoints(points:CatalogPoint[]) {
  const groups=new Map<string,{id:string;name:string;points:CatalogPoint[]}>();
  for(const point of points) {
    const group=groups.get(point.structure_id)??{id:point.structure_id,name:point.structure_name,points:[]};
    group.points.push(point);
    groups.set(group.id,group);
  }
  return Array.from(groups.values()).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}

function valueOf(points:CatalogPoint[],key:'reference_price'|'contracted'):number|null {
  if(points.some(point=>point[key]==null&&point.package_role!=='COMPONENT'&&!point.cession_id)) return null;
  return points.reduce((cents,point)=>cents+Math.round((point[key]??0)*100),0)/100;
}

export function catalogChart(menu:CatalogSection,data:GastroCatalog,params:URLSearchParams):OperationChart {
  const at=data.consulted_at?new Date(data.consulted_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'';
  const source='Catálogo comercial e vínculos da Gastronomia · posição comercial atual'+(at?' consultada em '+at:'')+'.';
  if(menu==='fornecedores') {
    const view=selector(params,'forVista','Agrupar fornecedores por',[
      {value:'vinculo',label:'Vínculo com ponto'},{value:'cadastro',label:'Completude do cadastro'},
    ]);
    const linked=new Set(data.points.flatMap(p=>[p.operator_id,p.commercial_operator_id]).filter(Boolean));
    const groups=view.value==='vinculo'?[
      {id:'vinculado',label:'Vinculados a ponto',count:data.suppliers.filter(s=>linked.has(s.id)).length},
      {id:'suprimento',label:'Somente suprimento',count:data.suppliers.filter(s=>!linked.has(s.id)).length},
    ]:[
      {id:'completo',label:'Cadastro completo',count:data.suppliers.filter(s=>!incomplete(s)).length},
      {id:'incompleto',label:'A completar',count:data.suppliers.filter(incomplete).length},
    ];
    return {title:'Fornecedores por '+(view.value==='vinculo'?'vínculo':'completude'),description:'Cada empresa participa uma vez, inclusive quando opera vários pontos.',
      kind:'donut',unit:'fornecedores',series:['Fornecedores'],filters:[view],source,empty:'Sem fornecedores na edição.',
      rows:data.suppliers.length?groups.map(g=>({id:g.id,label:g.label,values:[g.count],params:{situacao:g.id}})):[]};
  }
  const rental=menu==='locacoes';
  const groups=groupPoints(data.points);
  const structure=selector(params,rental?'locEstrutura':'parqueEstrutura','Estrutura',[
    {value:'todas',label:'Todas as estruturas'},...groups.map(g=>({value:g.id,label:g.name})),
  ]);
  const view=rental?selector(params,'locVista','Comparar',[
    {value:'situacao',label:'Pontos por situação'},{value:'valor',label:'Valores comerciais'},
  ]):selector(params,'parqueVista','Comparar',[
    {value:'localizacao',label:'Precisão da localização'},{value:'operador',label:'Vínculo com operador'},
  ]);
  const visible=groups.filter(g=>structure.value==='todas'||structure.value===g.id);
  const rows=visible.map(g=>{
    let values:(number|null)[];
    if(rental) {
      const available=g.points.filter(p=>p.status==='AVAILABLE'&&!p.order_id);
      const contracted=g.points.filter(p=>p.order_id&&p.contract_state!=='PENDING_SIGNATURE');
      values=view.value==='valor'?[valueOf(available,'reference_price'),valueOf(contracted,'contracted')]:
        [available.length,contracted.length,g.points.length-available.length-contracted.length];
    } else {
      const known=g.points.filter(p=>view.value==='localizacao'?p.precision==='Marcador do ponto':p.operator_id&&!p.operator_conflict);
      values=[known.length,g.points.length-known.length];
    }
    return {id:g.id,label:g.name,values,params:{estrutura:g.id}};
  });
  const money=rental&&view.value==='valor';
  const series=rental?(money?['Tabela dos disponíveis','Contratado por item']:['Disponíveis','Contratados','Demais situações']):
    view.value==='localizacao'?['Marcador individual','Âncora da estrutura']:['Vínculo identificado','Vínculo a conferir'];
  return {title:rental?'Locações por estrutura':'Localização e operadores por estrutura',description:rental?
    money?'Valores comerciais vigentes em reais. Itens com preço pendente aparecem a conferir.':'Contagem de pontos ativos por situação comercial.':
    view.value==='localizacao'?'Precisão disponível para encontrar os pontos no mapa.':'Pontos com operador identificado ou com vínculo pendente de conferência.',
    kind:money?'bars':'stacked',unit:money?'BRL':'pontos',series,rows,filters:[structure,view],source,
    empty:'Sem pontos ativos na estrutura selecionada.'};
}
