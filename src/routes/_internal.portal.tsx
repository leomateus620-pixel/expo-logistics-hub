import { createFileRoute } from "@tanstack/react-router";
import { PortalRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/portal")({
  component: () => <PortalRoute />,
});
