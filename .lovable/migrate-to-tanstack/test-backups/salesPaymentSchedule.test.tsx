import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { paymentErrors, SalesPaymentForm } from '@/features/commercial-map/sales/components/SalesPaymentForm';
import { draftsSumCents, initialSalesPayment } from '@/features/commercial-map/sales/salesInstallments';
import type { SalesPaymentDraft } from '@/features/commercial-map/sales/salesTypes';

const spacesCents = 691_900;
const fees = { adminCents: 101, ppciCents: 302, cleaningCents: 607 };
const totalCents = spacesCents + 1010;

function editor(initial = initialSalesPayment(totalCents), manualScheduleOnly = false) {
  let current = initial;
  const onFeesChange = vi.fn();
  function Editor() {
    const [draft, setDraft] = useState(initial);
    return <SalesPaymentForm value={draft} onChange={(next) => { current = next; setDraft(next); }}
      fees={fees} onFeesChange={onFeesChange} spacesCents={spacesCents} showErrors manualScheduleOnly={manualScheduleOnly} />;
  }
  render(<Editor />);
  return { draft: () => current, onFeesChange };
}

const row = (index: number) => within(screen.getByRole('list', { name: 'Cronograma de parcelas' })).getAllByRole('listitem')[index];
const due = (index: number) => within(row(index)).getByLabelText(/vencimento/i, { selector: 'input' });
const date = (index: number, value: string) => fireEvent.change(due(index), { target: { value } });
const amount = (index: number, cents: number) => fireEvent.change(within(row(index)).getByLabelText('Valor'), { target: { value: String(cents) } });
const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));
const count = (value: string) => fireEvent.change(screen.getByLabelText('Quantidade de parcelas'), { target: { value } });

afterEach(cleanup);

describe('editor de vencimentos do boleto parcelado', () => {
  it('atualiza no lugar, preserva taxas e valores e desfaz só as datas após uma edição de valor', () => {
    const { draft, onFeesChange } = editor();
    amount(1, 40799);
    const before = draft().installments.map((item) => item.amountCents);
    due(0).focus();
    date(0, '2027-01-01');
    expect(due(0)).toHaveFocus();
    expect(due(1)).toHaveValue('2027-02-01');
    expect(due(16)).toHaveValue('2028-05-01');
    expect(screen.getByText('17 parcelas · de 01/01/2027 a 01/05/2028')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('16 vencimentos atualizados. Valores mantidos.');
    expect(draft().installments.map((item) => item.amountCents)).toEqual(before);
    expect(draft().installments[1].manualAmount).toBe(true);
    expect(draft().installments[1].dueDateMode).toBe('MONTHLY');
    expect(screen.getByLabelText('Taxa administrativa')).toHaveValue('1,01');
    expect(onFeesChange).not.toHaveBeenCalled();
    amount(2, 40987);
    click('Desfazer');
    expect(due(0)).toHaveValue('2026-12-05');
    expect(due(16)).toHaveValue('2028-04-05');
    expect(draft().installments[2]).toMatchObject({ amountCents: 40987, manualAmount: true });
  });

  it('segura a sequência enquanto a primeira data está vazia ou inválida', () => {
    const { draft } = editor();
    const initial = draft().installments;
    for (const invalid of ['', '2027-01', '2027-02-29', '12027-02-01']) {
      date(0, invalid);
      expect(draft().installments).toBe(initial);
      expect(due(1)).toHaveValue('2027-01-05');
      expect(due(0)).toHaveAttribute('aria-invalid', 'true');
      expect(paymentErrors(draft(), totalCents).dates).toBeTruthy();
    }
    count('18');
    expect(button('Aplicar parcelas')).toBeDisabled();
    date(0, '2028-01-31');
    expect(due(1)).toHaveValue('2028-02-29');
    expect(due(2)).toHaveValue('2028-03-31');
    expect(paymentErrors(draft(), totalCents).dates).toBeNull();
    click('Desfazer');
    expect(due(0)).toHaveValue('2026-12-05');
  });

  it('espera a confirmação da digitação no campo nativo e desfaz até o último vencimento confirmado', () => {
    const { draft } = editor();
    for (const [key, year] of [['2', '0002'], ['0', '0020'], ['2', '0202'], ['7', '2027']]) {
      fireEvent.keyDown(due(0), { key });
      date(0, `${year}-12-05`);
      expect(due(1)).toHaveValue('2027-01-05');
      expect(paymentErrors(draft(), totalCents).dates).toBeTruthy();
    }
    fireEvent.keyDown(due(0), { key: 'Enter' });
    expect(due(1)).toHaveValue('2028-01-05');
    click('Desfazer');
    expect(due(0)).toHaveValue('2026-12-05');
  });

  it('preserva exceções em conflito, confirma restaurações e desfaz os indicadores', () => {
    const { draft } = editor();
    date(1, '2027-01-20');
    date(4, '2027-04-18');
    expect(due(2)).toHaveValue('2027-02-05');
    expect(within(row(1)).getByText('Personalizada')).toBeVisible();
    date(0, '2027-01-31');
    expect(due(1)).toHaveValue('2027-01-20');
    expect(due(4)).toHaveValue('2027-04-18');
    expect(screen.getByRole('alert')).toHaveTextContent('Ajuste as parcelas em conflito.');
    for (const index of [0, 1, 3, 4]) expect(due(index)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('2 datas personalizadas preservadas.');
    expect(paymentErrors(draft(), totalCents).dates).toMatch(/conflito/);

    fireEvent.click(within(row(1)).getByRole('button', { name: 'Voltar ao mensal' }));
    click('Cancelar');
    expect(due(1)).toHaveValue('2027-01-20');
    fireEvent.click(within(row(1)).getByRole('button', { name: 'Voltar ao mensal' }));
    click('Restaurar');
    expect(due(1)).toHaveValue('2027-02-28');
    expect(due(4)).toHaveValue('2027-04-18');
    click('Restaurar sequência mensal');
    click('Restaurar');
    expect(due(4)).toHaveValue('2027-05-31');
    expect(paymentErrors(draft(), totalCents).dates).toBeNull();
    click('Desfazer');
    expect(due(4)).toHaveValue('2027-04-18');
    expect(within(row(4)).getByText('Personalizada')).toBeVisible();
    expect(due(1)).toHaveValue('2027-02-28');
  });

  it('aplica de 2 a 36 parcelas, mantém as datas retidas e confirma o descarte de ajustes', () => {
    const { draft } = editor();
    date(0, '2027-01-31');
    date(1, '2027-02-25');
    date(2, '2027-03-25');
    amount(3, 99);
    count('2');
    click('Aplicar parcelas');
    expect(draft().installments).toHaveLength(17);
    expect(screen.getByText(/Vencimentos ajustados nas parcelas retiradas/)).toBeVisible();
    click('Substituir ajustes');
    expect(draft().installments).toHaveLength(2);
    expect(due(1)).toHaveValue('2027-02-25');
    count('37');
    expect(button('Aplicar parcelas')).toBeDisabled();
    count('36');
    click('Aplicar parcelas');
    expect(draft().installments).toHaveLength(36);
    expect(due(2)).toHaveValue('2027-03-31');
    expect(due(35)).toHaveValue('2029-12-31');
    expect(draftsSumCents(draft().installments)).toBe(totalCents);
    amount(1, 999);
    click('Redistribuir valores');
    expect(draft().installments[1]).toMatchObject({ dueDate: '2027-02-25', dueDateMode: 'CUSTOM' });
    expect(draft().manualAmounts).toBe(false);
    expect(draftsSumCents(draft().installments)).toBe(totalCents);
  });

  it.each([['Pix à vista', 623619], ['Boleto à vista', totalCents]])('isola %s em um único vencimento', (name, cents) => {
    const { draft } = editor();
    fireEvent.click(screen.getByRole('radio', { name }));
    expect(screen.queryByLabelText('Primeiro vencimento')).toBeNull();
    date(0, '2027-01-01');
    expect(draft().installments).toEqual([{ dueDate: '2027-01-01', amountCents: cents }]);
  });

  it('edita o pacote histórico sem gerar datas nem marcar personalizações', () => {
    const initial = initialSalesPayment(totalCents);
    const { draft } = editor(initial, true);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByLabelText('Primeiro vencimento')).toBeNull();
    date(0, '2027-02-20');
    expect(draft().installments[0].dueDate).toBe('2027-02-20');
    expect(draft().installments.slice(1)).toEqual(initial.installments.slice(1));
    expect(screen.queryByText('Personalizada')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });

  it('preserva datas sem origem registrada até uma restauração explícita', () => {
    const initial = initialSalesPayment(totalCents);
    initial.installments[1] = { dueDate: '2027-02-20', amountCents: initial.installments[1].amountCents };
    const { draft } = editor(initial);
    date(0, '2027-01-01');
    expect(due(1)).toHaveValue('2027-02-20');
    expect(draft().installments[1].dueDateMode).toBeUndefined();
    expect(within(row(1)).queryByText('Personalizada')).toBeNull();
  });
});
