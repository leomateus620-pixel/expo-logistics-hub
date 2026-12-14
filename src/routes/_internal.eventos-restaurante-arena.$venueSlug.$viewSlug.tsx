import { createFileRoute } from "@tanstack/react-router";
import { VenueEventsModuleRoute } from "./-app-routes";

export const Route = createFileRoute("/_internal/eventos-restaurante-arena/$venueSlug/$viewSlug")({
  component: () => <VenueEventsModuleRoute />,
});
