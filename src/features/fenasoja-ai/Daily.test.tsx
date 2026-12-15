import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from '@/lib/app-router-testing';
import Assistant from './Assistant';
import { useConversation, type Conversation } from './useConversation';
import { preferences } from './preferences';
import type { Card, DailySection } from './transport';

vi.mock('./useConversation', () => ({ useConversation: vi.fn() }));
vi.mock('./Orb', () => ({ Sunrise: () => <canvas />, Horizon: () => null }));

const agenda: DailySection = {
  kind: 'agenda',
  title: 'Teste de iluminação',
  detail: 'Pavilhão de demonstração',
  source: 'Agenda Fenasoja',
  date: '2026-12-15',
  start: '13:00',
  period: 'Hoje, 13:00',
  scope: 'Minha agenda',
  action: 'Ver compromisso',
};
const progress: DailySection = {
  kind: 'progress',
  title: 'Situação atual',
  detail: 'Espaços comercializáveis',
  source: 'Dashboard Comercial',
  period: '14 a 15 de dezembro de 2026',
  scope: 'Visão interna',
  action: 'Abrir comercial',
  total: 40,
  sold: 8,
  open: 3,
  available: 16,
  negotiating: 4,
  week: { sales: 1, spaces: 5, opened: 2, previous: 0 },
};
const month: DailySection = {
  kind: 'month',
  title: 'Eventos concluídos',
  detail: 'Participações por comissão',
  period: 'Novembro de 2026',
  scope: 'Eventos visíveis',
  source: 'Agenda Fenasoja',
  action: 'Conferir mês',
  total: 75,
  ranking: 'participations',
  leaders: [
    { name: 'Norte', count: 25 },
    { name: 'Sul', count: 25 },
  ],
};

function assistant(
  sections: DailySection[] = [agenda],
  options: {
    mode?: Conversation['mode'];
    meeting?: boolean;
    empty?: boolean;
    coffee?: true;
    veiled?: boolean;
    busy?: boolean;
    problem?: string;
  } = {},
) {
  const card: Extract<Card, { type: 'daily' }> = {
    type: 'daily',
    headline: 'Léo, bom dia!',
    body: 'Vamos conferir o que vem pela frente?',
    sections,
    coffee: options.coffee,
  };
  const c = {
    reply:
      options.empty || options.veiled
        ? undefined
        : {
            card,
            turnId: 'opening',
            text: card.headline + ' ' + card.body,
            asOf: '2026-12-15T11:47:00Z',
          },
    screen: { map: false },
    mode: options.mode ?? 'welcome',
    pending: options.busy ? 'loading' : 'idle',
    busy: options.busy,
    problem: options.problem,
    retry: vi.fn(),
    visible: true,
    options: preferences('qa'),
    history: [],
    line: '',
    meeting: options.meeting,
    veiled: options.veiled,
    minimize: vi.fn(),
    interrupt: vi.fn(),
    daily: vi.fn(),
    open: vi.fn(),
  };
  vi.mocked(useConversation).mockReturnValue(c as unknown as Conversation);
  const view = render(
    <MemoryRouter initialEntries={['/portal']}>
      <Assistant owner="qa" session="test" org={null} post={vi.fn()} meeting={!!options.meeting} />
    </MemoryRouter>,
  );
  return { c, view };
}

afterEach(() => vi.restoreAllMocks());

describe('Primeira conversa do dia', () => {
  it('mantém o vocativo inteiro sem tirar o foco do Portal ou repetir a legenda', () => {
    const before = document.activeElement;
    const { c } = assistant([agenda], { coffee: true });
    expect(document.activeElement).toBe(before);
    expect(screen.getByRole('heading', { name: 'Léo, bom dia!' })).toBeVisible();
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).not.toHaveTextContent(agenda.title);
    expect(document.querySelector('.fa-steam')).toBeInTheDocument();
    expect(screen.getByText('08:47')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(c.minimize).toHaveBeenCalledOnce();
  });
  it('abre e explica apenas por comandos da seção, sem URL no cartão', () => {
    const { c } = assistant();
    fireEvent.click(screen.getByRole('button', { name: 'Ver compromisso' }));
    fireEvent.click(screen.getByRole('button', { name: 'Me explica' }));
    fireEvent.click(screen.getByRole('button', { name: 'Conversar' }));
    expect(c.daily.mock.calls).toEqual([
      ['open', 0],
      ['explain', 0],
    ]);
    expect(c.open).toHaveBeenCalledOnce();
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('mostra a revalidação antes de navegar e deixa cancelar mesmo sem voz', () => {
    const { c } = assistant([agenda], { busy: true });
    expect(screen.getByText('Conferindo acesso…')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ver compromisso' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Interromper consulta' }));
    expect(c.interrupt).toHaveBeenCalledOnce();
  });
  it('permite nova conferência sem manter o dado visível após falha de rede', () => {
    const { c } = assistant([agenda], { problem: 'Sem conexão.' });
    expect(screen.queryByText(agenda.title)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(c.retry).toHaveBeenCalledOnce();
  });
  it.each(['welcome', 'chat', 'history', 'options'] as const)(
    'mantém %s sem nenhum controle de som ou microfone',
    (mode) => {
      assistant([agenda], { mode });
      expect(
        screen.queryByRole('button', { name: /ouvir|voz|falar|microfone|leitura|ler em voz|som|silenciar/i }),
      ).toBeNull();
      expect(document.querySelector('audio, video')).toBeNull();
      if (mode === 'chat') expect(screen.getByRole('textbox')).toBeEnabled();
      if (mode === 'options') {
        expect(screen.getAllByRole('switch').map((b) => b.getAttribute('aria-label'))).toEqual([
          'Tom neutro',
          'Tom regional',
        ]);
      }
    },
  );
  it('separa estoque e movimentos, mostra os dois totais e permite navegar pelo teclado', async () => {
    const user = userEvent.setup();
    const { c } = assistant([progress, month]);
    expect(screen.getByRole('button', { name: /Comercial.*40 espaços/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText(/1 venda confirmada · 5 espaços/)).toBeInTheDocument();
    expect(screen.getByText(/1 venda a mais/)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /Agenda.*75 eventos/ });
    button.focus();
    await user.keyboard('{Enter}');
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Empate na liderança')).toBeVisible();
    expect(screen.getAllByText('25')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Abrir comercial' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Conferir mês' }));
    expect(c.daily).toHaveBeenCalledWith('open', 1);
    fireEvent.click(screen.getByRole('button', { name: 'Conversar' }));
    expect(c.daily).toHaveBeenCalledWith('explain', 1);
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Conferir mês' })).toBeNull();
  });
  it('mostra o período vazio sem liderança', () => {
    assistant([{ ...month, total: 0, leaders: [], detail: 'Mês sem eventos.' }]);
    expect(screen.getByText('Mês sem eventos.')).toBeVisible();
    expect(screen.queryByText(/liderança/i)).toBeNull();
  });
  it('omite seções, ações e vocativo durante a revalidação', () => {
    assistant([agenda], { veiled: true });
    expect(screen.queryByText(agenda.title)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver compromisso' })).toBeNull();
    expect(screen.queryByText(/bom dia/i)).toBeNull();
  });
  it('oferece a consulta manual sem depender de uma abertura automática', () => {
    const { c } = assistant([], { mode: 'chat', empty: true });
    fireEvent.click(screen.getByRole('button', { name: 'Resumo de hoje' }));
    expect(c.daily).toHaveBeenCalledWith('summary');
  });
});
