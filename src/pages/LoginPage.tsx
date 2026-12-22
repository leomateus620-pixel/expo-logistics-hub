import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useParams } from '@/lib/app-router';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { FenasojaBrand } from '@/components/brand/FenasojaBrand';
import { FenasojaGoldenSoybean } from '@/components/brand/FenasojaGoldenSoybean';
import { FenasojaSoyField } from '@/components/brand/FenasojaSoyField';
import fenasojaSymbol from '@/assets/brand/fenasoja-symbol-144.webp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { AuthStatus, SessionVerificationError } from '@/features/portal-auth/AuthStatus';
import { legacyLoginDestination, recognizeLoginReturn } from '@/features/portal-auth/loginReturn';
import '@/styles/fenasoja-login.css';

export default function LoginPage({ technical = false }: { technical?: boolean }) {
  const { signIn, user, loading, verificationError, expired } = useAuth();
  const { moduleSlug } = useParams();
  const location = useLocation();
  const pending = useRef(false);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  if (!technical && verificationError) return <SessionVerificationError />;
  if (!technical && loading) return <AuthStatus />;
  if (!technical && user) {
    const state = location.state as { returnTo?: unknown } | null;
    const legacySlug = /^\/login\/admin\/?$/i.test(location.pathname) ? 'admin' : moduleSlug;
    const destination = recognizeLoginReturn(state?.returnTo ?? legacyLoginDestination(legacySlug)) ?? '/portal';
    // Navigate renders nothing while the destination chunk is pending.
    const path = destination.split(/[?#]/, 1)[0];
    const portal = path === '/portal';
    const message = portal ? 'Abrindo o portal…'
      : path.includes('/mapa-comercial') ? 'Abrindo o Mapa Comercial…'
      : path.startsWith('/cronograma-eventos') ? 'Abrindo a Agenda FENASOJA…'
      : path.startsWith('/eventos-restaurante-arena') ? 'Abrindo a Agenda Restaurante e Arena…'
      : 'Abrindo o módulo…';
    return <>
      <Navigate to={destination} replace state={destination === '/portal' ? null : { resumingLogin: true }} />
      <AuthStatus settled scene={portal ? 'portal' : 'session'} message={message} />
    </>;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending.current) return;
    const fields = new FormData(event.currentTarget);
    pending.current = true;
    setSubmitting(true);
    setError('');
    try {
      const { error: authError } = await signIn(String(fields.get('email') ?? ''), String(fields.get('password') ?? ''));
      if (authError) {
        const unavailable = authError.name === 'AuthRetryableFetchError' || (authError.status ?? 0) >= 500;
        setError(unavailable ? 'Não foi possível entrar. Verifique a conexão e tente novamente.' : 'E-mail ou senha inválidos.');
        passwordInput.current?.focus();
      }
    } catch {
      setError('Não foi possível entrar. Tente novamente.');
    } finally {
      if (passwordInput.current) passwordInput.current.value = '';
      pending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <main className="fenasoja-login">
      <FenasojaSoyField className="fenasoja-login__atmosphere" priority />
      <section className="fenasoja-login__panel" aria-labelledby="global-login-title">
        <FenasojaGoldenSoybean className="fenasoja-login__grain" />
        <header className="fenasoja-login__header">
          <FenasojaBrand tone="dark" markSrc={fenasojaSymbol} />
          <h1 id="global-login-title">Entrar no Fenasoja Gestão</h1>
        </header>
        {expired && <p role="status" className="fenasoja-login__notice"><AlertCircle aria-hidden="true" />Sua sessão expirou. Entre novamente para continuar.</p>}
        <form className="grid gap-4" onSubmit={submit} aria-busy={submitting}>
          <div className="grid gap-2">
            <Label htmlFor="login-email">E-mail</Label>
            <Input id="login-email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
              required readOnly={submitting} className="h-12 text-base md:text-base" aria-describedby={error ? 'login-error' : undefined} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="login-password">Senha</Label>
            <div className="relative">
              <Input id="login-password" name="password" ref={passwordInput} type={showPassword ? 'text' : 'password'}
                autoComplete="current-password" required readOnly={submitting} className="h-12 pe-14 text-base md:text-base"
                aria-describedby={error ? 'login-error' : undefined} />
              <Button type="button" variant="ghost" size="icon" className="absolute inset-y-0 end-0 h-12 w-12 rounded-lg"
                aria-label="Mostrar senha" aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
          </div>
          {error && <p id="login-error" role="alert" className="fenasoja-login__notice"><AlertCircle aria-hidden="true" />{error}</p>}
          <Button type="submit" disabled={submitting} size="lg" className="fenasoja-login__submit">
            {submitting && <Loader2 className="motion-safe:animate-spin" aria-hidden="true" />}
            {submitting ? 'Entrando…' : 'Entrar'}
            {!submitting && <ArrowRight aria-hidden="true" />}
          </Button>
        </form>
      </section>
    </main>
  );
}
