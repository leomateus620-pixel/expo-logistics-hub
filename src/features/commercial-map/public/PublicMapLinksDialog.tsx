import { lazy, Suspense, useState } from 'react';
import { ArrowUpRight, CarFront, Copy, Factory, Globe2, MapPin, MapPinned, QrCode, ChevronDown, Sprout, Warehouse } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from '@/hooks/use-toast';
import { getPublicArea, publicAreaUrl } from './publicAreaRegistry';
import type { PublicMapLinkOverview } from './publicMapAdminService';
import { usePublicMapLinks } from './usePublicMapLinks';
import { getParkPublicationStatus } from './park/parkData';
import { PUBLIC_PARK_URL } from './publicMapHost';
import { PUBLIC_MAP_REVISION_POLL_MS } from './publicRevisionInterval';
import './public-map-links.css';

const ParkQrPanel = lazy(() => import('./ParkQrPanel'));

const sectorIcons: Record<string, { Icon: typeof Warehouse; tone: string } | undefined> = {
  exporural: { Icon: Sprout, tone: 'field' },
  'espaco-automovel': { Icon: CarFront, tone: 'auto' },
  'industria-comercio-servicos-externo': { Icon: Factory, tone: 'industry' },
};

function CopyLinkButton({ url, label }: { url: string; label: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copiado', description: label });
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'Abra o mapa para copiar o endereço no navegador.', variant: 'destructive' });
    }
  };
  return <button type="button" onClick={copy} aria-label={`Copiar link de ${label}`} title="Copiar link"><Copy aria-hidden="true" /></button>;
}

function LinkTile({ link, url }: { link: PublicMapLinkOverview; url: string }) {
  const pavilion = link.scopeKind === 'PAVILION';
  const { Icon, tone } = pavilion ? { Icon: Warehouse, tone: 'pavilion' }
    : sectorIcons[link.slug] ?? { Icon: MapPin, tone: 'field' };
  const label = pavilion ? getPublicArea(link.slug)?.shortName ?? link.displayName : link.displayName;

  return (
    <li className="public-map-links__tile" data-tone={tone}>
      <a href={url} target="_blank" rel="noopener noreferrer"
        aria-label={`Abrir ${link.displayName} em nova aba`} title={link.displayName}>
        <span className="public-map-links__glyph"><Icon aria-hidden="true" /></span>
        <span>{label}</span>
      </a>
      <CopyLinkButton url={url} label={link.displayName} />
    </li>
  );
}

function ParkLinkCard() {
  const [qrOpen, setQrOpen] = useState(false);
  const status = useQuery({
    queryKey: ['public-park-sharing', 'published'],
    queryFn: ({ signal }) => getParkPublicationStatus(signal),
    retry: false,
    gcTime: 0,
    refetchInterval: PUBLIC_MAP_REVISION_POLL_MS,
    meta: { persist: false },
  });
  const published = status.data === true && !status.isError;
  const summary = published ? 'Mapa geral dos setores e pavilhões publicados.'
    : status.isError ? 'Não foi possível verificar a publicação.'
    : status.isPending ? 'Verificando a publicação…' : 'Publicação pausada.';
  const contents = <>
    <span className="public-map-links__glyph"><MapPinned aria-hidden="true" /></span>
    <span className="public-map-links__park-text"><strong>Parque Completo</strong><span>{summary}</span></span>
  </>;

  return (
    <section className="public-map-links__group public-map-links__park-group" aria-label="Mapa geral">
      <div className="public-map-links__park-card">
        {published ? <>
          <a href={PUBLIC_PARK_URL} target="_blank" rel="noopener noreferrer" aria-label="Abrir Parque Completo em nova aba">
            {contents}<ArrowUpRight aria-hidden="true" />
          </a>
          <CopyLinkButton url={PUBLIC_PARK_URL} label="Parque Completo" />
        </> : <>
          <div className="public-map-links__park-state" role="status">{contents}</div>
          {status.isError && <button type="button" onClick={() => void status.refetch()}>Tentar novamente</button>}
        </>}
      </div>
      {published && <details className="public-map-links__qr" onToggle={(event) => setQrOpen(event.currentTarget.open)}>
        <summary><QrCode aria-hidden="true" />QR Code do Parque Completo<ChevronDown aria-hidden="true" /></summary>
        {qrOpen && <Suspense fallback={<p role="status">Preparando consulta…</p>}><ParkQrPanel /></Suspense>}
      </details>}
    </section>
  );
}

function PublicMapLinkGroups() {
  const links = usePublicMapLinks();
  if (links.isError) return (
    <div className="public-map-links__state" role="alert">
      Não foi possível carregar os links.
      <button type="button" onClick={() => void links.refetch()}>Tentar novamente</button>
    </div>
  );
  if (links.isPending) return <p role="status" className="public-map-links__state">Carregando links…</p>;

  const available = links.data.filter((link): link is PublicMapLinkOverview & { token: string } =>
    Boolean(link.isActive && !link.revokedAt && link.token));
  if (!available.length) return <p role="status" className="public-map-links__state">Nenhuma área tem link público ativo.</p>;

  const groups = [
    { title: 'Pavilhões', items: available.filter(link => link.scopeKind === 'PAVILION') },
    { title: 'Áreas externas', items: available.filter(link => link.scopeKind !== 'PAVILION') },
  ];

  return groups.map(({ title, items }) => items.length > 0 && (
    <section key={title} className="public-map-links__group" aria-label={title}>
      <h3>{title}</h3>
      <ul className="public-map-links__grid">
        {items.map(link => <LinkTile key={link.id} link={link} url={publicAreaUrl(link.slug, link.token)} />)}
      </ul>
    </section>
  ));
}

export function PublicMapLinksDialog() {
  return (
    <Dialog>
      <Tooltip><TooltipTrigger asChild><DialogTrigger asChild>
        <button type="button" className="commercial-map-header-links" aria-label="Links públicos">
          <Globe2 aria-hidden="true" />
        </button>
      </DialogTrigger></TooltipTrigger><TooltipContent side="bottom">Links públicos</TooltipContent></Tooltip>
      <DialogContent className="public-map-links w-full max-w-[44rem] gap-0 p-0 sm:p-0" data-commercial-map-escape-priority="true">
        <header className="public-map-links__header">
          <Globe2 aria-hidden="true" />
          <DialogTitle>Links públicos</DialogTitle>
          <DialogDescription>Escolha um mapa para abrir ou copie o link para compartilhar.</DialogDescription>
        </header>
        <div className="public-map-links__body"><PublicMapLinkGroups /><ParkLinkCard /></div>
      </DialogContent>
    </Dialog>
  );
}
