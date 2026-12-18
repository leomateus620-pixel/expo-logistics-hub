import { createFileRoute } from "@tanstack/react-router";
import { PublicHostAreaRoute } from "@/features/commercial-map/public/PublicMapApp";
import { isPublicMapHost } from "@/features/commercial-map/public/publicMapHost";
import { canPreviewPublicArea } from "@/features/commercial-map/public/publicShareAccess";
import { publicShareHead } from "@/features/commercial-map/public/publicShareMetadata";
import { PublicAreaRoute } from "./-app-routes";

/** No domínio público o mapa abre na aplicação mínima; nos demais endereços, dentro do sistema. */
function AreaRoute() {
  return isPublicMapHost(window.location.hostname) ? (
    <PublicHostAreaRoute />
  ) : (
    <PublicAreaRoute />
  );
}

export const Route = createFileRoute("/areas/$slug/$token")({
  loader: ({ params }) => canPreviewPublicArea(params.slug, params.token),
  headers: () => ({
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
  }),
  head: ({ params, loaderData }) =>
    publicShareHead(params.slug, params.token, loaderData === true),
  component: () => <AreaRoute />,
});
