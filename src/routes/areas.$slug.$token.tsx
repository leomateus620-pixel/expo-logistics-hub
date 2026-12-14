import { createFileRoute } from "@tanstack/react-router";
import { PublicHostAreaRoute } from "@/features/commercial-map/public/PublicMapApp";
import { isPublicMapHost } from "@/features/commercial-map/public/publicMapHost";
import { PublicAreaRoute } from "./-app-routes";

/** No domínio público o mapa abre na aplicação mínima; nos demais endereços, dentro do sistema. */
function AreaRoute() {
  return isPublicMapHost(window.location.hostname) ? <PublicHostAreaRoute /> : <PublicAreaRoute />;
}

const title = "Mapa Comercial | Fenasoja 2028";
const description = "Consulte os mapas públicos autorizados da Fenasoja 2028.";

export const Route = createFileRoute("/areas/$slug/$token")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => <AreaRoute />,
});
