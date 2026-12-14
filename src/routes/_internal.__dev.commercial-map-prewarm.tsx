import { createFileRoute } from "@tanstack/react-router";
import { DevMapPrewarmRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/__dev/commercial-map-prewarm")({
  component: () => <DevMapPrewarmRoute />,
});
