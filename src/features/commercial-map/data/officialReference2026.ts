import type { CommercialLot, CommercialMapData, Coordinate, MapEntity, PolygonGeometry } from '../types';
import { DEFAULT_REFERENCE_LAYERS, MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT, OFFICIAL_REFERENCE_IMAGE } from '../constants';
import { getExporuralReference, sourcePolygonAreaSqm } from './exporuralReference2026';
import { getExternalLotOfficialArea } from './externalLotOfficialAreas';
import { PAVILION_MODULE_AREA_REVISION } from './pavilionModuleOfficialAreas';
import {
  officialBaseEntities, OFFICIAL_EXTERIOR_ENTITIES, OFFICIAL_REFERENCE_REVISION, referenceEntityId as entityId,
  referenceSlug as slug, reconstructReferenceEntities, isNonPermanentRemovedIdentifier,
} from './officialExterior2026';
export { OFFICIAL_2026_SOURCE_MANIFEST, OFFICIAL_2026_CARTOGRAPHIC_LOT_GAP, OFFICIAL_REFERENCE_REVISION,
  officialPdfPointToLocal, officialLocalPointToPdf, OFFICIAL_RESTROOM_CENTERS_2026,
  NON_PERMANENT_REMOVED_IDENTIFIERS_2026, isNonPermanentRemovedIdentifier } from './officialExterior2026';
import {
  createCommercialPavilionReferenceProjectionFrame,
  DEFAULT_COMMERCIAL_PAVILION_REFERENCE_PROJECTION,
  projectCommercialPavilionReferencePoint,
  projectCommercialPavilionReferenceRect,
  type CommercialPavilionReferenceCell,
  type CommercialPavilionReferenceProjection,
} from './commercialPavilionReference';
import {
  PAVILION1_COMMERCIAL_REFERENCE_CELLS,
  PAVILION1_COMMERCIAL_REFERENCE_PROJECTION,
} from './pavilion1CommercialReference';
import { PAVILION12_COMMERCIAL_REFERENCE_CELLS } from './pavilion12CommercialReference';
import {
  PAVILION14_COMMERCIAL_REFERENCE_CELLS,
  PAVILION14_COMMERCIAL_REFERENCE_PROJECTION,
} from './pavilion14CommercialReference';
import {
  PAVILION3_COMMERCIAL_REFERENCE_CELLS,
} from './pavilion3CommercialReference';
import {
  PAVILION5_COMMERCIAL_REFERENCE_CELLS,
  PAVILION5_COMMERCIAL_REFERENCE_PROJECTION,
} from './pavilion5CommercialReference';
import {
  PAVILION7_COMMERCIAL_REFERENCE_CELLS,
  PAVILION7_COMMERCIAL_REFERENCE_PROJECTION,
} from './pavilion7CommercialReference';
import {
  PAVILION8_COMMERCIAL_REFERENCE_CELLS,
  PAVILION8_COMMERCIAL_REFERENCE_PROJECTION,
} from './pavilion8CommercialReference';
import {
  PAVILION13_COMMERCIAL_REFERENCE_CELLS,
  PAVILION13_COMMERCIAL_REFERENCE_PROJECTION,
} from './pavilion13CommercialReference';
import { commercialPavilionModelBounds } from '../utils/commercialPavilions';

function pavilionModuleGeometry(
  pavilion: MapEntity,
  cell: CommercialPavilionReferenceCell,
  facingRadians: number,
  projection: CommercialPavilionReferenceProjection,
): PolygonGeometry {
  const projectPoint = pavilionModulePointProjector(pavilion, facingRadians, projection, cell);
  const normalizedFootprint = cell.shape?.footprint ?? [
    [cell.centerX - cell.width / 2, cell.centerZ - cell.depth / 2],
    [cell.centerX + cell.width / 2, cell.centerZ - cell.depth / 2],
    [cell.centerX + cell.width / 2, cell.centerZ + cell.depth / 2],
    [cell.centerX - cell.width / 2, cell.centerZ + cell.depth / 2],
  ];
  const corners = normalizedFootprint.map(projectPoint);
  corners.push([...corners[0]] as Coordinate);
  return {
    id: null,
    type: 'Polygon',
    coordinates: [corners],
    elevation: pavilion.geometry.elevation,
    extrusionHeight: 0,
    rotation: facingRadians,
    geometryVersion: 1,
    calibrationVersion: null,
  };
}

function pavilionModulePointProjector(
  pavilion: MapEntity,
  facingRadians: number,
  projection: CommercialPavilionReferenceProjection,
  metricCell?: CommercialPavilionReferenceCell,
): (point: readonly [number, number]) => Coordinate {
  const ring = pavilion.geometry.coordinates[0];
  const xs = ring.map(([x]) => x);
  const zs = ring.map(([, z]) => z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const modelBounds = commercialPavilionModelBounds({
    width: maxX - minX,
    depth: maxZ - minZ,
  }, facingRadians);
  const shortSide = Math.min(modelBounds.width, modelBounds.depth);
  const clearWidth = modelBounds.width - 2 * shortSide * 0.025 - 2 * shortSide * 0.065;
  const clearDepth = modelBounds.depth - 2 * shortSide * 0.025 - 2 * shortSide * 0.065;
  const projectionFrame = createCommercialPavilionReferenceProjectionFrame(
    projection,
    { width: clearWidth, depth: clearDepth },
  );
  const cosine = Math.cos(facingRadians);
  const sine = Math.sin(facingRadians);
  // Keep reference polygon/picking geometry consistent with the metric cell
  // containment used by the instanced renderer, without changing persisted IDs.
  const projectedCell = metricCell?.metricAspectRatio
    ? projectCommercialPavilionReferenceRect(metricCell, projectionFrame) : null;
  const rawCell = projectedCell && metricCell
    ? projectCommercialPavilionReferenceRect({ ...metricCell, metricAspectRatio: undefined }, projectionFrame) : null;
  return (point) => {
    let [localX, localZ] = projectCommercialPavilionReferencePoint(
      point,
      projectionFrame,
    );
    if (projectedCell && rawCell) {
      localX = rawCell.centerX + (localX - rawCell.centerX) * projectedCell.width / rawCell.width;
      localZ = rawCell.centerZ + (localZ - rawCell.centerZ) * projectedCell.depth / rawCell.depth;
    }
    return [
      centerX + localX * cosine + localZ * sine,
      centerZ - localX * sine + localZ * cosine,
    ];
  };
}

function pavilionModuleLabelAnchor(
  pavilion: MapEntity,
  cell: CommercialPavilionReferenceCell,
  facingRadians: number,
  projection: CommercialPavilionReferenceProjection,
): Coordinate {
  return pavilionModulePointProjector(
    pavilion,
    facingRadians,
    projection,
  )(cell.labelAnchor);
}



interface PavilionModuleReference {
  publicIdentifier: string;
  pavilionNumber: number;
  block: string;
  layoutRevision: string;
  source: string;
  facingRadians: number;
  segmentId: string | null;
  cells: readonly CommercialPavilionReferenceCell[];
  projection?: CommercialPavilionReferenceProjection;
}

const pavilionModuleReferences: readonly PavilionModuleReference[] = [
  {
    publicIdentifier: 'B1',
    pavilionNumber: 1,
    block: 'P1',
    layoutRevision: '2026.4-p1.3',
    source: 'Croqui Pavilhão 1 - Fenasoja 2026.pdf',
    facingRadians: Math.PI / 2,
    segmentId: 'industria-comercio-servicos',
    cells: PAVILION1_COMMERCIAL_REFERENCE_CELLS,
    projection: PAVILION1_COMMERCIAL_REFERENCE_PROJECTION,
  },
  {
    publicIdentifier: 'B2',
    pavilionNumber: 14,
    block: 'P14',
    layoutRevision: '2026.4-p14.2',
    source: 'WhatsApp Image 2026-08-25 at 03.11.58.jpeg',
    facingRadians: Math.PI / 2,
    segmentId: 'industria-comercio-servicos',
    cells: PAVILION14_COMMERCIAL_REFERENCE_CELLS,
    projection: PAVILION14_COMMERCIAL_REFERENCE_PROJECTION,
  },
  {
    publicIdentifier: 'B3',
    pavilionNumber: 12,
    block: 'P12',
    layoutRevision: '2026.4-p12.1',
    source: 'Anexo 1 e Anexo 6 — Pavilhão 12 — Indústria, Comércio e Serviços',
    facingRadians: Math.PI,
    segmentId: 'industria-comercio-servicos',
    cells: PAVILION12_COMMERCIAL_REFERENCE_CELLS,
  },
  {
    publicIdentifier: 'B4',
    pavilionNumber: 8,
    block: 'P8',
    layoutRevision: '2028.1-p8.2',
    source: 'Planta PAVILHÃO 8 - Fenasoja 2028.pdf',
    facingRadians: Math.PI,
    segmentId: 'industria-comercio-servicos',
    cells: PAVILION8_COMMERCIAL_REFERENCE_CELLS,
    projection: PAVILION8_COMMERCIAL_REFERENCE_PROJECTION,
  },
  {
    publicIdentifier: 'B5',
    pavilionNumber: 13,
    block: 'P13',
    layoutRevision: '2026.4-p13.1',
    source: 'Croqui Pavilhão 13 - Fenasoja 2026_page-0001.jpg',
    facingRadians: Math.PI,
    segmentId: 'industria-comercio-servicos',
    cells: PAVILION13_COMMERCIAL_REFERENCE_CELLS,
    projection: PAVILION13_COMMERCIAL_REFERENCE_PROJECTION,
  },
  {
    publicIdentifier: 'B6',
    pavilionNumber: 3,
    block: 'P3',
    layoutRevision: '2026.4-p3.3',
    source: 'Croqui Pavilhão 3 - Fenasoja 2026.pdf',
    facingRadians: Math.PI,
    segmentId: 'industria-comercio-servicos',
    cells: PAVILION3_COMMERCIAL_REFERENCE_CELLS,
  },
  {
    publicIdentifier: 'B8',
    pavilionNumber: 5,
    block: 'P5',
    layoutRevision: '2026.4-p5.2',
    source: 'Croqui Pavilhão 5 - Fenasoja 2026.pdf',
    facingRadians: 0,
    segmentId: null,
    cells: PAVILION5_COMMERCIAL_REFERENCE_CELLS,
    projection: PAVILION5_COMMERCIAL_REFERENCE_PROJECTION,
  },
  {
    publicIdentifier: 'B10',
    pavilionNumber: 7,
    block: 'P7',
    layoutRevision: '2028.1-p7.57',
    source: 'Ajuste_Pav07.pdf (setembro/2026)',
    facingRadians: 0,
    segmentId: null,
    cells: PAVILION7_COMMERCIAL_REFERENCE_CELLS,
    projection: PAVILION7_COMMERCIAL_REFERENCE_PROJECTION,
  },
];

const pavilionModuleEntities: MapEntity[] = pavilionModuleReferences.flatMap((reference) => {
  const pavilion = officialBaseEntities.find(
    (entity) => entity.publicIdentifier === reference.publicIdentifier,
  );
  if (!pavilion) {
    throw new Error(
      `${reference.publicIdentifier}: pavilhão oficial não encontrado para projetar os módulos internos.`,
    );
  }
  const projection = reference.projection
    ?? DEFAULT_COMMERCIAL_PAVILION_REFERENCE_PROJECTION;
  return reference.cells.map((cell) => {
    const publicIdentifier = `${reference.publicIdentifier}-M${String(cell.number).padStart(3, '0')}`;
    const normalizedFootprint = cell.shape?.footprint ?? [
      [cell.centerX - cell.width / 2, cell.centerZ - cell.depth / 2],
      [cell.centerX + cell.width / 2, cell.centerZ - cell.depth / 2],
      [cell.centerX + cell.width / 2, cell.centerZ + cell.depth / 2],
      [cell.centerX - cell.width / 2, cell.centerZ + cell.depth / 2],
      [cell.centerX - cell.width / 2, cell.centerZ - cell.depth / 2],
    ] as const;
    const renderParts = cell.shape?.renderParts ?? [cell];
    return {
      id: entityId(publicIdentifier),
      projectId: pavilion.projectId,
      layerId: 'reference:commercial',
      parentEntityId: pavilion.id,
      segmentId: reference.segmentId,
      ...(reference.segmentId ? { segmentSource: 'derived' as const } : {}),
      publicIdentifier,
      name: `Módulo ${cell.label}`,
      description: `Módulo comercial neutro do Pavilhão ${reference.pavilionNumber}, sem expositor vinculado.`,
      classification: 'INTERNAL_STAND',
      verificationStatus: 'NEEDS_REVIEW',
      isSellable: true,
      isArchived: false,
      geometry: pavilionModuleGeometry(
        pavilion,
        cell,
        reference.facingRadians,
        projection,
      ),
      metadata: {
        seedManaged: true,
        sourceRevision: OFFICIAL_REFERENCE_REVISION,
        layoutRevision: reference.layoutRevision,
        ...(reference.projection ? {
          planCoordinateTransform: projection.coordinateTransform,
          projectionFit: projection.fit,
          projectionAlignment: {
            x: projection.alignX ?? 'center',
            z: projection.alignZ ?? 'center',
          },
          ...(projection.metricWidthM && projection.metricDepthM ? {
            metricReference: {
              widthM: projection.metricWidthM,
              depthM: projection.metricDepthM,
            },
          } : {}),
        } : {}),
        source: reference.source,
        cartographicConfidence: 'official_visual_reference',
        officialMeasurements: false,
        buyerDataImported: false,
        parentPublicIdentifier: reference.publicIdentifier,
        pavilionModuleKey: cell.id,
        pavilionPublicIdentifier: reference.publicIdentifier,
        pavilionNumber: reference.pavilionNumber,
        commercialBlock: reference.block,
        moduleNumber: cell.number,
        lotNumber: cell.lotNumber,
        moduleType: cell.type,
        areaM2: cell.areaM2 ?? null,
        areaAssignment: cell.areaM2 == null
          ? 'unassigned'
          : `documental:${cell.areaEvidence ?? 'nominal'}`,
        ...(cell.areaM2 == null ? {} : {
          areaSource: {
            revision: PAVILION_MODULE_AREA_REVISION,
            document: cell.source.document,
            evidence: cell.areaEvidence,
            method: cell.areaMethod,
            caveat: cell.areaCaveat,
          },
        }),
        normalizedFootprint: {
          centerX: cell.centerX,
          centerZ: cell.centerZ,
          width: cell.width,
          depth: cell.depth,
        },
        normalizedFootprintPolygon: normalizedFootprint,
        renderParts: renderParts.map((part) => ({
          centerX: part.centerX,
          centerZ: part.centerZ,
          width: part.width,
          depth: part.depth,
        })),
        normalizedLabelAnchor: cell.labelAnchor,
        orientation: cell.orientation,
        sequenceOrientation: cell.sequenceOrientation,
        labelAnchor: pavilionModuleLabelAnchor(
          pavilion,
          cell,
          reference.facingRadians,
          projection,
        ),
        sortOrder: cell.sortOrder,
        group: cell.group,
        cluster: cell.cluster,
        sourceDiscrepancy: cell.source.discrepancy,
        ...(reference.segmentId ? {
          segmentId: reference.segmentId,
          segmentCode: 'INDUSTRIA_COMERCIO_SERVICOS',
          segmentName: 'Indústria, Comércio e Serviços',
        } : {}),
      },
    } satisfies MapEntity;
  });
});


export const OFFICIAL_REFERENCE_ENTITIES = [...OFFICIAL_EXTERIOR_ENTITIES, ...reconstructReferenceEntities(pavilionModuleEntities)];
export const OFFICIAL_RENDERED_ENTITIES = OFFICIAL_REFERENCE_ENTITIES.filter(entity => !isNonPermanentRemovedIdentifier(entity.publicIdentifier));

const officialLotEntities = OFFICIAL_REFERENCE_ENTITIES.filter((entity) => (
  entity.classification === 'SELLABLE_LOT' || entity.classification === 'INTERNAL_STAND'
));

export const OFFICIAL_REFERENCE_LOTS: CommercialLot[] = officialLotEntities.map((entity) => {
  const isPavilionModule = entity.classification === 'INTERNAL_STAND';
  const block = isPavilionModule
    ? String(entity.metadata.commercialBlock)
    : String(entity.metadata.block);
  const number = String(entity.metadata.lotNumber);
  const exporuralReference = getExporuralReference(block, number);
  // Precedência: Exporural (medida e calibrada) primeiro; depois a tabela
  // documental externa (ICS externa, Espaço do Automóvel e faixa Q/V).
  // Pavilhões e demais quadras seguem sem área documental.
  const externalReference = !isPavilionModule && !exporuralReference
    ? getExternalLotOfficialArea(block, Number(number))
    : undefined;
  const officialAreaSqm = exporuralReference?.officialAreaSqm
    ?? externalReference?.officialAreaSqm
    ?? null;
  // Área calculada só existe onde há geometria calibrada (Exporural).
  const calculatedAreaSqm = exporuralReference
    ? sourcePolygonAreaSqm(exporuralReference.sourcePolygon)
    : null;
  // Validação CADASTRAL da área documental — não é validação métrica da
  // geometria simplificada, que permanece cartográfica.
  const areaValidationStatus = exporuralReference || externalReference
    ? 'VALIDATED'
    : 'UNVALIDATED';
  return {
    id: isPavilionModule
      ? `reference:2026:lot:${slug(entity.publicIdentifier)}`
      : `reference:2026:lot:${slug(`${block}-${number}`)}`,
    entityId: entity.id,
    publicIdentifier: entity.publicIdentifier,
    block,
    lotNumber: number,
    levelLabel: null,
    displayName: isPavilionModule ? `Módulo ${number}` : `Lote ${number}`,
    description: isPavilionModule
      ? `Módulo comercial neutro do Pavilhão ${String(entity.metadata.pavilionNumber)}, sem expositor vinculado.`
      : `Unidade numerada da Quadra ${block} conforme a planta oficial Fenasoja 2026.`,
    status: 'BLOCKED',
    officialAreaSqm,
    calculatedAreaSqm,
    areaValidationStatus,
    frontageMeters: null,
    depthMeters: null,
    pricingMode: 'NOT_FOR_SALE',
    basePrice: null,
    pricePerSqm: null,
    askingPrice: null,
    minimumPrice: null,
    infrastructure: [],
    hasElectricity: false,
    hasWater: false,
    hasInternet: false,
    isCorner: false,
    isCovered: isPavilionModule,
    accessibilityNotes: null,
    commercialNotes: null,
    internalNotes: null,
    currentBuyer: null,
    reservationExpiresAt: null,
    saleDate: null,
    salespersonName: null,
    activeContractNumber: null,
    archivedAt: null,
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
  };
});

export const OFFICIAL_REFERENCE_DATA: CommercialMapData = {
  source: 'official-reference',
  sourceMessage: 'Referência cartográfica sem importar compradores: os 95 lotes da Exporural possuem áreas cadastrais validadas; o inventário ativo dos oito pavilhões contém 1.201 módulos, incluindo os 57 boxes oficiais de 7,50 m² do Pavilhão 7. Disponibilidade e preços comerciais devem ser consultados na base persistida.',
  project: {
    id: 'reference:fenasoja-2026',
    orgId: null,
    name: 'Parque Fenasoja — referência oficial 2026',
    description: 'Digitalização versionada do mapa oficial de 29/04/2026, com quadras, lotes, vias e infraestrutura; sem dados de ocupação empresarial.',
    coordinateSystem: 'LOCAL_NORMALIZED',
    referenceWidth: MAP_REFERENCE_WIDTH,
    referenceHeight: MAP_REFERENCE_HEIGHT,
    activeVersion: 6,
    isPublished: false,
    referenceRevision: OFFICIAL_REFERENCE_REVISION,
  },
  calibration: {
    id: 'reference:2026:calibration',
    projectId: 'reference:fenasoja-2026',
    referenceImagePath: OFFICIAL_REFERENCE_IMAGE,
    referenceImageUrl: OFFICIAL_REFERENCE_IMAGE,
    opacity: 0.2,
    isLocked: true,
    imageOffsetX: 0,
    imageOffsetY: 0,
    imageScaleX: 1,
    imageScaleY: 1,
    imageRotationDegrees: 0,
    pointA: null,
    pointB: null,
    knownDistanceMeters: null,
    mapUnitsPerMeter: null,
    status: 'UNVALIDATED',
    version: 5,
  },
  layers: DEFAULT_REFERENCE_LAYERS,
  entities: OFFICIAL_RENDERED_ENTITIES,
  lots: OFFICIAL_REFERENCE_LOTS,
};
