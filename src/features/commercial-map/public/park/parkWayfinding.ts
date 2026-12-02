import { Vector3 } from 'three';
import { createMapSurfaceProjector, levelMapSurface } from '../../components/canvas/projectMapSurface';
import { pavilionSalesProgressAnchor } from '../../components/canvas/pavilionSalesProgress';
import type { Coordinate, MapEntity } from '../../types';
import { exporuralPavilion5ExteriorLift } from '../../utils/exporuralLandscape';
import { lotPointClearance, safeLotAnchor } from '../../utils/soldLotPresentation';
import type { ParkShape } from './parkData';

export type ParkAnchor = {
  slug: string;
  position: Vector3;
  fit: ReturnType<typeof createMapSurfaceProjector>;
  entrance: boolean;
};

// Selected on the approved road surfaces. The short Rua Interna das Quadras
// V, U e T is wholly in Automóvel, unlike the north edge of its bounding box.
const streets: Record<string, { code: string; point: Coordinate }> = {
  exporural: { code: 'RUA-GUSTAVO-BESSEL', point: [25, -20.05] },
  'industria-comercio-servicos-externo': { code: 'RUA-CHILE', point: [3, -2.455] },
  'espaco-automovel': { code: 'RUA-INTERNA-QUADRA-T', point: [-34.2545, -4.34] },
};

export function parkAnchors(
  shapes: ParkShape[],
  entities: MapEntity[],
  scopes: ReadonlySet<string>,
  origin: string | null,
): ParkAnchor[] {
  const entityMap = new Map(entities.map((entity) => [entity.id, entity]));
  const lift = exporuralPavilion5ExteriorLift(entities);
  const roofs = shapes.flatMap((shape) => {
    const entity = entityMap.get(shape.id);
    if (!shape.roof || !entity) return [];
    const anchor = pavilionSalesProgressAnchor(entity, { sold: 0, total: 0 }, shape.code === 'B8' ? lift : 0);
    if (!anchor) return [];
    const position = new Vector3(...anchor.position);
    if (lotPointClearance([position.x, position.z], shape.rings) <= 0) return [];
    // Inset the cadastral roof outline around the authored ridge. The reserve
    // absorbs the roof trim and the difference between eaves and the ridge.
    const insetRoof = shape.rings.map((ring) => ring.map(([x, z]): Coordinate =>
      [position.x + .82 * (x - position.x), position.z + .82 * (z - position.z)]));
    return [{ slug: shape.roof, position, fit: createMapSurfaceProjector(levelMapSurface(insetRoof, position.y)), entrance: true }];
  }).sort((a, b) => Number(b.slug === origin) - Number(a.slug === origin) || a.slug.localeCompare(b.slug, 'pt-BR', { numeric: true }));

  const areas = Object.entries(streets).flatMap(([slug, street]) => {
    if (!scopes.has(slug)) return [];
    const surface = shapes.find((shape) => shape.kind === 'ROAD' && shape.code === street.code);
    if (!surface) return [];
    const point = lotPointClearance(street.point, surface.rings) > 0 ? street.point : safeLotAnchor(surface.rings)?.point;
    if (!point) return [];
    const y = (surface.elevation ?? 0) + (surface.height ?? 0) + .02;
    return [{ slug, position: new Vector3(point[0], y, point[1]), fit: createMapSurfaceProjector(levelMapSurface(surface.rings, y)), entrance: false }];
  });
  return [...roofs, ...areas];
}
