import { createFileRoute } from "@tanstack/react-router";
import { CommissionSectionRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/comissoes/$moduleSlug/$")({
  component: () => <CommissionSectionRoute />,
});
