import { createFileRoute } from "@tanstack/react-router";
import { LegacySectionRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/$")({
  component: () => <LegacySectionRoute />,
});
