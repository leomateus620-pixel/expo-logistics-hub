import { renderHook } from '@testing-library/react';
import type { ReactElement } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import {
  PavilionSalesProgressMarkers, type PavilionSalesProgressMarkersProps,
} from '@/features/commercial-map/components/canvas/PavilionSalesProgressMarkers';

const runtime = vi.hoisted(() => ({
  state: { size: { width: 1280, height: 720 }, gl: {} as { domElement: HTMLCanvasElement }, invalidate: vi.fn() },
  frame: null as null | ((state: { camera: THREE.PerspectiveCamera; frameloop: string }) => void),
}));
vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (s: typeof runtime.state) => unknown) => selector(runtime.state),
  useFrame: (tick: typeof runtime.frame) => { runtime.frame = tick; },
}));
afterEach(() => vi.restoreAllMocks());

it('suspende a projeção durante o amanhecer e retoma os mesmos três materiais ao terminar', () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  runtime.state.gl.domElement = document.createElement('canvas');
  const camera = new THREE.PerspectiveCamera(45, 1280 / 720, .1, 1000);
  camera.position.set(0, 10, 16);
  camera.lookAt(0, 0, 0);
  const update = vi.spyOn(camera, 'updateMatrixWorld');
  const anchors = [{ id: 'qa', publicIdentifier: 'B5', position: [0, 0, 0] as [number, number, number],
    nearDistance: 30, farDistance: 74, sold: 12, total: 100 }];
  type MarkerGroup = ReactElement<{ visible: boolean; children: ReactElement<{ object: THREE.InstancedMesh }>[] }>;
  // Inspect the R3F elements and their real Three resources without a GPU.
  const markers = (PavilionSalesProgressMarkers as unknown as {
    type: (props: PavilionSalesProgressMarkersProps) => MarkerGroup;
  }).type;
  const view = renderHook(({ visible }) => markers({ visible, anchors, reducedGraphics: false, motionEnabled: false, night: false }),
    { initialProps: { visible: true } });
  const meshes = view.result.current.props.children.map(child => child.props.object);
  const dispose = vi.fn();
  for (const mesh of meshes) (mesh.material as THREE.Material).addEventListener('dispose', dispose);
  const draw = () => runtime.frame!({ camera, frameloop: 'demand' });
  draw();
  expect(meshes[1].count).toBe(1);
  view.rerender({ visible: false });
  expect(view.result.current.props.visible).toBe(false);
  update.mockClear();
  draw();
  expect(update).not.toHaveBeenCalled();
  view.rerender({ visible: true });
  expect(view.result.current.props.visible).toBe(true);
  draw();
  expect(update).toHaveBeenCalled();
  expect(view.result.current.props.children.map(child => child.props.object.uuid)).toEqual(meshes.map(mesh => mesh.uuid));
  expect(meshes[1].count).toBe(1);
  expect(dispose).not.toHaveBeenCalled();
  view.unmount();
  expect(dispose).toHaveBeenCalledTimes(3);
});
