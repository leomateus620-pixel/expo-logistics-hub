import { describe, expect, it } from 'vitest';
import { financeIndicators, financeSections, filterFinance, statementSections, type EnergyCoverage, type FinanceReport, type PointTotal, type Statement, type Version } from '@/features/gastronomia/finance';

const bill:EnergyCoverage={id:'leitura-qa',starts_on:'2028-05-01',ends_on:'2028-05-10',accounted_on:'2028-05-10',
  actor_id:'operador-qa',actor_name:'Pessoa conferente QA',recorded_at:'2028-05-10T10:00:00Z',kwh:70,mode:'measured',charged_cents:14000};
const point:PointTotal={lot_id:'ponto',operator_id:'operador',point_name:'Cozinha QA',structure_name:'Alameda QA',operator_name:'Fornecedor QA',
  credit:2400,charged:0,balance:2400,approved_balance:2400,pending_days:[],energy_partial:false,energy_ready:true,coverage:[bill]};
const report:FinanceReport={commissions:[],points:[point],events:[],tariffs:[],versions:[],from:'2028-05-01',to:'2028-05-01'};
const version:Version={event_id:'emissao-qa',lot_id:'ponto',operator_id:'operador',day:report.from,version:1,state:'close',actor:'QA',
  recorded_at:'2028-05-11T12:00:00Z',note:null,reference:null,paid_on:null};
const statement:Statement={...point,day:report.from,actor:version.actor,events:[]};

describe('cobrança contabilizada fora do período',()=>{
  it('apresenta dedução zero e leva ao ponto que justifica essa posição',()=>{
    const indicator=financeIndicators(report).find(i=>i.label==='Energia deduzida');
    expect(indicator?.value).toMatch(/0,00/);
    expect(filterFinance(report,'energia',new URLSearchParams({filtro:'cobrada'})).points).toEqual([point]);
  });
  it('explica o mesmo saldo no PDF corrente e no demonstrativo congelado sem deduzir duas vezes',()=>{
    const current=financeSections(report,'gastos-por-ponto');
    const frozen=statementSections(statement,version);
    for(const sections of [current,frozen]) {
      const detail=sections.find(s=>s.title==='Energia contabilizada fora do período');
      expect(detail?.rows).toHaveLength(1);
      expect(detail?.rows[0]).toContain('10/05/2028');
      expect(detail?.rows[0].join(' ')).toMatch(/140,00.*Pessoa conferente QA/);
      expect(sections[0].rows[0].join(' ')).toMatch(/24,00.*0,00.*24,00/);
    }
    expect(statementSections({...statement,coverage:undefined},version)).toHaveLength(2);
  });
});
