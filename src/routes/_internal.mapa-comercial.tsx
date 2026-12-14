import { createFileRoute } from "@tanstack/react-router";
import { CommercialMapRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/mapa-comercial")({
  component: () => <CommercialMapRoute />,
});
