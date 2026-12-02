import type { LotPricingResolution } from './utils/lotPricing2028';

export type MapClassification =
  | 'SELLABLE_LOT'
  | 'INTERNAL_STAND'
  | 'FOOD_POINT'
  | 'QUADRA'
  | 'PAVILION'
  | 'BUILDING'
  | 'RESTAURANT'
  | 'FOOD_AREA'
  | 'RESTROOM'
  | 'CHEMICAL_RESTROOM'
  | 'GATE'
  | 'PARKING'
  | 'ROAD'
  | 'PEDESTRIAN_PATH'
  | 'GREEN_AREA'
  | 'TREE'
  | 'WATER'
  | 'ADMINISTRATION'
  | 'SECURITY'
  | 'EMERGENCY'
  | 'SERVICE'
  | 'ATTRACTION'
  | 'EVENT_VENUE'
  | 'LIVESTOCK_AREA'
  | 'RURAL_EXHIBITION'
  | 'RESTRICTED_AREA'
  | 'LANDMARK'
  | 'OTHER';

export type CommercialStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'IN_NEGOTIATION'
  | 'SALE_OPEN'
  | 'SOLD'
  | 'BLOCKED'
  | 'CEDED'
  | 'UNAVAILABLE';

/** As quatro fases comerciais exibidas em todo o ecossistema. */
export type CommercialPhase = 'AVAILABLE' | 'SALE_OPEN' | 'SOLD' | 'BLOCKED' | 'CEDED';

/** Projeta qualquer estado interno em uma das quatro fases públicas. */
export function toCommercialPhase(status: CommercialStatus): CommercialPhase {
  switch (status) {
    case 'CEDED': return 'CEDED';
    case 'SALE_OPEN': return 'SALE_OPEN';
    case 'SOLD': return 'SOLD';
    case 'BLOCKED':
    case 'UNAVAILABLE':
    case 'RESERVED':
    case 'IN_NEGOTIATION': return 'BLOCKED';
    default: return 'AVAILABLE';
  }
}

export type VerificationStatus = 'DRAFT' | 'NEEDS_REVIEW' | 'VERIFIED' | 'ARCHIVED';
export type AreaValidationStatus = 'UNVALIDATED' | 'CALCULATED' | 'VALIDATED' | 'REJECTED';
export type PricingMode = 'FIXED_TOTAL' | 'PRICE_PER_SQUARE_METER' | 'NEGOTIABLE' | 'NOT_FOR_SALE';
export type CommercialUnit = 'SQUARE_METER' | 'FOOD_POINT' | 'FIXED_PACKAGE';
export type CommercialPackageRole = 'PRINCIPAL' | 'COMPONENT';
export type MapSource = 'database' | 'official-reference';
export type MapPanel = 'layers' | 'details-layers' | 'results' | 'details' | 'calibration' | null;
export type MapWorkspaceMode = '3d' | 'list' | 'edit' | 'create';
export type CameraPreset =
  | 'overview'
  | 'top'
  | 'isometric'
  | 'commercial'
  | 'pavilions'
  | 'parking'
  | 'gates'
  | 'exporural'
  | 'quadra-r'
  | 'quadra-s'
  | 'semear';
export type EntitySortOrder = 'relevance' | 'name' | 'location' | 'status';
export type EntityTableDensity = 'compact' | 'comfortable';

export type Coordinate = [number, number];

export interface PolygonGeometry {
  id: string | null;
  type: 'Polygon';
  /** GeoJSON-compatible linear rings in the local Fenasoja coordinate system. */
  coordinates: Coordinate[][];
  elevation: number;
  extrusionHeight: number;
  rotation: number;
  geometryVersion: number;
  calibrationVersion: number | null;
}

export interface MapProject {
  id: string;
  orgId: string | null;
  name: string;
  description: string | null;
  coordinateSystem: 'LOCAL_NORMALIZED' | 'GEOREFERENCED';
  referenceWidth: number;
  referenceHeight: number;
  activeVersion: number;
  isPublished: boolean;
  /** Version of the official cartographic reference synchronized into the project. */
  referenceRevision: string | null;
}

export interface MapCalibration {
  id: string;
  projectId: string;
  referenceImagePath: string | null;
  referenceImageUrl?: string | null;
  opacity: number;
  isLocked: boolean;
  imageOffsetX: number;
  imageOffsetY: number;
  imageScaleX: number;
  imageScaleY: number;
  imageRotationDegrees: number;
  pointA: Coordinate | null;
  pointB: Coordinate | null;
  knownDistanceMeters: number | null;
  mapUnitsPerMeter: number | null;
  status: 'UNVALIDATED' | 'VALIDATED' | 'INVALIDATED';
  version: number;
}

export interface MapLayer {
  id: string;
  projectId: string;
  key: string;
  name: string;
  description: string | null;
  color: string;
  opacity: number;
  isVisible: boolean;
  isLocked: boolean;
  sortOrder: number;
}

export interface MapEntity {
  id: string;
  projectId: string;
  layerId: string;
  parentEntityId: string | null;
  /** Persisted exclusive commission segment. NULL/undefined is intentionally unclassified. */
  segmentId?: string | null;
  /** Identifies whether segmentId came from the canonical DB relation or client compatibility rules. */
  segmentSource?: 'database' | 'derived';
  publicIdentifier: string;
  name: string;
  description: string | null;
  classification: MapClassification;
  verificationStatus: VerificationStatus;
  isSellable: boolean;
  isArchived: boolean;
  geometry: PolygonGeometry;
  metadata: Record<string, unknown>;
}

export interface CommercialLotSale {
  id: string;
  lotId: string;
  status: 'OPEN' | 'CONFIRMED' | 'REVERTED';
  negotiatedValue: number | null;
  pixNetAmount?: number;
}

/** Totals resolved by the existing official pricing view, including overrides. */
export interface CommercialLotOfficialPricing2028 {
  lotId: string;
  entityId: string;
  renovacaoTotal: number | null;
  segundaTotal: number | null;
  renovacaoIsManual: boolean;
  segundaIsManual: boolean;
  resolutionStatus: LotPricingResolution;
}

export interface SpaceCession {
  id?: string;
  beneficiary: string;
  purpose: string;
  marker: 'FENASOJA' | null;
}

export interface CommercialLot {
  cession?: SpaceCession | null;
  originalCessionPricing?: { renewal: number | null; second: number | null; defaultRenewal?: number | null; defaultSecond?: number | null } | null;
  id: string;
  entityId: string;
  publicIdentifier: string;
  block: string | null;
  lotNumber: string | null;
  levelLabel: string | null;
  displayName: string;
  description: string | null;
  status: CommercialStatus;
  officialAreaSqm: number | null;
  calculatedAreaSqm: number | null;
  areaValidationStatus: AreaValidationStatus;
  frontageMeters: number | null;
  depthMeters: number | null;
  pricingMode: PricingMode;
  /** Older area records use the default SQUARE_METER unit. */
  commercialUnit?: CommercialUnit;
  commercialPackageRole?: CommercialPackageRole | null;
  commercialPackagePrincipalLotId?: string | null;
  commercialPackageAnchorEntityId?: string | null;
  commercialPackageComponentName?: string | null;
  commercialPackageReconciliationPending?: boolean;
  commercialPackageRecordedStatus?: CommercialStatus;
  unitQuantity?: number | null;
  displayOrder?: number | null;
  foodType?: string | null;
  basePrice: number | null;
  pricePerSqm: number | null;
  askingPrice: number | null;
  minimumPrice: number | null;
  /** Persisted per-lot sales; absence does not authorize a price estimate. */
  sales?: readonly CommercialLotSale[];
  officialPricing2028?: CommercialLotOfficialPricing2028 | null;
  infrastructure: string[];
  hasElectricity: boolean;
  hasWater: boolean;
  hasInternet: boolean;
  isCorner: boolean;
  isCovered: boolean;
  accessibilityNotes: string | null;
  commercialNotes: string | null;
  internalNotes: string | null;
  /** Nome de exibição do comprador: nome fantasia ou, na falta, razão social. */
  currentBuyer: string | null;
  /** Identidade legal (razão social) da venda vigente, separada do nome exibido. */
  currentBuyerLegalName?: string | null;
  currentBuyerTradeName?: string | null;
  /** Venda vigente (OPEN/CONFIRMED) usada pela edição dos dados do expositor. */
  currentSaleId?: string | null;
  currentSaleStatus?: 'OPEN' | 'CONFIRMED' | null;
  /** Mais de uma venda ativa no mesmo lote: nenhum comprador é escolhido. */
  buyerConflict?: boolean;
  /** A consulta autorizada de compradores falhou: não afirmar ausência de comprador. */
  buyerIdentityUnavailable?: boolean;
  /** A public open sale shares the sold fill but has no confirmation glyph. */
  publicSaleConfirmed?: boolean;
  saleLogoUrl?: string | null;
  reservationExpiresAt: string | null;
  saleDate: string | null;
  salespersonName: string | null;
  activeContractNumber: string | null;
  archivedAt: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MapActivity {
  id: string;
  entityId: string | null;
  lotId: string | null;
  action: string;
  reason: string | null;
  actorUserId: string | null;
  actorName?: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string;
}

export interface LotContractVersion {
  id: string;
  contractNumber: string | null;
  version: number;
  originalName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
  supersededAt: string | null;
  signedUrl: string;
}

export interface CommercialMapData {
  source: MapSource;
  sourceMessage: string | null;
  project: MapProject;
  calibration: MapCalibration | null;
  layers: MapLayer[];
  entities: MapEntity[];
  lots: CommercialLot[];
  /** Assinatura do estado comercial lida no início desta carga (mapa completo). */
  revision?: string | null;
  /** Commission scope only: off-segment park geometry for normal and visit views (never commercial data). */
  parkContextEntities?: MapEntity[];
  scope?: {
    mode: 'full' | 'commission';
    commissionId?: string;
    segmentId?: string;
    boundaryData?: Record<string, unknown>;
    cameraConfig?: Record<string, unknown>;
  };
}

export type CommercialMapQueryScope =
  | { mode: 'full' }
  | {
      mode: 'commission';
      commissionId: string;
      segmentId: string;
    };

export interface MapPermissions {
  canView: boolean;
  canEdit: boolean;
  canEditGeometry: boolean;
  canManageLots: boolean;
  /** Edição manual dos valores 2028 (Renovação / 2ª Etapa). */
  canEditPricing: boolean;
  canManageSales: boolean;
  canManageContracts: boolean;
  canManageLayers: boolean;
  /** Painel "Interesse por áreas e lotes" e gestão dos links públicos. */
  canViewMapAnalytics: boolean;
  isMapAdmin: boolean;
}

export interface GeometryValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  areaMapUnits: number;
}
