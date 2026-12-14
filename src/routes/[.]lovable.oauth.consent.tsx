import { createFileRoute } from "@tanstack/react-router";
import { OAuthConsentRoute } from "./-app-routes";

export const Route = createFileRoute("/.lovable/oauth/consent")({
  component: () => <OAuthConsentRoute />,
});
