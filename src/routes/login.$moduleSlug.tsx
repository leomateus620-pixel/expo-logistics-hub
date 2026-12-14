import { createFileRoute } from "@tanstack/react-router";
import { LoginRoute } from "./-app-routes";

export const Route = createFileRoute("/login/$moduleSlug")({
  component: () => <LoginRoute />,
});
