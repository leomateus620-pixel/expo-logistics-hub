import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
const Page = lazy(
  () => import("@/features/infraestrutura/public/SubmitDocument"),
);
export const Route = createFileRoute("/infra/documento")({
  head: () => ({
    meta: [
      { title: "Enviar documento · Fenasoja 2028" },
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
