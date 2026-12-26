import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useAlvoradaTimeline } from "../TimelineContext";

// The memorial's stepped fairing, flared engine bell and four swept fins.
// Coordinates run along +X, with the tip and exhaust lip half a unit apart
// from the centre. The livery faces +Z and the UV seam faces away.
function createHull() {
  const profile = [
    [-0.5, 0],
    [-0.5, 0.047],
    [-0.493, 0.048],
    [-0.448, 0.032],
    [-0.434, 0.069],
    [-0.424, 0.079],
    [-0.36, 0.079],
    [-0.354, 0.082],
    [-0.347, 0.079],
    [0.2, 0.079],
    [0.217, 0.075],
    [0.28, 0.075],
    [0.286, 0.078],
    [0.292, 0.075],
    [0.325, 0.074],
    [0.391, 0.056],
    [0.462, 0.025],
    [0.5, 0],
  ].map(([x, radius]) => new THREE.Vector2(radius, x));
  const body = new THREE.LatheGeometry(profile, 24, -Math.PI).rotateZ(
    -Math.PI / 2,
  );
  const { position, uv } = body.attributes;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, position.getX(i) + 0.5, 1 - uv.getX(i));

  const fin = new THREE.Shape();
  fin.moveTo(-0.474, 0.062);
  fin.lineTo(-0.474, 0.158);
  fin.lineTo(-0.428, 0.155);
  fin.lineTo(-0.312, 0.074);
  fin.lineTo(-0.344, 0.062);
  fin.closePath();
  const parts = [body.toNonIndexed()];
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.ExtrudeGeometry(fin, {
      depth: 0.01,
      bevelEnabled: false,
    });
    const attrs = blade.attributes;
    for (let j = 0; j < attrs.uv.count; j++) {
      attrs.uv.setXY(j, attrs.position.getX(j) + 0.5, attrs.position.getY(j));
    }
    parts.push(blade.translate(0, 0, -0.005).rotateX(0.26 + (i * Math.PI) / 2));
  }

  // Bake a grazing highlight and the cooler reflected light beneath the
  // fuselage once, without adding any lights to the Earth or dawn scene.
  const hull = mergeGeometries(parts);
  const normals = hull.attributes.normal;
  const colors = new Float32Array(normals.count * 3);
  const sun = new THREE.Vector3(0.4, 0.64, 0.65).normalize();
  const reflection = new THREE.Vector3(0, 0.5, 0.866);
  const n = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) {
    n.fromBufferAttribute(normals, i);
    const diffuse = Math.max(0, n.dot(sun));
    const glint = 0.44 * Math.pow(Math.max(0, n.dot(reflection)), 36);
    colors[3 * i] = 0.09 + 0.98 * diffuse + glint;
    colors[3 * i + 1] = 0.12 + 0.95 * diffuse + glint;
    colors[3 * i + 2] = 0.24 + 0.86 * diffuse + glint;
  }
  hull.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return hull;
}

function createLivery() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const navy = "#071d38";
  const gold = "#ffb516";
  const band = (x: number, width: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, 0, width, canvas.height);
  };
  band(0, 768, "#f6faff");
  band(0, 48, "#435166");
  band(1, 6, "#ffb469");
  band(43, 11, "#1d2d3c");
  band(56, 10, gold);
  band(68, 52, navy);
  for (let y = 0; y < canvas.height; y += 12) {
    ctx.fillStyle = "#516576";
    ctx.fillRect(7, y, 32, 3);
    ctx.fillRect(75, y, 39, 1);
  }
  band(120, 10, "#0c795d");
  band(538, 6, "#93a5b7");
  band(592, 20, navy);
  band(614, 11, gold);
  band(642, 3, "#93a5b7");
  band(715, 8, gold);
  band(723, 45, navy);
  for (let y = 4; y < canvas.height; y += 14) {
    ctx.fillStyle = "#65798b";
    ctx.fillRect(548, y, 2, 2);
    ctx.fillRect(632, y, 2, 2);
  }

  // Lower edge of the atlas reserved for fins.
  ctx.fillStyle = "#f4f6fb";
  ctx.fillRect(0, 314, 205, 70);
  ctx.fillStyle = "#0d3850";
  ctx.fillRect(0, 314, 205, 19);
  ctx.fillStyle = gold;
  ctx.fillRect(0, 333, 205, 5);

  ctx.fillStyle = "#04804c";
  ctx.fillRect(144, 171, 60, 42);
  ctx.fillStyle = "#ffdc23";
  ctx.beginPath();
  ctx.moveTo(148, 192);
  ctx.lineTo(174, 175);
  ctx.lineTo(200, 192);
  ctx.lineTo(174, 209);
  ctx.fill();
  ctx.fillStyle = "#0b3873";
  ctx.beginPath();
  ctx.arc(174, 192, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = navy;
  ctx.font = '900 76px "Arial Black", Arial, sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText("FENASOJA", 220, 195, 309);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

const exhaustShader = `
  varying vec2 coords;
  uniform float time;
  void main() {
    float x = 1.0 - coords.x;
    float y = abs(coords.y * 2.0 - 1.0);
    float pulse = sin(42.0 * x - time * 19.0) * 0.04;
    float density = (1.0 - smoothstep(0.02, 1.0, x)) * smoothstep(0.0, 0.055, x);
    float radius = 0.44 + x * (0.37 + pulse);
    float core = exp(-14.0 * y * y / (radius * radius));
    float halo = exp(-3.9 * y * y / (radius * radius));
    float diamonds = pow(max(cos(38.0 * x + pulse), 0.0), 4.0);
    vec3 color = vec3(0.04, 0.3, 1.0) * halo;
    color += vec3(0.92, 0.92, 0.91) * core * (1.5 + diamonds);
    color += vec3(1.0, 0.4, 0.09) * halo * 2.1 * exp(-7.0 * x);
    gl_FragColor = vec4(color, density);
    #include <colorspace_fragment>
  }
`;

export function OrbitalRocket() {
  const hull = useMemo(createHull, []);
  const paint = useMemo(createLivery, []);
  const plume = useRef<THREE.ShaderMaterial>(null);
  const timeline = useAlvoradaTimeline();
  useEffect(
    () => () => {
      hull.dispose();
      paint?.dispose();
    },
    [hull, paint],
  );
  useFrame(() => {
    if (plume.current)
      plume.current.uniforms.time.value = timeline.current.elapsed;
  });

  return (
    <>
      <mesh name="FENASOJA" geometry={hull}>
        <meshBasicMaterial map={paint} vertexColors toneMapped={false} />
      </mesh>
      <mesh position={[-0.73, 0, 0]}>
        <planeGeometry args={[0.56, 0.29]} />
        <shaderMaterial
          ref={plume}
          uniforms={{ time: { value: 0 } }}
          vertexShader={`varying vec2 coords;
            void main() {
              coords = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`}
          fragmentShader={exhaustShader}
          blending={THREE.AdditiveBlending}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
