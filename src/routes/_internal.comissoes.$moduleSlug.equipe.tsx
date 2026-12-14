import { createFileRoute } from "@tanstack/react-router";
import { CommissionVolunteerTeamRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/comissoes/$moduleSlug/equipe")({
  component: () => <CommissionVolunteerTeamRoute />,
});
