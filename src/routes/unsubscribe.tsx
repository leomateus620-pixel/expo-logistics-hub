import { createFileRoute } from "@tanstack/react-router";
import { UnsubscribeRoute } from "./-app-routes";

export const Route = createFileRoute("/unsubscribe")({
  component: () => <UnsubscribeRoute />,
});
