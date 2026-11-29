import type { CommercialHydrologicalNode, CommercialHydrologicalPipeSegment } from '../data/hydrologicalInfrastructure';
import type { MapEntity } from '../types';
import { hydrologicalPipeSpans, hydrologicalPipeRenderClass, indexHydrologicalSurfaces, placeHydrologicalNode,
  type HydrologicalPipeSpan, type ResolvedHydrologicalNodePlacement } from './hydrologicalInfrastructure';

export interface HydrologyPreparationInput {
  nodes: readonly CommercialHydrologicalNode[];
  segments: readonly CommercialHydrologicalPipeSegment[];
  surfaces: readonly MapEntity[];
  reducedGraphics: boolean;
}
export interface PackedHydrologyPreparation {
  spanCoordinates: Float64Array;
  spanSegments: Uint32Array;
  spanIds: string[];
  nodeElevations: Float64Array;
  nodeSurfaceIds: (string | null)[];
}

/** CPU-only. The worker returns doubles so official coordinate precision survives. */
export function prepareHydrologyCoordinates(input: HydrologyPreparationInput): PackedHydrologyPreparation {
  const steps = hydrologyPreparationSteps(input);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

/** The worker drains these steps directly. On the UI thread we yield to input
 * between slices, including while indexing surfaces and packing coordinates. */
export function* hydrologyPreparationSteps(input: HydrologyPreparationInput): Generator<void, PackedHydrologyPreparation> {
  const surfaces: ReturnType<typeof indexHydrologicalSurfaces> = [];
  for (let i = 0; i < input.surfaces.length; i += 32) {
    surfaces.push(...indexHydrologicalSurfaces(input.surfaces.slice(i, i + 32)));
    yield;
  }
  const coordinates: number[] = [], indices: number[] = [], spanIds: string[] = [];
  const segmentIndices = new Map(input.segments.map((segment, index) => [segment.id, index]));
  for (const span of hydrologicalPipeSpans(input.segments, surfaces, input.reducedGraphics)) {
    coordinates.push(...span.start, ...span.end, span.length, span.activationStart, span.activationEnd, span.renderRadius);
    indices.push(segmentIndices.get(span.segment.id)!);
    spanIds.push(span.id);
    yield;
  }
  const nodeElevations = new Float64Array(input.nodes.length), nodeSurfaceIds: (string | null)[] = [];
  for (const [index, node] of input.nodes.entries()) {
    const placement = placeHydrologicalNode(node, surfaces);
    nodeElevations[index] = placement.groundElevation;
    nodeSurfaceIds.push(placement.surfaceEntityId);
    yield;
  }
  return { spanCoordinates: Float64Array.from(coordinates), spanSegments: Uint32Array.from(indices), spanIds,
    nodeElevations, nodeSurfaceIds };
}

export function unpackHydrologyCoordinates(input: HydrologyPreparationInput, packed: PackedHydrologyPreparation) {
  const pipeSpans: HydrologicalPipeSpan[] = packed.spanIds.map((id, index) => {
    const segment = input.segments[packed.spanSegments[index]];
    const offset = index * 10;
    const v = packed.spanCoordinates;
    return { id, segment, renderClass: hydrologicalPipeRenderClass(segment), diameterMm: segment.diameterMm,
      start: [v[offset], v[offset + 1], v[offset + 2]],
      end: [v[offset + 3], v[offset + 4], v[offset + 5]], length: v[offset + 6],
      activationStart: v[offset + 7], activationEnd: v[offset + 8], renderRadius: v[offset + 9] };
  });
  const placements: ResolvedHydrologicalNodePlacement[] = input.nodes.map((node, index) => ({
    node, renderPosition: node.position, groundElevation: packed.nodeElevations[index],
    surfaceEntityId: packed.nodeSurfaceIds[index],
    placementStatus: packed.nodeSurfaceIds[index] ? 'CONTAINING_SURFACE' : 'TECHNICAL_FLOOR', sourceAnchorPreserved: true,
  }));
  return { pipeSpans, placements };
}
