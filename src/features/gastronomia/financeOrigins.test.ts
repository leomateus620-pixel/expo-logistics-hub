import { describe, expect, it } from 'vitest';
import { financeOrigins, type Selection } from './financeOrigins';
import { type FinEvent, type FinanceReport, type PointTotal, type VoucherItem } from './finance';

const day='2028-05-01',next='2028-05-02';
const unit={id:'comissao-a',name:'Comissão sintética',type:'comissao',people:[]};
const voucher=(quantity:number,issue_id:string|null=null):VoucherItem=>({category:'refeicao',quantity,issue_id,fair_cents:1000,participant_cents:0,nominal:{}});
function event(id:string,kind:FinEvent['kind'],rest:Partial<FinEvent>={}):FinEvent {
  return {id,kind,day,consumption_day:null,recorded_at:day+'T10:00:00Z',actor_id:'qa',actor_name:'Operadora de validação',commission_id:null,
    person_id:null,lot_id:null,operator_id:null,point_name:null,operator_name:null,structure_name:null,responsible:null,note:null,
    shift:null,source_id:null,superseded:false,items:[],energy:null,...rest};
}
const request=(metric:Selection['metric'],rest:Partial<Selection>={}):Selection=>({metric,title:'Origem de teste',value:'',...rest});
const report:FinanceReport={commissions:[unit],events:[],points:[],versions:[],tariffs:[],from:day,to:day};
describe('Origem dos indicadores da Gastronomia',()=>{
  it('associa apenas as linhas da entrega escolhida, inclusive quando a prestação chegar depois do dia original',()=>{
    const events=[
      event('entrega','issue',{commission_id:unit.id,items:[voucher(10)]}),
      event('retorno','return',{commission_id:unit.id,source_id:'entrega',items:[voucher(2,'entrega')]}),
      event('ponto','receipt',{day:next,items:[voucher(3,'entrega'),{...voucher(9,'outra-entrega'),category:'agua'}]}),
      event('identificacao','allocate',{day:next,items:[voucher(5,'entrega')],source_id:'prestacao-anterior'}),
      event('estornado','receipt',{items:[voucher(5,'entrega')],superseded:true}),
    ];
    const r={...report,events};
    const identified=financeOrigins(request('identified'),r,[],[{c:unit}],'refeicao')[0];
    expect(identified.events.map(e=>e.id)).toEqual(['ponto','identificacao']);
    expect(identified.events.flatMap(e=>e.items).map(i=>i.quantity)).toEqual([3,5]);
    const difference=financeOrigins(request('difference'),r,[],[{c:unit}],'refeicao')[0];
    expect(difference.detail).toContain('10 entregues − 2 devolvidos − 8 identificados = 0');
  });
  it('separa crédito com cobertura, dias pendentes e cobrança contabilizada fora do corte',()=>{
    const lot='ponto-a',operator='operador-a';
    const covered=event('prestacao-coberta','receipt',{lot_id:lot,operator_id:operator,items:[voucher(5)]});
    const pending=event('prestacao-pendente','receipt',{lot_id:lot,operator_id:operator,consumption_day:next,items:[voucher(1)]});
    const coverage={id:'cobranca-fora-do-corte',starts_on:day,ends_on:day,accounted_on:next,actor_id:'qa',actor_name:'Operadora',
      recorded_at:next+'T13:00:00Z',kwh:2,mode:'measured' as const,charged_cents:500};
    const total:PointTotal={lot_id:lot,operator_id:operator,point_name:'Ponto',structure_name:'Estrutura',operator_name:'Operador',
      credit:6000,charged:0,balance:6000,approved_balance:5000,pending_days:[next],energy_partial:true,energy_ready:false,coverage:[coverage]};
    const history=[covered,pending];
    const points=[{p:{id:lot,name:'Ponto',structure_name:'Estrutura',operator_id:operator},total,history,readings:[],versions:[]}];
    const r={...report,events:history,points:[total]};
    const approved=financeOrigins(request('payable'),r,points,[])[0];
    expect(approved.events.map(e=>e.id)).toEqual([covered.id]);
    expect(approved.coverage).toEqual([coverage]);
    expect(approved.detail).toMatch(/50,00.*0,00.*50,00/);
    expect(financeOrigins(request('receivable'),r,points,[])).toEqual([]);
    const onlyCharge=financeOrigins(request('charged',{lot,operator}),r,points,[])[0];
    expect(onlyCharge.events).toHaveLength(0);
    expect(onlyCharge.coverage).toEqual([coverage]);
  });
});
