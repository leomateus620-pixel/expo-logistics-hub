import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
const Page = lazy(() => import("@/features/infraestrutura/public/Track"));
export const Route = createFileRoute("/infra/acompanhar")({
  head: () => ({
    meta: [
      { title: "Acompanhar atendimento · Fenasoja 2028" },
      { name: "referrer", content: "no-referrer" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: () => (
    <Suspense fallback={<p role="status">Abrindo…</p>}>
      <Page />
    </Suspense>
  ),
});
