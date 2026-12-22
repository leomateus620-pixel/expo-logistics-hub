import { createFileRoute } from "@tanstack/react-router";
import { PublicParkQrRoute } from "@/features/commercial-map/public/PublicMapApp";
import { PARK_SHARE_TITLE } from "@/features/commercial-map/public/park/parkShareMetadata";

export const Route = createFileRoute("/q/$code")({
  head: () => ({
    meta: [
      { title: PARK_SHARE_TITLE },
      { name: "description", content: "Acesso por QR Code ao Parque FENASOJA em 3D." },
      { property: "og:title", content: PARK_SHARE_TITLE },
      { property: "og:description", content: "Acesso por QR Code ao Parque FENASOJA em 3D." },
      { name: "twitter:title", content: PARK_SHARE_TITLE },
      { name: "twitter:description", content: "Acesso por QR Code ao Parque FENASOJA em 3D." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => <PublicParkQrRoute />,
});
