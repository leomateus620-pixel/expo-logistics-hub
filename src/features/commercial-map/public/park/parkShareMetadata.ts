import { PUBLIC_PARK_URL } from '../publicMapHost';
import shareImage from '@/assets/public-share/parque-fenasoja-3d.jpg.asset.json';

/** Identidade pública do parque: usada no HTML inicial (prévias de link) e na aba do navegador. */
export const PARK_SHARE_TITLE = 'Parque Fenasoja em 3D';
export const PARK_SHARE_DESCRIPTION =
  'Explore o Parque de Exposições da Fenasoja em um mapa 3D interativo, com pavilhões, setores e espaços do evento.';
export const PARK_SHARE_URL = PUBLIC_PARK_URL;
export const PARK_SHARE_IMAGE = new URL(shareImage.url, PUBLIC_PARK_URL).href;

/** Metadados completos do parque para o cabeçalho da página, sem depender de JavaScript no leitor do link. */
export function parkShareHead() {
  return {
    meta: [
      { title: PARK_SHARE_TITLE },
      { name: 'description', content: PARK_SHARE_DESCRIPTION },
      { property: 'og:site_name', content: PARK_SHARE_TITLE },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: 'pt_BR' },
      { property: 'og:title', content: PARK_SHARE_TITLE },
      { property: 'og:description', content: PARK_SHARE_DESCRIPTION },
      { property: 'og:url', content: PARK_SHARE_URL },
      { property: 'og:image', content: PARK_SHARE_IMAGE },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'Vista aérea em 3D do Parque de Exposições da Fenasoja' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: PARK_SHARE_TITLE },
      { name: 'twitter:description', content: PARK_SHARE_DESCRIPTION },
      { name: 'twitter:image', content: PARK_SHARE_IMAGE },
    ],
    links: [{ rel: 'canonical', href: PARK_SHARE_URL }],
  };
}
