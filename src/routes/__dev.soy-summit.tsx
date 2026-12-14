import { createFileRoute } from "@tanstack/react-router";
import { DevSoySummitRoute } from "./-app-routes";

export const Route = createFileRoute("/__dev/soy-summit")({
  component: () => <DevSoySummitRoute />,
});
