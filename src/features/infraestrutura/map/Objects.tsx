import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import { registerMapGestureGuard } from "@/features/commercial-map/utils/interaction";
import * as THREE from "three";
import type { OrbitControls } from "three-stdlib";
import {
  clusters,
  color,
  type Draft,
  type Located,
  type MapMemory,
  type XZ,
} from "./model";
import {
  clusterBadge,
  countIcon,
  endIcon,
  markerAtlas,
  markIcon,
  phaseIcon,
  workStem,
  pinDot,
  progressIcon,
} from "./symbols";
import { hitTraces } from "./traceHit";
import { Traces } from "./traces";

const noHit = () => null;
function Drawn({
  path,
  area,
  color,
  draft = false,
}: {
  path: XZ[];
  area: boolean;
  color: string;
  draft?: boolean;
}) {
  const points = useMemo(
    () => path.map(([x, z]) => new THREE.Vector3(x, 0.41, z)),
    [path],
  );
  const shape = useMemo(() => {
    if (!area || path.length < 3) return;
    return new THREE.Shape(path.map(([x, z]) => new THREE.Vector2(x, -z)));
  }, [area, path]);
  return (
    <>
      {shape && (
        <mesh
          raycast={noHit}
          rotation={[-Math.PI / 2, 0, 0]}
          position-y={0.405}
          renderOrder={505}
        >
          <shapeGeometry args={[shape]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.2}
            depthWrite={false}
            depthTest={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {points.length > 1 && (
        <Line
          raycast={noHit}
          points={shape ? [...points, points[0]] : points}
          color={color}
          lineWidth={draft ? 4 : 2.5}
          depthTest={false}
          depthWrite={false}
          transparent
          renderOrder={506}
        />
      )}
    </>
  );
}
interface ObjectsProps {
  active: boolean;
  selected?: string;
  marks: Located[];
  draft?: Draft;
  memory: MapMemory;
  pick: (marks: Located[]) => void;
  place: (p: XZ) => void;
  adjust: (i: number) => void;
}
export default function Objects({
  active,
  marks,
  selected,
  draft,
  memory,
  pick,
  place,
  adjust,
}: ObjectsProps) {
  const { camera, gl, size, invalidate, get } = useThree();
  const sprite = useRef<THREE.InstancedMesh>(null);
  const current = useRef({ pick, place, adjust, draft, marks });
  current.current = { pick, place, adjust, draft, marks };
  const groups = useRef<ReturnType<typeof clusters>>([]);
  const matrix = useRef(new THREE.Matrix4()),
    dirty = useRef(true);
  const position = useMemo(() => new THREE.Vector3(), []);
  const scratch = useMemo(() => new THREE.Matrix4(), []);
  const atlas = useMemo(markerAtlas, []);
  useEffect(() => () => atlas.dispose(), [atlas]);
  const handles = useMemo<Located[]>(
    () =>
      draft?.path.map((p, i) => ({
        label: String(i + 1),
        sector: "",
        id: String(i),
        anchor: p,
        layer: "alerts",
        altitude: 0.45,
      })) ?? [],
    [draft],
  );
  const visible = draft ? handles : marks;
  // Disc, state, progress, leader and up to two route endpoints per work.
  const max = Math.max(1, visible.length * 6);
  const lifts = useMemo(
    () => new THREE.InstancedBufferAttribute(new Float32Array(max), 1),
    [max],
  );
  const icons = useMemo(
    () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4),
    [max],
  );
  useLayoutEffect(() => {
    dirty.current = true;
    invalidate();
  }, [visible, selected, size, invalidate]);
  useEffect(() => {
    if (!active) return;
    const canvas = gl.domElement;
    const releaseGestureGuard = registerMapGestureGuard(canvas);
    let initial: { x: number; y: number; id: number } | undefined;
    const down = (ev: PointerEvent) => {
      initial =
        ev.isPrimary && ev.button === 0
          ? { x: ev.clientX, y: ev.clientY, id: ev.pointerId }
          : undefined;
    };
    const cancel = () => {
      initial = undefined;
    };
    const up = (ev: PointerEvent) => {
      const start = initial;
      cancel();
      if (
        !start ||
        ev.pointerId !== start.id ||
        Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6
      )
        return;
      const rect = canvas.getBoundingClientRect(),
        x = ev.clientX - rect.left,
        y = ev.clientY - rect.top;
      const api = current.current;
      const dist = (g: { x: number; y: number }) =>
        (g.x - x) ** 2 + (g.y - y) ** 2;
      const hit = groups.current
        .filter((g) => dist(g) <= 22 ** 2)
        .sort((a, b) => dist(a) - dist(b))[0];
      const paths =
        !api.draft && !hit
          ? hitTraces(api.marks, x, y, camera, rect.width, rect.height)
          : [];
      if (!hit && !api.draft && !paths.length) return;
      // OrbitControls still sees pointerup. Suppress only the resulting R3F click.
      canvas.addEventListener("click", stopClick, {
        once: true,
        capture: true,
      });
      window.setTimeout(
        () => canvas.removeEventListener("click", stopClick, true),
        420,
      );
      if (hit) {
        if (api.draft) api.adjust(hit.ids[0]);
        else api.pick(hit.ids.map((i) => api.marks[i]).filter(Boolean));
        return;
      }
      if (paths.length) {
        api.pick(paths);
        return;
      }
      const caster = new THREE.Raycaster();
      caster.setFromCamera(
        new THREE.Vector2((x / rect.width) * 2 - 1, 1 - (y / rect.height) * 2),
        camera,
      );
      const location = caster.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        new THREE.Vector3(),
      );
      if (location) api.place([location.x, location.z]);
    };
    function stopClick(e: MouseEvent) {
      e.stopImmediatePropagation();
    }
    canvas.addEventListener("pointerdown", down, true);
    canvas.addEventListener("pointerup", up, true);
    canvas.addEventListener("pointercancel", cancel, true);
    return () => {
      releaseGestureGuard();
      canvas.removeEventListener("pointerdown", down, true);
      canvas.removeEventListener("pointerup", up, true);
      canvas.removeEventListener("pointercancel", cancel, true);
      canvas.removeEventListener("click", stopClick, true);
    };
  }, [active, gl, camera]);
  useFrame(() => {
    const mesh = sprite.current;
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    scratch.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    if (matrix.current.equals(scratch) && !dirty.current) return;
    matrix.current.copy(scratch);
    dirty.current = false;
    const controls = get().controls as OrbitControls | null;
    if (controls?.target && gl.domElement.dataset.commercialMapReady === "true")
      memory.pose = {
        savedAt: Date.now(),
        position: camera.position.toArray(),
        target: controls.target.toArray(),
        fov: camera.fov,
        zoom: camera.zoom,
      };
    if (!mesh) {
      groups.current = [];
      return;
    }
    const projected: { x: number; y: number; i: number }[] = [];
    const jobs: typeof projected = [];
    const small: typeof projected = [],
      fixed: typeof projected = [];
    const zoom = controls?.target
      ? camera.position.distanceTo(controls.target)
      : 100;
    const yOf = (m: Located) =>
      (m.altitude ?? 0) + (m.technical?.kind === "pole" ? 0.06 : 0.35);
    const liftOf = (item: Located) =>
      !draft && item.work_id ? (item.progress != null ? 54 : 37) : 0;
    visible.forEach((item, i) => {
      if (!item.anchor) return;
      if (
        item.technical &&
        (item.technical.kind === "wire" || item.technical.kind === "route") &&
        item.id !== selected
      )
        return;
      const [x, z] = item.anchor;
      position.set(x, yOf(item), z).project(camera);
      if (
        position.z > 1 ||
        position.z < -1 ||
        Math.abs(position.x) > 1.08 ||
        Math.abs(position.y) > 1.08
      )
        return;
      const p = {
        x: ((position.x + 1) * size.width) / 2,
        y: ((1 - position.y) * size.height) / 2 - liftOf(item),
        i,
      };
      if (draft || item.id === selected) fixed.push(p);
      else if (item.work_id) jobs.push(p);
      else if (item.layer === "poles" && zoom > 17) small.push(p);
      else projected.push(p);
    });
    const tiny = clusters(small, 9);
    const main = clusters(projected, 36);
    const pinned = fixed.map((p) => ({ ...p, ids: [p.i] }));
    const hits = (groups.current = [
      ...tiny,
      ...main,
      ...clusters(jobs, 48),
      ...pinned,
    ]);
    let used = 0;
    function draw(
      xz: XZ,
      y: number,
      glyph: number,
      width: number,
      progress = -1,
      dy = 0,
      lift = 0,
    ) {
      scratch.makeTranslation(xz[0], y, xz[1]);
      mesh!.setMatrixAt(used, scratch);
      lifts.setX(used, lift);
      icons.setXYZW(used++, glyph, width, progress, dy);
    }
    const markerCount = hits.length;
    for (let i = 0; i < markerCount; i++) {
      const group = hits[i];
      const idx = group.ids[0];
      const item = visible[idx],
        xz = item.anchor!,
        y = yOf(item);
      const n = group.ids.length;
      const current = item.id === selected;
      const below = i < tiny.length;
      const progress =
        n === 1 && item.layer === "works" && item.progress != null
          ? item.progress
          : undefined;
      const lift = liftOf(item);
      if (lift) draw(xz, y, workStem, lift, -1, 0, lift / 2);
      const width =
        lift && n === 1
          ? current
            ? 54
            : 48
          : below
            ? 12
            : current
              ? 47
              : draft
                ? 33
                : n > 1
                  ? 37
                  : item.layer === "transformers"
                    ? 36
                    : item.layer === "poles"
                      ? 27
                      : 38;
      const glyph = draft
        ? countIcon(idx + 1)
        : below
          ? pinDot
          : n > 1
            ? countIcon(n)
            : markIcon(item);
      draw(
        xz,
        y,
        glyph,
        width,
        progress == null ? (current ? -2 : -1) : progress / 100,
        0,
        lift,
      );
      if (!below && (n > 1 || lift)) {
        const badge = lift
          ? n === 1
            ? phaseIcon(item)
            : markIcon(item)
          : clusterBadge(group.ids, visible);
        if (badge != null) {
          const offset = lift ? Math.round(width * 0.35) : 13;
          draw(xz, y, badge, 24, -1, offset, lift);
          hits.push({
            x: group.x + offset,
            y: group.y - offset,
            ids: group.ids,
          });
        }
      }
      if (progress != null) {
        const offset = width * 0.52 + 9;
        draw(xz, y, progressIcon(progress), 43, -1, -offset, lift);
        hits.push({ x: group.x, y: group.y + offset, ids: group.ids });
      }
      if (
        !draft &&
        item.work_id &&
        item.path &&
        item.shape === "line" &&
        item.path.length > 1 &&
        n === 1
      ) {
        const end = [item.path[0], item.path[item.path.length - 1]];
        const pixels = end.map(([a, b]) => {
          position.set(a, 0.41, b).project(camera);
          return {
            x: ((position.x + 1) * size.width) / 2,
            y: ((1 - position.y) * size.height) / 2,
            z: position.z,
          };
        });
        if (
          Math.hypot(pixels[0].x - pixels[1].x, pixels[0].y - pixels[1].y) > 100
        ) {
          pixels.forEach(({ x, y, z }, j) => {
            if (Math.abs(z) > 1) return;
            draw(end[j], 0.41, endIcon + j, 26);
            hits.push({ x, y, ids: group.ids });
          });
        }
      }
    }
    mesh.count = used;
    mesh.instanceMatrix.needsUpdate = true;
    icons.needsUpdate = true;
    lifts.needsUpdate = true;
  });
  const uniforms = useMemo(
    () => ({
      atlas: { value: atlas },
      viewport: { value: new THREE.Vector2(size.width, size.height) },
    }),
    [atlas, size.width, size.height],
  );
  return (
    <>
      {visible.length > 0 && (
        <instancedMesh
          key={max}
          ref={sprite}
          args={[undefined, undefined, max]}
          renderOrder={600}
          frustumCulled={false}
          raycast={noHit}
        >
          <planeGeometry args={[1, 1]}>
            <primitive object={lifts} attach="attributes-lift" />
            <primitive object={icons} attach="attributes-tile" />
          </planeGeometry>
          <shaderMaterial
            uniforms={uniforms}
            transparent
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
            vertexShader={`
 attribute float lift;
 attribute vec4 tile;
 varying vec2 tex;
 varying float portion;
 varying vec2 local;
 uniform vec2 viewport;
 void main(){
   tex=(vec2(mod(tile.x,16.),15.-floor(tile.x/16.))+uv)/16.;
   local=uv-.5;
   portion=tile.z;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
   // Percentages sit below the pin. Badges share the upper right edge.
   gl_Position.xy+=(position.xy*tile.y+vec2(max(0.,tile.w),tile.w+lift))*2.*gl_Position.w/viewport;
 }`}
            fragmentShader={`
 uniform sampler2D atlas;
 varying vec2 tex;
 varying float portion;
 varying vec2 local;
 void main(){
   vec4 c=texture2D(atlas,tex);
   float d=length(local);
   if(d>.364&&d<.435&&(portion>=0.||portion< -1.5)){
     float a=mod(atan(local.x,local.y)+6.283185,6.283185)/6.283185;
     c=vec4((portion<0.||a<portion)?vec3(1.,.65,.08):vec3(.89,.92,1.),1.);
   }
   if(c.a<0.03)discard;
   gl_FragColor=c;
   #include <colorspace_fragment>
 }`}
          />
        </instancedMesh>
      )}
      <Traces marks={marks} selected={selected} />
      {marks
        .filter((m) => !m.technical && m.path && m.path.length > 1 && m.anchor)
        .map((m) => (
          <Drawn
            key={m.id + "-" + m.fromEdition}
            path={m.path!}
            area={m.shape === "area"}
            color={color(m)}
            draft={m.id === selected}
          />
        ))}
      {draft && (
        <Drawn
          path={draft.path}
          area={draft.shape === "area"}
          color="#ffbd11"
          draft
        />
      )}
    </>
  );
}
