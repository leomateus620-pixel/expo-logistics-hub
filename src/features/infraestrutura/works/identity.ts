import {
  BrickWall,
  Construction,
  Drill,
  Droplets,
  PaintRoller,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Work } from "./model";
export function workIdentity(w: Work): [LucideIcon, string] {
  const label = w.discipline.toLocaleLowerCase("pt-BR");
  if (label.includes("pintura")) return [PaintRoller, "paint"];
  if (/el[eé]tric|ilumina|energia/.test(label)) return [Zap, "electric"];
  if (/hidr|água|esgoto/.test(label)) return [Droplets, "water"];
  return w.mode === "temporary"
    ? [Construction, "temp"]
    : w.mode === "permanent"
      ? [BrickWall, "wall"]
      : [Drill, "service"];
}
