import { describe, expect, it } from 'vitest';
import { catalogIndicators, catalogSections, filterCatalog, type CatalogPoint, type CatalogSupplier, type GastroCatalog } from '@/features/gastronomia/catalog';

const one:CatalogSupplier={id:'a',name:'Empresa sintética A',trade_name:'Água QA',document_number:'04.252.011/0001-10',
  supply_type:'Alimentação',responsible:'Responsável QA',address:null,phone:null,email:null,version:1,updated_at:null};
const point:CatalogPoint={id:'p',name:'Sanduíche QA',entity_id:'e',public_identifier:'QA-P',food_type:'Lanche',display_order:1,
  structure_id:'s',structure_name:'Alameda QA',structure_code:'QA',structure_type:'FOOD_AREA',physical_reference:'Portão QA',precision:'Âncora da estrutura',
  status:'SOLD',package_role:null,reference_price:2001.21,contracted:1550.51,stage:'RENOVACAO',contract_state:'SIGNED',
  price_workbook:null,price_cell:null,price_sheet:null,order_id:'order',cession_id:null,cession_beneficiary:null,
  operator_id:'a',operator_name:'Água QA',commercial_operator_id:'a',commercial_operator_name:'Água QA',operator_conflict:false,
  link_id:null,link_since:null,link_until:null,updated_at:'2028-06-04T15:02:00Z'};
const catalog:GastroCatalog={suppliers:[one,{...one,id:'b',trade_name:'Fornecedor de suprimentos QA'}],points:[
  point,{...point,id:'q',package_role:'COMPONENT',contracted:null,status:'BLOCKED'},
  {...point,id:'r',status:'SALE_OPEN',contract_state:'PENDING_SIGNATURE',contracted:128.01},
  {...point,id:'z',status:'AVAILABLE',contract_state:null,order_id:null,operator_id:null,commercial_operator_id:null,reference_price:null,contracted:null},
],changes:[],consulted_at:'2028-06-04T19:20:00Z'};
describe('posição conhecida do catálogo da Gastronomia',()=>{
  it('preserva os itens de preço e a situação comercial ao agrupar a carteira',()=>{
    const metrics=Object.fromEntries(catalogIndicators(catalog).map(i=>[i.label,i.value]));
    expect(metrics['Pontos contratados']).toBe('2');
    expect(metrics['Valor contratado']).toMatch(/1\.550,51/);
    expect(metrics['Tabela dos disponíveis']).toBe('Valor a definir');
    expect(metrics['Vinculados a ponto']).toBe('1');
    expect(metrics['Somente suprimento']).toBe('1');
    const report=catalogSections(catalog,'locacoes')[0];
    expect(report.rows[1][4]).toBe('No pacote');
    expect(report.rows[2][4]).toMatch(/Em aberto/);
  });
  it('busca por nome, ponto, grafia sem acento e documento normalizado',()=>{
    for(const q of ['Alameda','sanduiche','agua']) expect(filterCatalog(catalog,'locais',new URLSearchParams({q})).points.length).toBeGreaterThan(0);
    expect(filterCatalog({...catalog,suppliers:[one]},'fornecedores',new URLSearchParams({q:'04252011000110'})).suppliers).toEqual([one]);
    expect(filterCatalog(catalog,'locais',new URLSearchParams({ponto:'q'})).points.map(p=>p.id)).toEqual(['q']);
    expect(filterCatalog(catalog,'locacoes',new URLSearchParams({situacao:'contratado'})).points.map(p=>p.id)).toEqual(['p','q']);
  });
});

import { catalogChart } from '@/features/gastronomia/dashboardCatalogCharts';

describe('gráficos de posição do catálogo',()=>{
  it('conta cada fornecedor uma vez e abre as mesmas empresas ao selecionar a categoria',()=>{
    const data={...catalog,suppliers:[one,{...one,id:'b',name:'Fornecedor completo',responsible:'Pessoa QA',address:'Rua QA',phone:'5599999999'}]};
    for(const view of ['vinculo','cadastro']) {
      const chart=catalogChart('fornecedores',data,new URLSearchParams({forVista:view}));
      expect(chart.rows.map(row=>row.values[0])).toEqual([1,1]);
      for(const row of chart.rows) expect(filterCatalog(data,'fornecedores',new URLSearchParams(row.params)).suppliers).toHaveLength(row.values[0]!);
    }
  });
  it('distingue preço pendente, componente no pacote e valor contratado',()=>{
    const chart=catalogChart('locacoes',catalog,new URLSearchParams({locVista:'valor'}));
    expect(chart.unit).toBe('BRL');
    expect(chart.rows[0].values).toEqual([null,1550.51]);
    expect(chart.source).toContain('posição comercial atual');
    expect(catalogChart('locacoes',catalog,new URLSearchParams()).rows[0].values).toEqual([1,2,1]);
  });
  it('separa precisão individual e âncora e abre a estrutura correspondente',()=>{
    const data={...catalog,points:[point,{...point,id:'outra',precision:'Marcador do ponto',operator_conflict:true}]};
    for(const view of ['localizacao','operador']) {
      const [row]=catalogChart('locais',data,new URLSearchParams({parqueVista:view})).rows;
      expect(row.values).toEqual([1,1]);
      expect(filterCatalog(data,'locais',new URLSearchParams(row.params)).points).toHaveLength(2);
    }
  });
  it('inclui o arquivamento autorizado mesmo após o cadastro sair da lista de ativos',()=>{
    const history={source:'Gastronomia',id:'arqQA',kind:'arquivar',at:'2028-02-01',actor:'QA',actor_id:'u',supplier_id:'arquivado',lot_id:null,starts_on:null,ends_on:null};
    const data={...catalog,changes:[history]};
    expect(filterCatalog(data,'fornecedores',new URLSearchParams()).changes).toEqual([history]);
    expect(filterCatalog(data,'locacoes',new URLSearchParams()).changes).toEqual([]);
  });
});
