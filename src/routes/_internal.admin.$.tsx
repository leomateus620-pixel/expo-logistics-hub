import { createFileRoute } from "@tanstack/react-router";
import { AdminSectionRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/admin/$")({
  component: () => <AdminSectionRoute />,
});
