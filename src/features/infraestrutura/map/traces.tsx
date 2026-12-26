import { memo, useMemo } from "react";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { HYDROLOGICAL_PRESENTATION_PALETTE as palette } from "@/features/commercial-map/data/hydrologicalPresentation";
import { height } from "./traceHit";
import { type Located } from "./model";

const noHit = () => undefined;
const tones = {
  water: palette.pipes.distribution,
  hydrants: palette.pipes.hydrantSupply,
  wires: "#FEC240",
  secondary: "#8D7DDB",
};
type PathKey = keyof typeof tones;
function key(m: Located): PathKey | undefined {
  if (m.technical?.kind === "wire") return "wires";
  if (m.technical?.kind !== "route") return;
  return m.layer === "secondary"
    ? "secondary"
    : m.layer === "hydrants"
      ? "hydrants"
      : "water";
}
// All paths of one class share a pair of render calls. The outline is for
// legibility only. The spatial checks never use its width.
export const Traces = memo(function Traces({
  marks,
  selected,
}: {
  marks: Located[];
  selected?: string;
}) {
  const batches = useMemo(() => {
    const groups = new Map<PathKey, THREE.Vector3[]>();
    for (const m of marks) {
      const k = key(m);
      if (!k || !m.path) continue;
      const points = groups.get(k) ?? [];
      const path = m.path.map(
        ([x, z], i) => new THREE.Vector3(x, height(m, i), z),
      );
      for (let i = 1; i < path.length; i++) points.push(path[i - 1], path[i]);
      groups.set(k, points);
    }
    return Array.from(groups.entries());
  }, [marks]);
  const chosen = useMemo(() => {
    const m = marks.find((t) => t.id === selected && key(t));
    return m?.path?.map(([x, z], i) => new THREE.Vector3(x, height(m, i), z));
  }, [marks, selected]);
  return (
    <>
      {batches.map(([k, points]) => (
        <TraceBatch key={k} kind={k} points={points} />
      ))}
      {chosen && chosen.length > 1 && (
        <>
          <Line
            points={chosen}
            raycast={noHit}
            depthWrite={false}
            depthTest={false}
            transparent
            renderOrder={511}
            color="#062451"
            lineWidth={9}
          />
          <Line
            points={chosen}
            raycast={noHit}
            depthWrite={false}
            depthTest={false}
            transparent
            renderOrder={512}
            color="#FFCE59"
            lineWidth={5}
          />
        </>
      )}
    </>
  );
});
const TraceBatch = memo(function TraceBatch({
  kind,
  points,
}: {
  kind: PathKey;
  points: THREE.Vector3[];
}) {
  const power = kind === "wires",
    width = power ? 1.55 : kind === "secondary" ? 2.1 : 3;
  return (
    <>
      <Line
        points={points}
        segments
        raycast={noHit}
        color={power ? "#522C08" : "#FFFFFF"}
        depthTest={false}
        depthWrite={false}
        lineWidth={width + 2.1}
        transparent
        opacity={power ? 0.71 : 0.9}
        renderOrder={493}
      />
      <Line
        points={points}
        segments
        raycast={noHit}
        name={"infra-trace-" + kind}
        color={tones[kind]}
        depthTest={false}
        depthWrite={false}
        lineWidth={width}
        transparent
        dashed={power}
        dashSize={0.22}
        gapSize={0.08}
        renderOrder={494}
      />
    </>
  );
});
