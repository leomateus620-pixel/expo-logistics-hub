import { cleanup, render } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { PublicSoldContours } from '@/features/commercial-map/components/canvas/PublicSoldContours';
import { OFFICIAL_REFERENCE_ENTITIES } from '@/features/commercial-map/data/officialReference2026';
import { preparePublicSoldCompanyGeometry } from '@/features/commercial-map/public/publicSoldCompanyGeometry';

const invalidate = vi.hoisted(() => vi.fn());
vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: { invalidate: typeof invalidate }) => unknown) => selector({ invalidate }),
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('highlights the authorized group contour without requesting buyer images or painting a caption atlas', () => {
  const lots = OFFICIAL_REFERENCE_ENTITIES.filter(lot => ['Q-P-09', 'Q-P-10'].includes(lot.publicIdentifier));
  const groups = preparePublicSoldCompanyGeometry([{ key: 'sale', entityIds: lots.map(lot => lot.id) }], lots);
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
  const image = vi.fn();
  vi.stubGlobal('Image', image);
  const setAttribute = vi.spyOn(THREE.BufferGeometry.prototype, 'setAttribute');
  const view = render(<PublicSoldContours groups={groups} hoveredEntityId={null} selectedEntityId={null}/>);
  const colors = setAttribute.mock.calls.find(([name]) => name === 'color')![1] as THREE.BufferAttribute;
  const original = Array.from(colors.array);
  view.rerender(<PublicSoldContours groups={groups} hoveredEntityId={lots[1].id} selectedEntityId={null}/>);
  expect(Array.from(colors.array)).not.toEqual(original);
  view.rerender(<PublicSoldContours groups={groups} hoveredEntityId={null} selectedEntityId={null}/>);
  expect(Array.from(colors.array)).toEqual(original);
  expect(canvas).not.toHaveBeenCalled();
  expect(image).not.toHaveBeenCalled();
});
