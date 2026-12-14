import { createFileRoute } from "@tanstack/react-router";
import { InternalRoutesBoundary } from "./-app-routes";

export const Route = createFileRoute("/_internal")({
  component: () => <InternalRoutesBoundary />,
});
