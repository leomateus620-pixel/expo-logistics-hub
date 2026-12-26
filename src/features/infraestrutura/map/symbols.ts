import * as THREE from "three";
import {
  keys,
  layers,
  stages,
  stage,
  type Located,
  type Layer,
  type Stage,
} from "./model";

// Authored in a common 24-unit box. The atlas is scoped to one renderer.
// It contains no occupant names, glyphs from the DOM, or third party fonts.
const strokes: Record<Layer | Stage, string> = {
  requests: "M6 4H3v17h17V4h-3 M8 3h8v4H8z M7 11h9M7 15h6",
  teams:
    "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M1 21v-2a7 6 0 0 1 14 0v2M16 4a3 3 0 0 1 0 7m2 3q5 1 5 7",
  alerts: "M12 3 1 21h22ZM12 10v4M12 17.5v.1",
  works: "M2 15h20v4H2zM4 15c0-14 16-14 16 0M9 11V4h6v7",
  running: "M2 15h20v4H2zM4 15c0-14 16-14 16 0M9 11V4h6v7",
  waiting: "M12 2a10 10 0 1 0 .01 0M12 6v6l4 2",
  done: "M3 12l6 6L21 5",
  blocked: "M8 5v14M16 5v14",
  cancelled: "M5 5l14 14M19 5 5 19",
  power: "M8 2v6m8-6v6M5 8h14v2q0 7-7 7t-7-7ZM12 17v5",
  transformers: "M13 1 4 14h7l-1 9 10-13h-8Z",
  poles: "M12 2v20M3 6h18M6 12h12M4 4v4m16-4v4",
  wires: "M2 6h5v5H2zm15 7h5v5h-5zM7 8h5v7h5",
  water: "M12 2c-3 5-8 9-8 13a8 7 0 1 0 16 0c0-4-5-8-8-13Z",
  hydrants:
    "M7 21V8C7 1 17 1 17 8v13M5 21h14M5 8h14M7 12H3v4h4m10-4h4v4h-4M10 3h4",
  wells: "M3 7l9-5 9 5H3ZM6 7v10m12-10v10M3 17h18v5H3zM12 7v5",
  irrigation:
    "M12 22V12m0 0q-3-7-10-6m10 6q3-7 10-6M3 11v1m18-1v1M6 15v1m12-1v1M12 3v1",
  legacy: "M3 6h18v5H3z M5 11v10h14V11 M9 14h6",
  secondary: "M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  resources: "M12 2 2 7v10l10 5 10-5V7zM2 7l10 5 10-5M12 22V12M7 5l10 5",
  food: "M3 3v6q0 4 7 0V3M6.5 3v18M19 21V3q-5 3-5 11h5",
};
const status = Object.keys(stages) as Stage[];
const countStart = keys.length + status.length;
const percentStart = countStart + 99;
export const countIcon = (n: number) => countStart + Math.min(n, 99) - 1;
export const endIcon = percentStart + 101;
export function markIcon(m: Located) {
  return m.layer === "works"
    ? keys.length + status.indexOf(stage(m))
    : keys.indexOf(m.layer);
}
// Keep the group's count readable while making the technical equipment
// discoverable, even where multiple objects project onto the same location.
const clusterPriorities: Layer[] = [
  "transformers",
  "hydrants",
  "wells",
  "irrigation",
  "water",
];
export function clusterBadge(
  ids: readonly number[],
  marks: readonly Pick<Located, "layer">[],
) {
  if (ids.length < 2) return;
  const category = clusterPriorities.find((k) =>
    ids.some((i) => marks[i].layer === k),
  );
  if (category) return keys.indexOf(category);
}
export const pinDot = endIcon + 2;
export function markerAtlas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const circle = (r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  };
  function text(s: string, size: number, color = "#fff") {
    g.fillStyle = color;
    g.font = "bold " + size + "px Arial,sans-serif";
    g.fillText(s, 0, 1);
  }
  for (let i = 0; i <= pinDot; i++) {
    const layer = keys[i],
      state = status[i - keys.length];
    g.save();
    g.translate((i % 16) * 64 + 32, Math.floor(i / 16) * 64 + 32);
    if (i === pinDot) {
      circle(28, "#622500");
      circle(23, "#fff");
      circle(18, "#F9800A");
    } else if (i >= endIcon) {
      circle(29, "#10294c");
      circle(24, "white");
      text(i === endIcon ? "A" : "B", 30, "#0b2348");
    } else if (i >= percentStart) {
      g.fillStyle = "#09224a";
      g.strokeStyle = "#fff";
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-30, -15, 60, 30, 9);
      g.fill();
      g.stroke();
      text(String(i - percentStart) + "%", 20);
    } else {
      const bright = layer === "transformers";
      const color = bright
        ? "#142b48"
        : layer
          ? layers[layer][1]
          : state
            ? stages[state].color
            : "#071b38";
      circle(30, "rgba(2,21,47,.6)");
      circle(28, bright ? "#ffcc54" : "#fff");
      circle(24, color);
      if (i >= countStart)
        text(
          i === percentStart - 1 ? "99+" : String(i - countStart + 1),
          i >= countStart + 98 ? 19 : 26,
        );
      else {
        g.scale(1.38, 1.38);
        g.translate(-12, -12);
        g.lineJoin = "round";
        g.lineCap = "round";
        g.strokeStyle = bright ? "#ffcf54" : "#fff";
        g.lineWidth = state === "done" || state === "blocked" ? 3.2 : 2;
        const path = new Path2D(strokes[layer ?? state]);
        if (bright) {
          g.fillStyle = "#ffcf54";
          g.fill(path);
        }
        g.stroke(path);
      }
    }
    g.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
export const progressIcon = (value: number) =>
  percentStart +
  Math.max(0, Math.min(value < 100 ? 99 : 100, Math.round(value)));
