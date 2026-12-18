import { createFileRoute } from "@tanstack/react-router";
import { ExhibitorOriginsRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/mapa-comercial/origem-expositores")({
  head: () => ({
    meta: [
      { title: "Origem dos expositores · Fenasoja 2028" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ExhibitorOriginsRoute,
});
