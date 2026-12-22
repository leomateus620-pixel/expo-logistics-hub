import { PUBLIC_MAP_CANONICAL_ORIGIN, PUBLIC_PARK_URL } from '../publicMapHost';
import shareImage from '@/assets/public-share/parque-fenasoja-3d.jpg.asset.json';

/** Identidade pública do parque: usada no HTML inicial (prévias de link) e na aba do navegador. */
export const PARK_SHARE_TITLE = 'Parque FENASOJA em 3D';
export const PARK_SHARE_DESCRIPTION =
  'Explore o Parque de Exposições da FENASOJA em um mapa 3D interativo, com pavilhões, setores e espaços do evento.';
export const PARK_SHARE_URL = PUBLIC_PARK_URL;
export const PARK_SHARE_IMAGE = new URL(shareImage.url, PUBLIC_PARK_URL).href;

/** Metadados completos do parque para o cabeçalho da página, sem depender de JavaScript no leitor do link. */
export function parkShareHead() {
  return mapHead(PARK_SHARE_TITLE, PARK_SHARE_DESCRIPTION, PARK_SHARE_URL);
}

export function directoryShareHead() {
  return mapHead(
    'Mapa da FENASOJA | Pavilhões e áreas externas',
    'Escolha uma área para visitar ou conheça o parque completo da FENASOJA em 3D.',
    PUBLIC_MAP_CANONICAL_ORIGIN + '/',
    'FENASOJA 2028',
  );
}

function mapHead(title: string, description: string, url: string, siteName = title) {
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:site_name', content: siteName },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: 'pt_BR' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { property: 'og:image', content: PARK_SHARE_IMAGE },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'Vista aérea em 3D do Parque de Exposições da FENASOJA' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: PARK_SHARE_IMAGE },
    ],
    links: [{ rel: 'canonical', href: url }],
  };
}
