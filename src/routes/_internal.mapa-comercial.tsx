import { createFileRoute } from "@tanstack/react-router";
import { CommercialMapLayoutRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/mapa-comercial")({
  component: CommercialMapLayoutRoute,
});
