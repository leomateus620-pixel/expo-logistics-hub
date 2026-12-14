import { createFileRoute } from "@tanstack/react-router";
import { DevCommissionAgendaRoute } from "./-app-routes";

export const Route = createFileRoute("/__dev/comissao-agenda")({
  component: () => <DevCommissionAgendaRoute />,
});
