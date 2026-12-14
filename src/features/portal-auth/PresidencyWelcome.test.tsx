import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { MemoryRouter } from '@/lib/app-router-testing';
import { expect, it } from 'vitest';
import { resolveCommissionRouteModule } from '@/modules/commissions/officialCommissionCatalog';
import { PresidencyWelcome } from './PresidencyWelcome';
import { startPasswordWelcome } from './session';

const destinations = ['acolhimento-e-bem-comum', 'assessoria-de-marketing'].map((slug) => {
  const module = resolveCommissionRouteModule(slug)!;
  return { unitId: slug, name: module.name, module, path: module.basePath + '/dashboard' };
});

function Portal({ ready, otherDialog = false }: { ready: boolean; otherDialog?: boolean }) {
  const launcher = useRef<HTMLButtonElement>(null);
  return <MemoryRouter>
    <button ref={launcher}>Ecossistema</button>
    {otherDialog && <aside role="dialog" aria-modal="true" aria-label="Outro painel" />}
    <PresidencyWelcome sessionId="explicit-login" orgId="org" ready={ready}
      returnFocus={launcher} destinations={destinations} />
  </MemoryRouter>;
}

it('aguarda a abertura e outros modais, oferece todos os módulos e retorna o foco uma única vez', async () => {
  startPasswordWelcome('explicit-login');
  const user = userEvent.setup();
  const view = render(<Portal ready={false} />);
  screen.getByRole('button', { name: 'Ecossistema' }).focus();
  expect(screen.queryByText('Boas-vindas ao Fenasoja Gestão')).toBeNull();
  view.rerender(<Portal ready otherDialog />);
  expect(screen.queryByText('Boas-vindas ao Fenasoja Gestão')).toBeNull();
  view.rerender(<Portal ready />);
  const card = await screen.findByRole('dialog', { name: 'Boas-vindas ao Fenasoja Gestão' });
  expect(within(card).getAllByRole('link', { name: /Acessar meu módulo/ })).toHaveLength(2);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Ecossistema' })).toHaveFocus());
  view.unmount();
  render(<Portal ready />);
  expect(screen.queryByRole('dialog')).toBeNull();
});
