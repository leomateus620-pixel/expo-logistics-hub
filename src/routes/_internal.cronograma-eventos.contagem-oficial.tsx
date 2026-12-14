import { createFileRoute } from "@tanstack/react-router";
import { CronogramaCountdownExperienceRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/cronograma-eventos/contagem-oficial")({
  component: () => <CronogramaCountdownExperienceRoute />,
});
