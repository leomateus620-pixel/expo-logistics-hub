import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

export function AuthStatus({ message = 'Verificando sua sessão…' }: { message?: string }) {
  return <main className="grid min-h-[100dvh] place-items-center bg-background p-6 text-center">
    <p role="status" className="text-sm text-muted-foreground">{message}</p>
  </main>;
}

export function SessionVerificationError() {
  const { retryVerification, signOut } = useAuth();
  return <main className="grid min-h-[100dvh] place-items-center bg-background p-6 text-center">
    <section role="alert" className="grid max-w-md gap-4 rounded-2xl border bg-card p-6">
      <h1 className="text-xl font-semibold">Não foi possível verificar sua sessão</h1>
      <p className="text-sm text-muted-foreground">Verifique a conexão e tente novamente.</p>
      <Button className="min-h-11" onClick={retryVerification}>Tentar novamente</Button>
      <Button className="min-h-11" variant="ghost" onClick={() => void signOut()}>Sair</Button>
    </section>
  </main>;
}
