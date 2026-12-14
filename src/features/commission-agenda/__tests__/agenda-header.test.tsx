import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CalendarDays } from 'lucide-react';
import { MemoryRouter } from '@/lib/app-router-testing';
import { describe, expect, it } from 'vitest';
import { CommissionAgendaPage } from '../components/CommissionAgendaPage';
import { CommissionWorkspaceShell } from '../components/CommissionWorkspaceShell';
import type { AgendaEventViewModel, CommissionUnitViewModel } from '../types';

const event: AgendaEventViewModel = { id: 'test-event', title: 'Reunião de preparação', date: '2026-12-08', status: 'confirmed' };

function renderAgenda(name: string, type: CommissionUnitViewModel['type']) {
  const unit: CommissionUnitViewModel = {
    id: 'unidade-teste', name, type, status: 'active', icon: CalendarDays, basePath: '/comissoes/unidade-teste',
    leads: [], members: [], accentColor: '#F9C121',
  };
  render(<MemoryRouter>
    <CommissionWorkspaceShell unit={unit} section="agenda" navigation={[]}>
      <CommissionAgendaPage unit={unit} events={[event]} todayKey="2026-12-02" canCreate={false} />
    </CommissionWorkspaceShell>
  </MemoryRouter>);
}

describe('cabeçalho compartilhado da Agenda de unidade', () => {
  it.each([
    ['Acolhimento e Bem Comum', 'comissao'],
    ['Assessoria de Imprensa', 'assessoria'],
    ['Soja Store', 'comissao'],
  ] as const)('mostra Agenda com uma única identificação em %s', (name, type) => {
    renderAgenda(name, type);
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([screen.getByRole('heading', { name: 'Agenda' })]);
    expect(screen.getAllByText(name, { exact: true })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Linha do tempo' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Criar evento' })).not.toBeInTheDocument();
  });

  it('expande a busca, mantém o filtro, devolve o foco e alterna de modo', async () => {
    const user = userEvent.setup();
    renderAgenda('Unidade de teste', 'assessoria');
    const toggle = screen.getByRole('button', { name: 'Buscar na agenda' });
    await user.click(toggle);
    const field = screen.getByRole('searchbox');
    await waitFor(() => expect(field).toHaveFocus());
    await user.type(field, 'preparação');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await waitFor(() => expect(toggle).toHaveFocus());
    expect(toggle).toHaveAccessibleName('Buscar na agenda, busca ativa');
    expect(screen.getByRole('button', { name: event.title })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Calendário' }));
    expect(screen.getByRole('button', { name: 'Calendário' })).toHaveAttribute('aria-pressed', 'true');
  });
});
