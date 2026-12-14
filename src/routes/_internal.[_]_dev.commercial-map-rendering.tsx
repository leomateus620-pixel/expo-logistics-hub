import { createFileRoute } from "@tanstack/react-router";
import { DevMapRenderingRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/__dev/commercial-map-rendering")({
  component: () => <DevMapRenderingRoute />,
});
