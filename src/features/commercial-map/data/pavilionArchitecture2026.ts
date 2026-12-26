/**
 * Appearance only. The official plans, lots, accesses and public identifiers
 * continue to belong to commercialPavilionReference and commercialPavilions.
 * Ratios below are perspective estimates, not a measured architectural survey.
 */
export const PHOTOGRAPHED_PAVILION_IDS = ['B1', 'B3', 'B4', 'B5', 'B6', 'B8', 'B10'] as const;
export type PhotographedPavilionId = typeof PHOTOGRAPHED_PAVILION_IDS[number];
export type PavilionArchitectureConfidence = 'high' | 'medium' | 'low';
export const PAVILION_ARCHITECTURE_RENDER_BUDGET = {
  maxBatchesPerPavilion: 12,
  maxBoxesPerPavilion: 600,
  targetAddedColorCalls: 50,
} as const;

export interface PavilionArchitectureProfile {
  id: PhotographedPavilionId;
  pavilionNumber: 1 | 12 | 8 | 13 | 3 | 5 | 7;
  revision: 'photographs-2026-10-30' | 'photographs-2026-11-19' | 'park-photos-2026';
  photos: readonly string[];
  /** Public facade is model-local +Z; the persisted placement is never rotated. */
  documentedFaces: readonly ('front' | 'left' | 'right')[];
  roof: 'concealed-low-gable' | 'longitudinal-gable' | 'gable' | 'three-span' | 'longitudinal-low-gable';
  confirmed: readonly string[];
  estimated: readonly string[];
  occluded: readonly string[];
  conservativeDecision: string;
  confidence: PavilionArchitectureConfidence;
  /** Estimated whole-front height / cadastral front width, not official metres. */
  facadeHeightToWidth: number;
  /** Front elevation estimates, separate from the semantic official wall accesses. */
  gates: readonly { x: number; width: number; height: number }[];
}

export const PAVILION_ARCHITECTURE_2026: Record<PhotographedPavilionId, PavilionArchitectureProfile> = {
  B1: {
    id: 'B1', pavilionNumber: 1, revision: 'photographs-2026-10-30',
    photos: ['WhatsApp Image 2026-10-30 at 10.39.51 (2).jpeg'],
    documentedFaces: ['front', 'left'], roof: 'concealed-low-gable',
    confirmed: ['rectangular graphite structural frame', 'recessed pale panels', 'unequal grey gates', 'long side with high openings'],
    estimated: ['frame thickness and panel bay proportions', 'low roof behind photographed rectangular parapet'],
    occluded: ['front panels behind tree', 'roof beyond parapet', 'rear and right elevations'],
    conservativeDecision: 'Keep a low concealed roof; do not use the unidentified metal shed photo. Undocumented faces receive only restrained perimeter structure.',
    confidence: 'high', facadeHeightToWidth: 0.48,
    gates: [{ x: -0.19, width: 0.25, height: 0.30 }, { x: 0.17, width: 0.22, height: 0.44 }],
  },
  B3: {
    id: 'B3', pavilionNumber: 12, revision: 'park-photos-2026',
    photos: ['DJI_0027.jpg', 'DJI_0487.jpg', 'DJI_0712.jpg', 'WhatsApp Image 2026-10-30 at 10.39.51.jpeg', 'WhatsApp Image 2026-10-30 at 10.39.50 (4).jpeg'],
    documentedFaces: ['front', 'left'], roof: 'longitudinal-gable',
    confirmed: ['earth red exposed brick', 'large high windows', 'dark green columns', 'ochre band', 'deep continuous eave', 'one continuous ridge parallel to Argentina', 'pale entry bay and grey gate'],
    estimated: ['window bays and recess depth', 'eave projection and steel support dimensions'],
    occluded: ['facade behind palms and trees', 'rear openings'],
    conservativeDecision: 'Use the uninterrupted longitudinal gable and brick end wall visible above P8. Keep the lower front eave and the setback between the two buildings.',
    confidence: 'high', facadeHeightToWidth: 0.201,
    gates: [{ x: 0.22, width: 0.19, height: 0.59 }],
  },
  B4: {
    id: 'B4', pavilionNumber: 8, revision: 'park-photos-2026',
    photos: ['DJI_0027.jpg', 'DJI_0712.jpg', 'DJI_0010.jpg', 'WhatsApp Image 2026-10-30 at 10.39.50 (3).jpeg', 'WhatsApp Image 2026-10-30 at 10.39.50 (2).jpeg'],
    documentedFaces: ['front'], roof: 'gable',
    confirmed: ['front gable', 'pale horizontal upper siding', 'high old window ribbon', 'pale masonry and graphite frame', 'two gates', 'broad triangulated steel canopy', 'seven alternating ridge ventilators'],
    estimated: ['ridge, pitch and open truss proportions from F07 and F08', 'gate height, canopy depth and window rhythm', 'ventilator size and offsets from ridge'],
    occluded: ['rear roof extent', 'left extremity and neighboring joint', 'tree-covered right elevation'],
    conservativeDecision: 'Use one moderate gable matching the photographed front; remove the unsupported continuous raised monitor. The upper siding is pale cladding, not assumed timber.',
    confidence: 'high', facadeHeightToWidth: 0.467,
    gates: [{ x: -0.23, width: 0.20, height: 0.44 }, { x: 0.24, width: 0.17, height: 0.44 }],
  },
  B5: {
    id: 'B5', pavilionNumber: 13, revision: 'park-photos-2026',
    photos: ['DJI_0010.jpg', 'DJI_0712.jpg', 'DJI_0782.jpg', 'WhatsApp Image 2026-10-30 at 10.39.50 (1).jpeg', 'WhatsApp Image 2026-10-30 at 10.39.50.jpeg'],
    documentedFaces: ['front'], roof: 'gable',
    confirmed: ['offset front gable', 'grey upper metal cladding and ochre vertical panels', 'pale masonry', 'two large gates', 'triangulated steel canopy'],
    estimated: ['ridge height and metal panel divisions', 'paired gate reveals and truss axis from F11', 'canopy projection and joints with neighbors'],
    occluded: ['gate behind utility pole', 'rear and side roof junctions'],
    conservativeDecision: 'Replace the one-slope shed with a moderate gable; preserve B5 and all module identities. The stacked 1/3 on the sign means pavilion 13.',
    confidence: 'high', facadeHeightToWidth: 0.379,
    gates: [{ x: -0.184, width: 0.244, height: 0.50 }, { x: 0.136, width: 0.238, height: 0.50 }],
  },
  B6: {
    id: 'B6', pavilionNumber: 3, revision: 'park-photos-2026',
    photos: ['DJI_0487.jpg', 'DJI_0010.jpg', 'DJI_0712.jpg', 'DJI_0782.jpg', 'WhatsApp Image 2026-10-30 at 10.39.49 (1).jpeg', 'WhatsApp Image 2026-10-30 at 10.39.49.jpeg'],
    documentedFaces: ['front'], roof: 'three-span',
    confirmed: ['continuous broad front', 'projected corrugated fascia with varying silhouette', 'large dark multi-pane windows', 'two central gates', 'raised landings, steps, ramp and handrails', 'exposed platform supports', 'three shallow ridges and two weathered spans'],
    estimated: ['relative facade segment widths', 'fascia contour and canopy projection', 'access levels within existing floor datum'],
    occluded: ['roof vents behind trees', 'outer limits and rear elevation'],
    conservativeDecision: 'Match three low spans, two valleys and patched sheets towards B19. Keep the single folded fascia continuous with the independently selectable wing.',
    confidence: 'high', facadeHeightToWidth: 0.222,
    gates: [{ x: 0.04, width: 0.19, height: 0.66 }, { x: 0.27, width: 0.17, height: 0.66 }],
  },
  B10: {
    id: 'B10', pavilionNumber: 7, revision: 'park-photos-2026',
    photos: ['IMG_4147.JPG', 'IMG_4173.JPG', 'IMG_4235.JPG', 'IMG_4270.JPG'],
    documentedFaces: ['front'], roof: 'longitudinal-gable',
    confirmed: ['painted brick', 'graphite entrance frame', 'top-hung steel windows', 'corrugated roof and steel truss'],
    estimated: ['eave height', 'longitudinal gable pitch', 'window rhythm around the central access'],
    occluded: ['rear and end elevations'],
    conservativeDecision: 'The projected plan supplies the four door positions. Do not copy the temporary fair stands.',
    confidence: 'medium', facadeHeightToWidth: 0.132,
    gates: [], // Use wallAccesses rather than a second set of estimated gate coordinates.
  },
  B8: {
    id: 'B8', pavilionNumber: 5, revision: 'photographs-2026-11-19',
    photos: ['IMG_1765.jpeg', 'IMG_1766.jpeg', 'IMG_1767.jpeg'],
    documentedFaces: ['front', 'right'], roof: 'longitudinal-low-gable',
    confirmed: ['shallow continuous eave and pale side gable', 'local raised ribbed fascia with its own return', 'pale painted brick and graphite piers', 'louvered bays, central gate, side door and small low vents', 'grass verge and bollards'],
    estimated: ['vertical scale compared with the doors and adjacent buildings', 'roof pitch and overhang depth', 'window and pier intervals', 'width of the fascia return and vent spacing'],
    occluded: ['back elevation', 'roof beyond the raised fascia'],
    conservativeDecision: 'Carry the observed gable across the footprint and use restrained rear and west walls. The raised fascia is limited to the documented entrance bay.',
    confidence: 'high', facadeHeightToWidth: 0.185,
    gates: [{ x: 0, width: 0.108, height: 0.77 }],
  },
};

export function resolvePavilionArchitecture2026(id: string): PavilionArchitectureProfile | null {
  return Object.prototype.hasOwnProperty.call(PAVILION_ARCHITECTURE_2026, id)
    ? PAVILION_ARCHITECTURE_2026[id as PhotographedPavilionId]
    : null;
}
