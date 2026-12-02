import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthGuard from '@/components/AuthGuard';
import CapabilityGuard from '@/components/CapabilityGuard';
import LoginPage from '@/pages/LoginPage';

const auth = vi.hoisted(() => ({
  signIn: vi.fn(),
  user: null as null | { id: string },
  loading: false,
  verificationError: false,
  expired: false,
  retryVerification: vi.fn(),
}));
const access = vi.hoisted(() => ({ allowed: false }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('@/hooks/useCapabilities', () => ({
  useCapabilities: () => ({ hasCapability: () => access.allowed, isLoading: false }),
}));

function CurrentLocation() {
  const location = useLocation();
  return <span data-testid="route">{location.pathname + location.search}</span>;
}

function renderRoutes(path: string, state?: unknown) {
  const Internal = () => <p>Portal e Ecossistema</p>;
  const app = () => (
    <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? '?' + path.split('?')[1] : '', state }]}>
      <CurrentLocation />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login/admin" element={<LoginPage />} />
        <Route path="/login/:moduleSlug" element={<LoginPage />} />
        <Route path="/" element={<AuthGuard><Internal /></AuthGuard>} />
        <Route path="/portal" element={<AuthGuard><Internal /></AuthGuard>} />
        <Route path="/admin" element={<AuthGuard><CapabilityGuard capability="test-admin"><h1>Admin protegido</h1></CapabilityGuard></AuthGuard>} />
        <Route path="/cronograma-eventos" element={<AuthGuard><CapabilityGuard capability="cronograma_eventos_access"><h1>Agenda protegida</h1></CapabilityGuard></AuthGuard>} />
        <Route path="/.lovable/oauth/consent" element={<LoginPage technical />} />
        <Route path="/areas/:slug/:token" element={<h1>Consulta pública</h1>} />
      </Routes>
    </MemoryRouter>
  );
  return render(app());
}

beforeEach(() => {
  auth.signIn.mockReset();
  auth.user = null;
  auth.loading = false;
  auth.verificationError = false;
  auth.expired = false;
  access.allowed = false;
});

describe('login global', () => {
  it.each(['/', '/portal?ecossistema=organizacao', '/cronograma-eventos'])('protege %s para visitantes', async (path) => {
    renderRoutes(path);
    expect(await screen.findByRole('heading', { name: 'Entrar no Fenasoja Gestão' })).toBeVisible();
    expect(screen.getByTestId('route')).toHaveTextContent('/login');
    expect(screen.queryByText('Portal e Ecossistema')).toBeNull();
    expect(screen.queryByText('Agenda protegida')).toBeNull();
  });

  it('aguarda a sessão e permite recuperar falhas sem apresentar o portal', () => {
    auth.loading = true;
    const loading = renderRoutes('/portal');
    expect(screen.getByRole('status')).toHaveTextContent('Verificando sua sessão');
    expect(screen.queryByText('Portal e Ecossistema')).toBeNull();
    loading.unmount();
    auth.loading = false;
    auth.verificationError = true;
    renderRoutes('/portal');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(auth.retryVerification).toHaveBeenCalled();
  });

  it('abre o portal com a sessão restaurada sem chamar o login', () => {
    auth.user = { id: 'authorized-user' };
    renderRoutes('/portal?ecossistema=organizacao');
    expect(screen.getByText('Portal e Ecossistema')).toBeVisible();
    expect(auth.signIn).not.toHaveBeenCalled();
  });

  it('retoma um link autorizado e redireciona o negado ao portal', async () => {
    auth.user = { id: 'authorized-user' };
    access.allowed = true;
    const authorized = renderRoutes('/login/cronograma-eventos');
    expect(await screen.findByRole('heading', { name: 'Agenda protegida' })).toBeVisible();
    authorized.unmount();
    access.allowed = false;
    renderRoutes('/login', { returnTo: '/cronograma-eventos' });
    expect(await screen.findByText('Portal e Ecossistema')).toBeVisible();
    expect(screen.getByTestId('route')).toHaveTextContent('/portal');
  });

  it('trata a entrada legada exata de administração com o guard da rota', async () => {
    auth.user = { id: 'authorized-user' };
    access.allowed = true;
    renderRoutes('/login/admin');
    expect(await screen.findByRole('heading', { name: 'Admin protegido' })).toBeVisible();
    expect(screen.getByTestId('route')).toHaveTextContent('/admin');
  });

  it('volta ao portal sem usar destinos externos ou inválidos', async () => {
    auth.user = { id: 'authorized-user' };
    renderRoutes('/login', { returnTo: '//example.invalid/portal' });
    await waitFor(() => expect(screen.getByTestId('route')).toHaveTextContent('/portal'));
  });

  it('usa os campos compatíveis com preenchimento automático e não expõe o erro do provedor', async () => {
    auth.signIn.mockResolvedValue({ error: { message: 'conta inexistente', status: 400 } });
    renderRoutes('/login');
    const email = screen.getByLabelText('E-mail');
    const password = screen.getByLabelText('Senha');
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.change(email, { target: { value: 'check@example.invalid' } });
    fireEvent.change(password, { target: { value: 'synthetic-password' } });
    fireEvent.submit(email.closest('form')!);
    fireEvent.submit(email.closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos.');
    expect(auth.signIn).toHaveBeenCalledOnce();
    expect(password).toHaveValue('');
  });

  it('exibe a expiração e mantém as entradas técnicas e públicas', () => {
    auth.expired = true;
    const expired = renderRoutes('/login');
    expect(screen.getByRole('status')).toHaveTextContent('Sua sessão expirou.');
    expired.unmount();
    const publicArea = renderRoutes('/areas/exemplo/token-de-teste');
    expect(screen.getByRole('heading', { name: 'Consulta pública' })).toBeVisible();
    publicArea.unmount();
    renderRoutes('/.lovable/oauth/consent?authorization_id=fixture');
    expect(screen.getByRole('heading', { name: 'Entrar no Fenasoja Gestão' })).toBeVisible();
    expect(screen.getByTestId('route')).toHaveTextContent('/.lovable/oauth/consent?authorization_id=fixture');
  });
});
