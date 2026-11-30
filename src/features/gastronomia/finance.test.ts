import { describe, expect, it } from 'vitest';
import { energyChart } from './dashboardOperationalCharts';
import { chartValue } from './chartTypes';
import { commissionBalance, financeIndicators, financeSections, filterFinance, money, type FinEvent, type FinanceReport, type PointTotal, type VoucherItem } from './finance';

const day='2028-05-01';
const report=():FinanceReport=>({from:day,to:day,events:[],tariffs:[],versions:[],points:[],
  commissions:[{id:'unit',type:'comissao',name:'Unidade sintética',people:[]}]});
const event=(kind:FinEvent['kind'],fields:Partial<FinEvent>):FinEvent=>({
  id:kind,kind,day,recorded_at:day+'T12:00:00Z',consumption_day:null,actor_id:'tester',actor_name:'Operadora QA',
  commission_id:null,person_id:null,lot_id:null,operator_id:null,point_name:null,structure_name:null,operator_name:null,
  responsible:null,note:null,shift:null,source_id:null,superseded:false,items:[],energy:null,...fields,
});
const item=(quantity:number,issue_id:string|null=null):VoucherItem=>({category:'refeicao',quantity,fair_cents:1055,participant_cents:0,issue_id,nominal:{}});
const point=(lot_id:string,credit:number,charged:number,approved_balance:number,pending_days:string[]):PointTotal=>({
  lot_id,operator_id:'same-company',point_name:lot_id,structure_name:'Estrutura QA',operator_name:'Operadora QA',
  credit,charged,balance:credit-charged,approved_balance,pending_days,energy_partial:pending_days.length>0,energy_ready:pending_days.length===0,
});

describe('apuração da Gastronomia',()=>{
  it('conserva as quatro casas da medição na série exibida e exportada',()=>{
    const r=report();
    const energy: NonNullable<FinEvent['energy']> = {
      starts_on:day, ends_on:day, mode:'measured', verification:'approved', meter:'Medidor de teste',
      initial_reader:null, final_reader:null, initial_kwh:0, final_kwh:0.0004, amperes:null,
      connection:null, kwh:0.0004, rate:1.4, calculated_cents:0, charged_cents:0,
    };
    r.events=['leitura-1','leitura-2'].map(id=>event('energy',{id,lot_id:'ponto',operator_id:'fornecedor',energy}));
    const chart=energyChart(r,new URLSearchParams());
    expect(chart.rows[0].values).toEqual([0.0008,null]);
    expect(chartValue(chart.rows[0].values[0],chart.unit)).toBe('0,0008 kWh');
  });
  it('distingue período vazio de zero confirmado e subtotal parcial',()=>{
    const empty=report();
    expect(financeIndicators(empty).every(i=>i.value==='Sem lançamentos')).toBe(true);
    empty.points=[point('Alameda',10840,0,8440,['2028-05-02']), point('Arena',500,750,-250,[])];
    const indicator=(label:string)=>financeIndicators(empty).find(i=>i.label===label)?.value;
    expect(indicator('Fenasoja a pagar')).toBe(money(8440));
    expect(indicator('Fenasoja a receber')).toBe(money(250));
    expect(financeSections(empty,'gastos-por-ponto').find(s=>s.title==='Saldos apurados')?.rows)
      .toEqual([[money(8440),money(250)]]);
    const pending={...empty,points:[{...empty.points[0],energy_partial:false,energy_ready:false,approved_balance:0}]};
    expect(financeIndicators(pending).find(i=>i.label==='Fenasoja a pagar')?.value).toBe('Em apuração');
    const filtered=filterFinance(empty,'gastos-por-ponto',new URLSearchParams('filtro=receber'));
    expect(filtered.points.map(p=>p.lot_id)).toEqual(['Arena']);
  });
  it('vincula identificação tardia ao dia original sem creditar outro recebimento',()=>{
    const r=report();
    r.events=[event('issue',{commission_id:'unit',items:[item(10)]}),event('return',{commission_id:'unit',source_id:'issue',items:[item(2,'issue')]}),
     event('receipt',{day:'2028-05-03',lot_id:'p',items:[item(8)]}),
     event('allocate',{source_id:'receipt',day:'2028-05-03',items:[item(8,'issue')]})];
    expect(commissionBalance(r,'unit')).toMatchObject({issued:10,returned:2,used:8,identified:8,difference:0,value:8440});
    expect(financeIndicators(r).find(i=>i.label==='Crédito de vales conferidos')?.value).toBe('Sem lançamentos');
  });
});
