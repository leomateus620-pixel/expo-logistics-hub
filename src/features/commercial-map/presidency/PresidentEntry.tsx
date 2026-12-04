import { lazy, Suspense, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { presidentPath, usePresidentScopes } from './access';
import type { CommercialMapSegmentId } from '../data/commercialMapSegments';

const PresidentWorkspace = lazy(() => import('./PresidentWorkspace'));
const loading = <p className="p-6" role="status">Verificando o acesso à planta comercial…</p>;

export default function PresidentEntry({ slug, surface, fallback }: {
  slug: CommercialMapSegmentId;
  surface: 'consulta' | 'dashboard';
  fallback?: ReactNode;
}) {
  const access = usePresidentScopes();
  const location = useLocation();
  const [, setParams] = useSearchParams();
  const scope = access.isSuccess && access.data.find(item => item.slug === slug);
  const previous = useRef<string | null>(null);
  const owner = scope ? [access.userId, access.orgId, scope.project_id, scope.commission_id].join('/') : null;
  useLayoutEffect(() => {
    if (access.isPending) return;
    if (previous.current && previous.current !== owner) setParams({}, { replace: true });
    previous.current = owner;
  }, [owner, access.isPending, setParams]);
  if (access.isPending || (!access.isFetchedAfterMount && access.isFetching)) return loading;
  if (!scope || !access.orgId || !access.userId) return fallback ?? <main className="p-6 space-y-3">
    <h1 className="text-xl font-semibold">Dashboard da comissão</h1>
    <p role="status">{access.isError ? 'Não foi possível verificar o acesso.' : 'Esta consulta exige uma atribuição ativa à presidência da comissão.'}</p>
    {access.isError && <button className="min-h-11 underline" onClick={() => void access.refetch()}>Tentar novamente</button>}
    <Link className="block underline" to="/portal">Voltar ao portal</Link>
  </main>;
  if (fallback) {
    const params = new URLSearchParams(location.search);
    const lot = params.get('lote');
    if (lot) {
      params.delete('lote');
      params.set('espaco', lot);
      params.set('ficha', lot);
    }
    return <Navigate replace to={{ pathname: presidentPath(slug, 'consulta'), search: params.toString() }} />;
  }
  return <Suspense fallback={loading}><PresidentWorkspace
    key={[access.userId, access.orgId, scope.project_id, scope.commission_id, slug].join('/')}
    userId={access.userId} orgId={access.orgId} scope={scope} surface={surface} /></Suspense>;
}
