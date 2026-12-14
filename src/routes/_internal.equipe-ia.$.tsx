import { createFileRoute } from "@tanstack/react-router";
import { WorkersRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/equipe-ia/$")({
  component: () => <WorkersRoute />,
});
