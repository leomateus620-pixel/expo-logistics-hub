import automovel from "@/assets/public-share/espaco-automovel.jpg.asset.json";
import industria from "@/assets/public-share/industria-comercio-servicos-externo.jpg.asset.json";
import p3 from "@/assets/public-share/pavilhao-3.jpg.asset.json";
import p7 from "@/assets/public-share/pavilhao-7-v2.jpg.asset.json";
import p12 from "@/assets/public-share/pavilhao-12.jpg.asset.json";
import p14 from "@/assets/public-share/pavilhao-14.jpg.asset.json";
import { PARK_SHARE_IMAGE } from "./park/parkShareMetadata";
import { PUBLIC_MAP_CANONICAL_ORIGIN } from "./publicMapHost";
import { getPublicArea, publicAreaUrl } from "./publicAreaRegistry";

const IMAGES: Record<string, string> = {
  "espaco-automovel": automovel.url,
  exporural: "/public-share/exporural-v2.jpg",
  "industria-comercio-servicos-externo": industria.url,
  "pavilhao-1": "/public-share/pavilhao-1-v3.jpg",
  "pavilhao-3": p3.url,
  "pavilhao-5": "/public-share/pavilhao-5-v3.jpg",
  "pavilhao-7": p7.url,
  "pavilhao-8": "/public-share/pavilhao-8-v2.jpg",
  "pavilhao-12": p12.url,
  "pavilhao-13": "/public-share/pavilhao-13-v2.jpg",
  "pavilhao-14": p14.url,
};

const TITLES: Record<string, string> = {
  "pavilhao-5": "Floriculturas · Pavilhão 5",
  "pavilhao-7": "Agricultura Familiar e Agroindústrias",
  "industria-comercio-servicos-externo":
    "Indústria, Comércio e Serviços · Área Externa",
};

/** A hospedagem injeta uma captura do sistema quando não há imagem explícita. */
export function publicShareHead(
  slug: string,
  token: string,
  authorized: boolean,
) {
  const area =
    authorized && token && IMAGES[slug] ? getPublicArea(slug) : undefined;
  const url = area
    ? publicAreaUrl(slug, token, PUBLIC_MAP_CANONICAL_ORIGIN)
    : null;
  const title = area
    ? `${TITLES[slug] ?? area.name} · FENASOJA 2028`
    : "Mapa Comercial | FENASOJA 2028";
  const description = area
    ? `Explore o mapa interativo ${slug === "exporural" ? "da" : "do"} ${area.shortName} da FENASOJA 2028 e consulte os espaços comerciais da área.`
    : "Consulte os mapas públicos autorizados da FENASOJA 2028.";
  const image = area
    ? new URL(IMAGES[slug], PUBLIC_MAP_CANONICAL_ORIGIN).href
    : PARK_SHARE_IMAGE;
  const alt = area
    ? `Mapa comercial da FENASOJA 2028 · ${area.name}`
    : "Parque de Exposições da FENASOJA";
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:site_name", content: "FENASOJA 2028" },
      { property: "og:locale", content: "pt_BR" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      ...(url ? [{ property: "og:url", content: url }] : []),
      { property: "og:image", content: image },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: alt },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
      { name: "twitter:image:alt", content: alt },
    ],
    links: url ? [{ rel: "canonical", href: url }] : [],
  };
}

/** Mantém a prévia sincronizada em caso de recuperação ou revogação após a abertura. */
export function applyPublicShareMetadata(
  slug: string,
  token: string,
  authorized: boolean,
) {
  const { meta, links } = publicShareHead(slug, token, authorized);
  for (const tag of meta) {
    if (tag.title !== undefined) {
      document.title = tag.title;
      continue;
    }
    const key = tag.property ? "property" : "name";
    const value = tag.property ?? tag.name;
    const [existing, ...duplicates] =
      document.head.querySelectorAll<HTMLMetaElement>(
        `meta[${key}="${value}"]`,
      );
    const node = existing ?? document.createElement("meta");
    node.setAttribute(key, value);
    node.content = tag.content;
    if (!existing) document.head.append(node);
    duplicates.forEach((duplicate) => duplicate.remove());
  }
  const canonical = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (links.length) {
    const node = canonical ?? document.createElement("link");
    node.rel = "canonical";
    node.href = links[0].href;
    if (!canonical) document.head.append(node);
  } else {
    canonical?.remove();
    document.head
      .querySelectorAll('meta[property="og:url"]')
      .forEach((node) => node.remove());
  }
}
