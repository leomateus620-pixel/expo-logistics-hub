import { useEffect, useState, type ReactNode } from "react";
import { BorderBeam } from "border-beam";

const sweepSeconds = 1.8;

/** One gold sweep on entry or interaction. Submit controls light up only during creation. */
export function EventCreationBeam({
  children,
  saving,
  editing = false,
}: {
  children: ReactNode;
  saving?: boolean;
  editing?: boolean;
}) {
  const [reduced, setReduced] = useState(true);
  const [sweep, setSweep] = useState(1);
  const trigger = saving === undefined;

  useEffect(() => {
    if (editing) return;
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [editing]);

  useEffect(() => {
    if (!trigger || reduced || !sweep) return;
    const timer = window.setTimeout(() => setSweep(0), sweepSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [trigger, reduced, sweep]);

  if (editing) return children;
  const illuminate = () => {
    if (trigger && !reduced) setSweep((value) => value + 1);
  };
  return (
    <BorderBeam
      className="cronograma-create-beam"
      size="sm"
      colorVariant="gold"
      staticColors
      duration={sweepSeconds}
      strength={0.8}
      active={!reduced && (saving ?? sweep > 0)}
      theme="dark"
      glowSize={1.2}
      onPointerEnter={illuminate}
      onFocus={illuminate}
    >
      {children}
    </BorderBeam>
  );
}
