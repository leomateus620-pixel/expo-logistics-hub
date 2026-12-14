import { createFileRoute } from "@tanstack/react-router";
import { GoogleCalendarCallbackRoute } from "./-app-routes";

export const Route = createFileRoute("/google-calendar/callback")({
  component: () => <GoogleCalendarCallbackRoute />,
});
