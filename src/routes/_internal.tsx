import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

// The pathless layout also matches the public directory. Only load management when rendered.
const InternalRoutesBoundary = lazy(() =>
  import("./-app-routes").then((app) => ({
    default: app.InternalRoutesBoundary,
  })),
);

export const Route = createFileRoute("/_internal")({
  component: () => <InternalRoutesBoundary />,
});
