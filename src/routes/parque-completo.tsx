import { createFileRoute } from "@tanstack/react-router";
import { PublicParkRoute } from "@/features/commercial-map/public/PublicMapApp";
import { parkShareHead } from "@/features/commercial-map/public/park/parkShareMetadata";

export const Route = createFileRoute("/parque-completo")({
  head: () => parkShareHead(),
  component: () => <PublicParkRoute />,
});
