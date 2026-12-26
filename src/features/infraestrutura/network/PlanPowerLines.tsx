import { memo, useMemo } from "react";
import { COMMERCIAL_ELECTRICAL_CONNECTIONS } from "@/features/commercial-map/data/electricalInfrastructure";
import type { PlanStation } from "./networkSheet";

export default memo(function PlanPowerLines({
  points,
}: {
  points: PlanStation[];
}) {
  const path = useMemo(() => {
    const poles = new Map(
      points
        .filter((p) => p.kind === "pole")
        .map((p) => ["electrical-" + p.code, p.xz]),
    );
    return COMMERCIAL_ELECTRICAL_CONNECTIONS.flatMap((span) => {
      if (span.kind !== "PRIMARY_ALIGNMENT") return [];
      const from = poles.get(span.fromNodeId),
        to = poles.get(span.toNodeId);
      return from && to ? ["M" + from.join(",") + "L" + to.join(",")] : [];
    }).join(" ");
  }, [points]);
  return (
    <path className="if-plan-wires" fill="none" d={path} pointerEvents="none" />
  );
});
