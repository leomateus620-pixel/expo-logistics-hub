import { CarFront, Copy, Factory, Globe2, MapPin, Sprout, Warehouse } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from '@/hooks/use-toast';
import { getPublicArea, publicAreaUrl } from './publicAreaRegistry';
import type { PublicMapLinkOverview } from './publicMapAdminService';
import { usePublicMapLinks } from './usePublicMapLinks';
import './public-map-links.css';

const sectorIcons: Record<string, { Icon: typeof Warehouse; tone: string } | undefined> = {
  exporural: { Icon: Sprout, tone: 'field' },
  'espaco-automovel': { Icon: CarFront, tone: 'auto' },
  'industria-comercio-servicos-externo': { Icon: Factory, tone: 'industry' },
};

function LinkTile({ link, url }: { link: PublicMapLinkOverview; url: string }) {
  const pavilion = link.scopeKind === 'PAVILION';
  const { Icon, tone } = pavilion ? { Icon: Warehouse, tone: 'pavilion' }
    : sectorIcons[link.slug] ?? { Icon: MapPin, tone: 'field' };
  const label = pavilion ? getPublicArea(link.slug)?.shortName ?? link.displayName : link.displayName;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copiado', description: link.displayName });
    } catch {
      toast({ title: 'Não foi possível copiar', description: 'Abra a área para copiar o endereço no navegador.', variant: 'destructive' });
    }
  };

  return (
    <li className="public-map-links__tile" data-tone={tone}>
      <a href={url} target="_blank" rel="noopener noreferrer"
        aria-label={`Abrir ${link.displayName} em nova aba`} title={link.displayName}>
        <span className="public-map-links__glyph"><Icon aria-hidden="true" /></span>
        <span>{label}</span>
      </a>
      <button type="button" onClick={copy} aria-label={`Copiar link de ${link.displayName}`} title="Copiar link">
        <Copy aria-hidden="true" />
      </button>
    </li>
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
          <DialogDescription>Abra o mapa de uma área ou copie o link para compartilhar.</DialogDescription>
        </header>
        <div className="public-map-links__body"><PublicMapLinkGroups /></div>
      </DialogContent>
    </Dialog>
  );
}
