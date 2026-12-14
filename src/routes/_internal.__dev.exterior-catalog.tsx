import { createFileRoute } from "@tanstack/react-router";
import { DevExteriorCatalogRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/__dev/exterior-catalog")({
  component: () => <DevExteriorCatalogRoute />,
});
