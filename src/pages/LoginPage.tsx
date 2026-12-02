import { useRef, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { FenasojaBrand } from '@/components/brand/FenasojaBrand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { AuthStatus, SessionVerificationError } from '@/features/portal-auth/AuthStatus';
import { legacyLoginDestination, recognizeLoginReturn } from '@/features/portal-auth/loginReturn';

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
    return <Navigate to={destination} replace state={destination === '/portal' ? null : { resumingLogin: true }} />;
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
    <main className="grid min-h-[100dvh] place-items-center bg-background px-4 py-8">
      <section className="grid w-full max-w-[26rem] gap-6 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8" aria-labelledby="global-login-title">
        <header className="grid gap-5">
          <FenasojaBrand tone="light" subtitle="Gestão" />
          <h1 id="global-login-title" className="text-2xl font-semibold tracking-tight text-foreground">Entrar no Fenasoja Gestão</h1>
        </header>
        {expired && <p role="status" className="rounded-lg bg-muted p-3 text-sm text-foreground">Sua sessão expirou. Entre novamente para continuar.</p>}
        <form className="grid gap-5" onSubmit={submit} aria-busy={submitting}>
          <div className="grid gap-2">
            <Label htmlFor="login-email">E-mail</Label>
            <Input id="login-email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
              required readOnly={submitting} className="h-12 rounded-lg text-base" aria-describedby={error ? 'login-error' : undefined} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="login-password">Senha</Label>
            <div className="relative">
              <Input id="login-password" name="password" ref={passwordInput} type={showPassword ? 'text' : 'password'}
                autoComplete="current-password" required readOnly={submitting} className="h-12 rounded-lg pe-14 text-base"
                aria-describedby={error ? 'login-error' : undefined} />
              <Button type="button" variant="ghost" size="icon" className="absolute inset-y-0 end-0 h-12 w-12 rounded-lg"
                aria-label="Mostrar senha" aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
          </div>
          {error && <p id="login-error" role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={submitting} className="h-12 rounded-lg">
            {submitting && <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
            {submitting ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      </section>
    </main>
  );
}
