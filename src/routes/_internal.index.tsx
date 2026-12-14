import { createFileRoute } from "@tanstack/react-router";
import { RootRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/")({
  component: () => <RootRoute />,
});
