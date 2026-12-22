import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { isPublicMapRoot } from "@/features/commercial-map/public/publicMapHost";
import { directoryShareHead } from "@/features/commercial-map/public/park/parkShareMetadata";

const RootRoute = lazy(() =>
  import("./-app-routes").then((app) => ({ default: app.RootRoute })),
);
const requestHost = createIsomorphicFn()
  .server(() => getRequestUrl().hostname)
  .client(() => window.location.hostname);

export const Route = createFileRoute("/_internal/")({
  headers: () => ({ "Cache-Control": "private, no-store", Vary: "Host" }),
  head: ({ match }) =>
    isPublicMapRoot(requestHost(), match.pathname) ? directoryShareHead() : {},
  component: () => <RootRoute />,
});
