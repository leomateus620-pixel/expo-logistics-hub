import { describe, expect, it } from 'vitest';
import { beverageIndicators, beverageRanking, beverageSections, beverageTotals, filterBeverageRows, leaders, lineCostCents, type BeverageRow } from './beverage';

const water: BeverageRow = {
  day:'2028-05-02',destination_id:'destino-a',destination:'Ponto de teste A',product_id:'agua-a',product:'Água sintética',category:'agua',
  shipping_unit:'fardo',unit:'un',out_packs:4,returned_packs:1,out_content:48,returned_content:12,known_cost:12.34,missing_cost_lines:0,
};
const beer: BeverageRow = {
  ...water, product_id:'chope-a',product:'Chope sintético',category:'chope',shipping_unit:'barril',unit:'L',
  out_packs:1,returned_packs:0,out_content:20.125,returned_content:0,known_cost:null,missing_cost_lines:1,
};
describe('Distribuição física da Gastronomia',()=>{
  it('separa fardos, barris, unidades, litros e valores ausentes entre painel e relatório',()=>{
    const rows=[water,beer];
    expect(beverageTotals(rows)).toMatchObject({un:36,L:20.125,costCents:1234,missing:1,packages:{fardo:3,barril:1}});
    expect(beverageSections(rows)[0].rows).toEqual(expect.arrayContaining(beverageIndicators(rows).map(i=>[i.label,i.value])));
    expect(beverageSections(rows)[1].rows[1][5]).toBe('A conferir');
    expect(beverageRanking(rows,'product','L')).toEqual([{id:'chope-a',name:'Chope sintético',value:20.125}]);
  });
  it('expõe empates e diferencia ausência, saldo zerado e custo zero informado',()=>{
    const tie={...water,destination_id:'destino-b',destination:'Ponto de teste B'};
    expect(leaders([water,tie],'agua','un')).toMatch(/^Empate.*teste A.*teste B.*36 un$/);
    expect(leaders([beer],'agua','un')).toBe('Sem lançamentos');
    const zero={...water,returned_content:48,returned_packs:4,known_cost:0};
    expect(beverageIndicators([zero])[1].value).toBe('0 un');
    expect(beverageIndicators([zero])[3].value).toContain('0,00');
    expect(beverageIndicators([])[1].value).toBe('Sem lançamentos');
  });
  it('arredonda uma única vez o custo estendido por conteúdo ou por embalagem',()=>{
    expect(lineCostCents(2,6,3.3345,true)).toBe(4001);
    expect(lineCostCents(1,6,3.3345,true)).toBe(2001);
    expect(lineCostCents(2,30.125,12.345,false)).toBe(2469);
  });
  it('usa o mesmo filtro de dia, destino e bebida no relatório e nas origens',()=>{
    const secondDay={...water,day:'2028-05-03'};
    const filter=new URLSearchParams('destino=destino-a&bebida=agua-a&diaBebida=2028-05-02');
    const rows=filterBeverageRows([beer,secondDay,water],filter);
    expect(rows).toEqual([water]);
    expect(beverageSections(rows)[1].rows[0].slice(1,5)).toEqual(['Água sintética','4 fardos · 48 un','1 fardo · 12 un','36 un']);
  });
});
