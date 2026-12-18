export type OriginsReadingMode = 'municipalities' | 'connections';
export type OriginsConnectionMethod = 'geodesic' | 'road';
export type OriginsFramePreset = 'sul-sp' | 'rs' | 'brasil' | 'origens';

export interface OriginsHeadquarters {
  ibgeCode: string;
  name: string;
  uf: string;
  parkName: string;
  parkLat: number;
  parkLng: number;
}

export interface MunicipalityOriginSummary {
  ibgeCode: string;
  name: string;
  uf: string;
  lat: number;
  lng: number;
  isHeadquarters: boolean;
  cnpjCount: number;
  orderCount: number;
  lotCount: number;
  geodesicDistanceKm: number;
  roadDistanceKm: number | null;
  roadDurationSeconds: number | null;
  hasRoadRoute: boolean;
}

export interface OriginsReconciliationSummary {
  activeRecords: number;
  pendingSignatureRecords: number;
  confirmedSignatureRecords: number;
  partialSignatureRecords: number;
  legacyUnverifiedRecords: number;
  confirmedCnpjOrders: number;
  confirmedCpfOrders: number;
  confirmedInvalidDocOrders: number;
  confirmedDistinctCnpjs: number;
  locatedDistinctCnpjs: number;
  unconfirmedMunicipalityCnpjs: number;
  divergentExhibitorDocOrders: number;
  confirmedCnpjLots: number;
  excludedCessionLots: number;
}

export interface OriginsRoadCoverage {
  totalExternalMunicipalities: number;
  coveredExternalMunicipalities: number;
  provider: string | null;
  datasetVersion: string | null;
  attribution: string | null;
}

export interface OriginsProvenance {
  salesUpdatedAt: string;
  cnpjBatchCompetencia: string | null;
  cnpjBatchProcessedAt: string | null;
  cnpjBatchSource: string;
  ibgeSource: string;
}

export interface OriginsCapabilities {
  canViewDetails: boolean;
  canOpenSaleLinks: boolean;
}

export interface ExhibitorOriginsSummaryPayload {
  projectId: string;
  headquarters: OriginsHeadquarters;
  municipalities: MunicipalityOriginSummary[];
  reconciliation: OriginsReconciliationSummary;
  roadRouteCoverage: OriginsRoadCoverage;
  provenance: OriginsProvenance;
  capabilities: OriginsCapabilities;
}

export interface ExhibitorOriginSaleLink {
  orderId: string;
  reference: string;
  lotCount: number;
}

export interface MunicipalityExhibitorRow {
  cnpj: string;
  tradeName: string | null;
  legalName: string | null;
  displayName: string;
  lotCount: number;
  orderCount: number;
  exhibitorDocumentDivergence: boolean;
  orders: ExhibitorOriginSaleLink[];
}

export interface MunicipalityDetailPayload {
  municipality: {
    ibgeCode: string;
    name: string;
    uf: string;
  };
  total: number;
  limit: number;
  offset: number;
  canOpenSaleLinks: boolean;
  rows: MunicipalityExhibitorRow[];
}

export interface OriginRoadRouteItem {
  ibgeCode: string;
  distanceKm: number;
  durationSeconds: number | null;
  provider: string;
  datasetVersion: string;
  attribution: string;
  coordinates: [number, number][]; // [lng, lat]
}

export interface OriginRoadRoutesPayload {
  projectId: string;
  destination: {
    key: string;
    label: string;
    lat: number;
    lng: number;
  };
  totalExternalMunicipalities: number;
  coveredMunicipalities: number;
  missingMunicipalities: Array<{ ibgeCode: string; name: string; uf: string }>;
  routes: OriginRoadRouteItem[];
}

export interface ResolvedOriginsProject {
  projectId: string;
  orgId: string;
  projectName: string;
  capabilities: {
    canViewSummary: boolean;
    canViewDetails: boolean;
    canOpenSaleLinks: boolean;
  };
}
