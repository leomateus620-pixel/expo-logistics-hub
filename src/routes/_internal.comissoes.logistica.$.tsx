import { createFileRoute } from "@tanstack/react-router";
import { LogisticaSectionRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/comissoes/logistica/$")({
  component: () => <LogisticaSectionRoute />,
});
