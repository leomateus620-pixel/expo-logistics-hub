import { createFileRoute } from "@tanstack/react-router";
import { DevMapInterfaceRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/__dev/commercial-map-interface")({
  component: () => <DevMapInterfaceRoute />,
});
