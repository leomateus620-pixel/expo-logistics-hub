// @vitest-environment jsdom

import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { UndatedBoard } from '@/components/cronograma-eventos/CronogramaBoards';
import { resolveCronogramaView } from '@/components/cronograma-eventos/cronogramaViews';
import type { CronogramaEvent } from '@/components/cronograma-eventos/types';
import { buildCronogramaViewSearchParams, partitionCronogramaEvents } from '@/lib/cronograma-timeline';

const today = '2026-11-29';
const base: CronogramaEvent = {
  id: 'dated',
  sourceKey: 'manual-dated',
  title: 'Reunião com data',
  summary: '',
  date: '2026-12-07',
  year: 2026,
  category: 'governanca',
  status: 'planned',
  priority: 'medium',
  kind: 'meeting',
  owner: 'Comissão Central',
  commission: 'Comissão Central',
  location: 'Casa Fenasoja',
  isOfficial: false,
  sourceSheet: 'Cadastro manual',
};
const noDate2028: CronogramaEvent = { ...base, id: 'sem-data-2028', sourceKey: 'manual-sem-data-2028', title: 'Teste sem data', date: null, year: 2028 };
const noDate2027: CronogramaEvent = { ...base, id: 'sem-data-2027', sourceKey: 'manual-sem-data-2027', title: 'Contrato a definir', date: null, year: 2027 };
const noDateDone: CronogramaEvent = { ...base, id: 'sem-data-ok', sourceKey: 'manual-sem-data-ok', title: 'Concluído sem data', date: null, status: 'completed' };
const overdue: CronogramaEvent = { ...base, id: 'atrasado', sourceKey: 'manual-atrasado', title: 'Evento atrasado', date: '2026-11-01' };

describe('eventos sem data em Pendências', () => {
  it('não cria visão separada e guarda a seção Sem data no endereço de Pendências', () => {
    expect(resolveCronogramaView(new URLSearchParams('view=no_date'))).toBe('timeline');
    const next = buildCronogramaViewSearchParams(new URLSearchParams(), 'timeline', 'undated', 'sem-data');
    expect(next.get('view')).toBe('undated');
    expect(next.get('pendencias')).toBe('sem-data');
    expect(buildCronogramaViewSearchParams(next, 'undated', 'calendar').get('pendencias')).toBeNull();
  });

  it('um evento salvo sem data fica no grupo de pendências, fora da linha do tempo', () => {
    const buckets = partitionCronogramaEvents([base, noDate2028, noDateDone], today);
    expect(buckets.undated.map((event) => event.id)).toEqual(['sem-data-2028']);
    expect(buckets.timeline.map((event) => event.id)).toEqual(['dated']);
    expect(buckets.completed.map((event) => event.id)).toEqual(['sem-data-ok']);
  });

  it('a seção Sem data lista por ciclo e deixa de fora eventos com data, atrasados e concluídos', () => {
    render(
      <UndatedBoard
        events={[base, overdue, noDate2027, noDate2028, noDateDone]}
        todayKey={today}
        section="no_date"
        onOpen={vi.fn()}
        onEdit={vi.fn()}
      />,
    );
    const groups = screen.getAllByRole('region', { name: /Sem data · ciclo/ });
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Sem data · ciclo 2028', 'Sem data · ciclo 2027']);
    expect(within(groups[0]).getByText('TESTE SEM DATA')).toBeInTheDocument();
    expect(within(groups[1]).getByText('CONTRATO A DEFINIR')).toBeInTheDocument();
    expect(screen.queryByText('REUNIÃO COM DATA')).not.toBeInTheDocument();
    expect(screen.queryByText('EVENTO ATRASADO')).not.toBeInTheDocument();
    expect(screen.queryByText('CONCLUÍDO SEM DATA')).not.toBeInTheDocument();
  });

  it('mostra as duas contagens e troca de seção pelo seletor', () => {
    const onSectionChange = vi.fn();
    render(
      <UndatedBoard
        events={[base, overdue, noDate2027, noDate2028]}
        todayKey={today}
        onSectionChange={onSectionChange}
        onOpen={vi.fn()}
        onEdit={vi.fn()}
      />,
    );
    expect(screen.getByRole('tab', { name: /Atrasados\s*1/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('EVENTO ATRASADO')).toBeInTheDocument();
    expect(screen.queryByText('TESTE SEM DATA')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Sem data\s*2/ }));
    expect(onSectionChange).toHaveBeenCalledWith('no_date');
  });

  it('mostra o estado vazio quando não há eventos sem data', () => {
    render(<UndatedBoard events={[base]} todayKey={today} section="no_date" onOpen={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText('Nenhum evento sem data')).toBeInTheDocument();
  });
});
