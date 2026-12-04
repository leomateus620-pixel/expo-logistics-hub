import { describe, expect, it } from 'vitest';
import { splitCents, parseMoneyInputToCents, parseReaisInputToCents, salePaymentAmounts } from '@/features/commercial-map/sales/salesMoney';
import {
  buildDraftSchedule, conflictingDueDates, dueDateSnapshot, draftsSumCents, initialSalesPayment, monthlyDueDates,
  redistribute, redistributeAutomatic, rescheduleMonthlyDates, resizeMonthlySchedule,
} from '@/features/commercial-map/sales/salesInstallments';
import { paymentErrors } from '@/features/commercial-map/sales/components/SalesPaymentForm';
import { feesTotalCents } from '@/features/commercial-map/sales/salesTypes';
import { matchesExhibitor } from '@/features/commercial-map/sales/exhibitorService';

describe('checkout: parcelas, taxas e expositores', () => {
  it('entra no pagamento com 17 boletos mensais calculados em centavos sem ação adicional', () => {
    const total = 1_174_700;
    const payment = initialSalesPayment(total);
    expect(payment.paymentMethod).toBe('BOLETO_PARCELADO');
    expect(payment.countInput).toBe('17');
    expect(payment.installments).toHaveLength(17);
    expect(payment.installments[0].dueDate).toBe('2026-12-05');
    expect(payment.installments[16].dueDate).toBe('2028-04-05');
    expect(draftsSumCents(payment.installments)).toBe(total);
    expect(Object.values(paymentErrors(payment, total)).every((error) => error === null)).toBe(true);
    expect(draftsSumCents(redistribute(total + 251, payment.installments))).toBe(total + 251);
  });
  it('sequência mensal no dia 5 a partir de 05/12/2026 sem pular janeiro', () => {
    expect(monthlyDueDates(4)).toEqual(['2026-12-05', '2027-01-05', '2027-02-05', '2027-03-05']);
  });
  it.each([[2027, 28], [2028, 29]])('ajusta fevereiro de %i para o dia %i e retoma o dia 31 em março', (year, day) => {
    expect(monthlyDueDates(4, `${year - 1}-12-31`)).toEqual([
      `${year - 1}-12-31`, `${year}-01-31`, `${year}-02-${day}`, `${year}-03-31`,
    ]);
  });
  it('regenera os 17 vencimentos da simulação e preserva os 691.900 centavos', () => {
    const initial = initialSalesPayment(691_900).installments;
    const installments = rescheduleMonthlyDates(initial, '2027-01-01');
    expect(installments.map((item) => item.dueDate)).toEqual(monthlyDueDates(17, '2027-01-01'));
    expect(installments[16].dueDate).toBe('2028-05-01');
    expect(installments.every((item) => item.amountCents === 40_700)).toBe(true);
    expect(draftsSumCents(installments)).toBe(691_900);
    for (const invalid of ['', '2027-01', '2027-02-29', '2028-04-31']) {
      expect(rescheduleMonthlyDates(installments, invalid)).toBe(installments);
    }
  });
  it('preserva a origem, detecta conflitos e calcula novas posições sem usar a exceção como base', () => {
    const payment = initialSalesPayment(691_901);
    const installments = payment.installments.slice(0, 2);
    installments[1] = { dueDate: '2027-01-15', dueDateMode: 'CUSTOM', amountCents: 22, manualAmount: true };
    const updated = rescheduleMonthlyDates(installments, '2027-01-31');
    expect(updated[1]).toEqual(installments[1]);
    expect([...conflictingDueDates(updated)]).toEqual([0, 1]);
    const resized = resizeMonthlySchedule(691_901, updated, 36);
    expect(resized.map((item) => item.dueDate).slice(0, 3)).toEqual(['2027-01-31', '2027-01-15', '2027-03-31']);
    expect(resized[35].dueDate).toBe('2029-12-31');
    expect(resizeMonthlySchedule(691_901, resized, 2).map((item) => item.dueDate)).toEqual(['2027-01-31', '2027-01-15']);
    expect(draftsSumCents(resized)).toBe(691_901);
    for (const schedule of [redistribute(691_999, updated), redistributeAutomatic(691_999, { ...payment, installments: updated, manualAmounts: true })]) {
      expect(dueDateSnapshot(schedule)).toEqual(dueDateSnapshot(updated));
    }
  });
  it('divide centavos de forma exata e determinística', () => {
    expect(splitCents(100000, 3)).toEqual([33334, 33333, 33333]);
    expect(splitCents(100000, 3).reduce((a, b) => a + b, 0)).toBe(100000);
  });
  it('exemplo integrado: 10.000 + 100 + 200 + 50 = 10.350 em 3 × 3.450', () => {
    const fees = { adminCents: 10000, ppciCents: 20000, cleaningCents: 5000 };
    const total = 1_000_000 + feesTotalCents(fees);
    expect(total).toBe(1_035_000);
    const schedule = buildDraftSchedule(total, monthlyDueDates(3));
    expect(schedule.map((i) => i.amountCents)).toEqual([345000, 345000, 345000]);
    expect(schedule.map((i) => i.dueDate)).toEqual(['2026-12-05', '2027-01-05', '2027-02-05']);
  });
  it('taxas cobradas uma vez, independente da quantidade de lotes', () => {
    expect(feesTotalCents({ adminCents: 10000, ppciCents: 0, cleaningCents: 0 })).toBe(10000);
  });
  it.each([[4, 0, 4], [5, 1, 4], [1_035_005, 103_501, 931_504], [99_999_999_999_995, 10_000_000_000_000, 89_999_999_999_995]])(
    'aplica o desconto ao total de %i centavos com arredondamento único',
    (gross, discount, net) => {
      expect(salePaymentAmounts(gross, true)).toEqual({ grossCents: gross, discountCents: discount, totalCents: net });
      expect(salePaymentAmounts(gross, false)).toEqual({ grossCents: gross, discountCents: 0, totalCents: gross });
    },
  );
  it('redistribui preservando datas personalizadas', () => {
    const drafts = [{ dueDate: '2026-12-10', amountCents: 1 }, { dueDate: '2027-02-20', amountCents: 1 }];
    const out = redistribute(1001, drafts);
    expect(out.map((d) => d.dueDate)).toEqual(['2026-12-10', '2027-02-20']);
    expect(draftsSumCents(out)).toBe(1001);
  });
  it('bloqueia divergência e PIX com mais de uma parcela', () => {
    const base = { countInput: '2', manualAmounts: true };
    expect(paymentErrors({ ...base, paymentMethod: 'BOLETO_PARCELADO', installments: [{ dueDate: '2026-12-05', amountCents: 500 }, { dueDate: '2027-01-05', amountCents: 400 }] }, 1000).sum).toMatch(/Faltam/);
    expect(paymentErrors({ ...base, paymentMethod: 'PIX', installments: [{ dueDate: '2026-12-05', amountCents: 500 }, { dueDate: '2027-01-05', amountCents: 500 }] }, 1000).count).not.toBeNull();
    expect(Object.values(paymentErrors({ ...base, paymentMethod: 'BOLETO_AVISTA', installments: [{ dueDate: '2026-12-05', amountCents: 1000 }] }, 1000)).every((e) => e === null)).toBe(true);
  });
  it('máscara monetária em centavos e busca por documento com/sem máscara', () => {
    expect(parseMoneyInputToCents('1.234,56')).toBe(123456);
    expect(parseMoneyInputToCents('45')).toBe(45);
    const item = { id: '1', name: 'BOTOLI', tradeName: null, documentNumber: '048.675.580-01', phone: '(55) 99969-9631', email: 'a@b.com' };
    expect(matchesExhibitor(item, '04867558001')).toBe(true);
    expect(matchesExhibitor(item, '048.675')).toBe(true);
    expect(matchesExhibitor(item, 'botoli')).toBe(true);
  });
  it('interpreta taxas sem vírgula como reais e mantém centavos explícitos', () => {
    expect(parseReaisInputToCents('45')).toBe(4500);
    expect(parseReaisInputToCents('45,00')).toBe(4500);
    expect(parseReaisInputToCents('45,5')).toBe(4550);
    expect(parseReaisInputToCents('1.234,56')).toBe(123456);
    expect(parseReaisInputToCents('R$ 1.234,56')).toBe(123456);
    expect(parseReaisInputToCents('45,')).toBe(4500);
    expect(parseReaisInputToCents('0')).toBe(0);
    expect(parseReaisInputToCents('')).toBe(0);
    const fees = { adminCents: parseReaisInputToCents('45'), ppciCents: parseReaisInputToCents('12,50'), cleaningCents: parseReaisInputToCents('0') };
    const total = 1_000_000 + feesTotalCents(fees);
    expect(total).toBe(1_005_750);
    const installments = redistribute(total, initialSalesPayment(1_000_000).installments);
    expect(draftsSumCents(installments)).toBe(total);
    expect(Object.values(paymentErrors({ ...initialSalesPayment(total), installments }, total)).every((error) => error === null)).toBe(true);
  });
});
