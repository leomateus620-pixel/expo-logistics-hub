import { createFileRoute } from "@tanstack/react-router";
import { CronogramaModuleRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/cronograma-eventos/")({
  component: () => <CronogramaModuleRoute />,
});
