import { createFileRoute } from "@tanstack/react-router";
import { TeamsDirectoryRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/equipes")({
  component: () => <TeamsDirectoryRoute />,
});
