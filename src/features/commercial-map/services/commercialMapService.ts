import { assertCommercialSnapshotRevision } from '../utils/commercialSnapshotRevision';
import type { LotBuyerSummaryRow } from '../utils/lotBuyerSummary';
import { buyerDisplayName } from '../utils/buyerDisplayName';
import { captureCommercialMapStageRecorder, type CommercialMapStageRecorder } from '../utils/performanceDiagnostics';
import { awaitCommercialMapRequest, boundedSignal, measureCommercialMapOperation, throwIfMapRequestAborted } from '../utils/commercialMapOperation';
import { supabase } from '@/integrations/supabase/client';
import { registerPrivateContractUpload } from './contractUpload';
import { reconcileExporuralReference } from '../data/reconcileExporuralReference';
import type {
  CommercialLot,
  CommercialMapData,
  CommercialMapQueryScope,
  LotContractVersion,
  MapActivity,
  MapCalibration,
  MapEntity,
  MapLayer,
  MapProject,
  PolygonGeometry,
} from '../types';
import { validateContractFile } from '../utils/contracts';
import type { SaleContract } from '../dashboard/salesOrders/salesOrdersService';
import {
  getCommercialMapSegment,
  type CommercialMapSegmentId,
} from '../data/commercialMapSegments';
import { isCommissionInventoryConsistent } from '../utils/commissionInventory';
import { normalizeLotSales, normalizeOfficialLotPricing2028, type OfficialLotPricing2028Row, type PersistedLotSaleRow } from '../utils/commercialLotFinancialData';

interface ProjectRow {
  id: string; org_id: string; name: string; description: string | null; coordinate_system: MapProject['coordinateSystem'];
  reference_width: number | string; reference_height: number | string; reference_revision?: string | null;
  active_version: number; is_published: boolean;
}
interface LayerRow {
  id: string; project_id: string; layer_key: string; name: string; description: string | null; color: string;
  opacity: number | string; is_visible: boolean; is_locked: boolean; sort_order: number;
}
interface CalibrationRow {
  id: string; project_id: string; reference_image_path: string | null; opacity: number | string; is_locked: boolean;
  image_offset_x: number | string; image_offset_y: number | string; image_scale_x: number | string; image_scale_y: number | string;
  image_rotation_degrees: number | string;
  point_a: MapCalibration['pointA']; point_b: MapCalibration['pointB']; known_distance_meters: number | string | null;
  map_units_per_meter: number | string | null; status: MapCalibration['status']; version: number;
}
interface EntityRow {
  id: string; project_id: string; layer_id: string; parent_entity_id: string | null; public_identifier: string;
  segment_id?: string | null;
  name: string; description: string | null; classification: MapEntity['classification'];
  verification_status: MapEntity['verificationStatus']; is_sellable: boolean; is_archived: boolean; metadata: Record<string, unknown> | null;
}
interface SegmentRow {
  id: string;
  project_id: string;
  slug: string;
  display_name: string;
  boundary_data: Record<string, unknown>;
  camera_config: Record<string, unknown>;
  is_active: boolean;
}
interface SegmentLookupRow { id: string; slug: string; }
interface GeometryRow {
  id: string; entity_id: string; geometry: { type: 'Polygon'; coordinates: [number, number][][] };
  elevation: number | string; extrusion_height: number | string; rotation: number | string; version: number; calibration_version: number | null;
}
interface PriceRow { is_active: boolean; pricing_mode: CommercialLot['pricingMode']; base_price: number | string | null; price_per_sqm: number | string | null; asking_price: number | string | null; minimum_price: number | string | null; }
interface ReservationRow { status: string; company_name: string; expires_at: string; responsible_name: string | null; }
interface NegotiationRow { status: string; company_name: string; contact_name: string | null; }
interface SaleRow extends PersistedLotSaleRow { buyer_name: string; buyer_trade_name?: string | null; sale_date: string; salesperson_name: string; contract_number: string | null; }
interface FinancialEntityRow { id: string; pricing: OfficialLotPricing2028Row | OfficialLotPricing2028Row[] | null; }
interface ContractRow { is_active: boolean; contract_number: string | null; }
interface LotRow {
  id: string; entity_id: string; public_identifier: string; block: string | null; lot_number: string | null; level_label: string | null; display_name: string;
  description: string | null; status: CommercialLot['status']; official_area_sqm: number | string | null; calculated_area_sqm: number | string | null;
  area_validation_status: CommercialLot['areaValidationStatus']; frontage_meters: number | string | null; depth_meters: number | string | null;
  lot_prices: PriceRow[] | PriceRow | null; lot_reservations: ReservationRow[] | null; lot_negotiations: NegotiationRow[] | null;
  lot_sales: SaleRow[] | null; lot_contracts: ContractRow[] | null;
  financial_entity?: FinancialEntityRow | null;
  infrastructure: string[] | null; has_electricity: boolean; has_water: boolean; has_internet: boolean; is_corner: boolean; is_covered: boolean;
  accessibility_notes: string | null; commercial_notes: string | null; internal_notes: string | null; archived_at: string | null;
  created_by: string | null; updated_by: string | null; created_at: string | null; updated_at: string | null;
  commercial_unit?: CommercialLot['commercialUnit'];
  cession_id?: string | null;
  cession?: CommercialLot['cession'];
  cession_original_pricing?: CommercialLot['originalCessionPricing'];
  commercial_package_role?: CommercialLot['commercialPackageRole'];
  commercial_package_principal_lot_id?: string | null;
  commercial_package_reconciliation_pending?: boolean;
  unit_quantity?: number | null;
  display_order?: number | null;
  food_type?: string | null;
}
/** Every relation column consumed by mapLot; no history/blob payloads. */
const OFFICIAL_PRICING_EMBED = `financial_entity:map_entities!commercial_lots_entity_id_fkey(id,
  pricing:commercial_lot_pricing_2028!commercial_lots_entity_id_fkey(lot_id,entity_id,renovacao_total,segunda_total,renovacao_is_manual,segunda_is_manual,resolution_status))`;
/** Carga completa: os preços 2028 vêm numa consulta única por projeto (ver fetchProjectPricing2028). */
const COMMERCIAL_LOT_BASE_SELECT = `*,cession:commercial_space_cessions!lot_cession_project_fk(id,beneficiary,purpose,marker),
  lot_prices(is_active,pricing_mode,base_price,price_per_sqm,asking_price,minimum_price),
  lot_reservations(status,company_name,expires_at,responsible_name),
  lot_negotiations(status,company_name),
  lot_sales(id,lot_id,status,negotiated_value,pix_net_amount,buyer_name,buyer_trade_name,sale_date,salesperson_name,contract_number),
  lot_contracts!lot_contracts_lot_id_fkey(is_active,contract_number)`;
const PRICING_2028_COLUMNS = 'lot_id,entity_id,public_identifier,official_area_sqm,renovacao_total,segunda_total,renovacao_is_manual,segunda_is_manual,resolution_status';
export const COMMERCIAL_LOT_SELECT = `*,cession:commercial_space_cessions!lot_cession_project_fk(id,beneficiary,purpose,marker),
  lot_prices(is_active,pricing_mode,base_price,price_per_sqm,asking_price,minimum_price),
  lot_reservations(status,company_name,expires_at,responsible_name),
  lot_negotiations(status,company_name),
  lot_sales(id,lot_id,status,negotiated_value,pix_net_amount,buyer_name,buyer_trade_name,sale_date,salesperson_name,contract_number),
  lot_contracts!lot_contracts_lot_id_fkey(is_active,contract_number),
  ${OFFICIAL_PRICING_EMBED}`;

interface ActivityRow {
  id: string; entity_id: string | null; lot_id: string | null; action: string; reason: string | null; actor_user_id: string | null;
  before_state: Record<string, unknown> | null; after_state: Record<string, unknown> | null; created_at: string;
}

// Tables are introduced by this migration and are not present in the checked-in generated Supabase type snapshot yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

// PostgREST caps every response at 1000 rows. The park already exceeds that
// (1.7k+ entities/geometries), so unpaginated queries silently truncate whole
// pavilions out of the map. Page through with a stable ordering until a short
// page signals the end.
const MAP_PAGE_SIZE = 1000;

export interface CommercialMapFetchOptions {
  includeReferenceImage?: boolean;
  signal?: AbortSignal;
  recordStage?: CommercialMapStageRecorder;
}

export interface LotSaleHistory {
  orderId: string;
  publicIdentifierSnapshot: string;
  /** Nome de exibição (fantasia ou razão social). */
  buyerName: string;
  buyerLegalName: string;
  buyerTradeName: string | null;
  stage: string;
  paymentType: string;
  paymentMethod: string;
  officialArea: number;
  itemTotal: number;
  spacesSubtotal?: number;
  feesTotal?: number;
  fees?: { admin: number; ppci: number; cleaning: number };
  orderTotal?: number;
  pixDiscount?: { gross: number; amount: number };
  createdAt: string;
  saleDate: string | null;
  salespersonName: string | null;
  contractNumber: string | null;
  installments: Array<{ number: number; dueDate: string; amount: number; status: string }>;
}
interface MapReadContext { signal?: AbortSignal; recordStage: CommercialMapStageRecorder }
// Existing migration-backed query builders are untyped; preserve their payload.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mapRequest = (query: any, context: MapReadContext): Promise<any> => awaitCommercialMapRequest(query, context.signal);

/** Limites próprios: verificações secundárias nunca prendem lotes e geometria. */
export const MAP_REVISION_OPEN_TIMEOUT_MS = 8_000;
export const MAP_MAINTENANCE_OPEN_TIMEOUT_MS = 6_000;

/** Revisão lida em paralelo: indicador de mudança, não prova de snapshot atômico.
 * Esgotado o limite, o mapa abre com revisão "não verificada" e o monitor a busca depois. */
async function boundedRevision(projectId: string, context: MapReadContext): Promise<{ data: unknown; error: unknown }> {
  const bounded = boundedSignal(context.signal, MAP_REVISION_OPEN_TIMEOUT_MS);
  try {
    return await measureCommercialMapOperation<{ data: unknown; error: unknown }>(context.recordStage, 'revision',
      () => awaitCommercialMapRequest(db.rpc('commercial_map_revision', { p_project_id: projectId }), bounded.signal));
  } catch (error) {
    throwIfMapRequestAborted(context.signal);
    return { data: null, error };
  } finally { bounded.dispose(); }
}

/** A expiração continua no servidor; se demorar, a leitura segue com os estados persistidos. */
async function boundedMaintenance(orgId: string, context: MapReadContext): Promise<{ error: { code?: string; message?: string } | null }> {
  const bounded = boundedSignal(context.signal, MAP_MAINTENANCE_OPEN_TIMEOUT_MS);
  try {
    return await measureCommercialMapOperation<{ error: { code?: string; message?: string } | null }>(context.recordStage, 'reservation-maintenance',
      () => awaitCommercialMapRequest(db.rpc('expire_commercial_reservations', { p_org_id: orgId }), bounded.signal));
  } catch (error) {
    throwIfMapRequestAborted(context.signal);
    context.recordStage('reservation-maintenance:skipped', { reason: (error as { name?: string })?.name === 'AbortError' ? 'timeout' : 'error' });
    return { error: null };
  } finally { bounded.dispose(); }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAllRows(buildQuery: () => any, stage: string, context: MapReadContext, orderColumn = 'id'): Promise<{ data: any[] | null; error: any }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all: any[] = [];
  for (let from = 0; ; from += MAP_PAGE_SIZE) {
    throwIfMapRequestAborted(context.signal);
    const { data, error } = await measureCommercialMapOperation<Awaited<ReturnType<typeof fetchAllRows>>>(context.recordStage, `${stage}:page-${from / MAP_PAGE_SIZE}`, () => mapRequest(buildQuery()
      .order(orderColumn)
      .range(from, from + MAP_PAGE_SIZE - 1), context));
    if (error) return { data: null, error };
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < MAP_PAGE_SIZE) return { data: all, error: null };
  }
}

/** Keep PostgREST URL filters bounded for large commission segments. */
async function fetchCommissionRowsByEntity(
  entityIds: readonly string[], stage: string, context: MapReadContext,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  buildQuery: (ids: string[]) => any,
): ReturnType<typeof fetchAllRows> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = [];
  for (let offset = 0; offset < entityIds.length; offset += 100) {
    const result = await fetchAllRows(() => buildQuery(entityIds.slice(offset, offset + 100)), `${stage}:${offset}`, context);
    if (result.error) return result;
    rows.push(...(result.data ?? []));
  }
  return { data: rows, error: null };
}

function isMissingMapInfrastructure(error: { code?: string; message?: string }): boolean {
  return error.code === '42P01'
    || error.code === 'PGRST205'
    || Boolean(error.message?.includes('map_projects') && error.message.includes('schema cache'));
}

function isMissingMapSegmentInfrastructure(error: { code?: string; message?: string }): boolean {
  return error.code === '42P01'
    || error.code === '42703'
    || error.code === '42883'
    || error.code === 'PGRST204'
    || error.code === 'PGRST205'
    || error.code === 'PGRST202'
    || Boolean(error.message?.includes('map_segments'))
    || Boolean(error.message?.includes('segment_id'));
}

function commissionMapError(
  code:
    | 'MAP_SEGMENT_CONFIGURATION_UNAVAILABLE'
    | 'MAP_SEGMENT_EMPTY'
    | 'MAP_SEGMENT_GEOMETRY_INCOMPLETE'
    | 'MAP_SEGMENT_INVENTORY_MISMATCH',
) {
  const error = new Error(code);
  error.name = 'CommercialMapCommissionScopeError';
  return error;
}

function isMissingReservationMaintenance(error: { code?: string; message?: string }): boolean {
  return error.code === '42883'
    || error.code === 'PGRST202'
    || Boolean(error.message?.includes('expire_commercial_reservations') && error.message.includes('schema cache'));
}

function isMissingReferenceSync(error: { code?: string; message?: string }): boolean {
  return error.code === '42883'
    || error.code === 'PGRST202'
    || Boolean(error.message?.includes('sync_commercial_map_reference_2026') && error.message.includes('schema cache'));
}

function isClearlyLegacy2024Seed(
  project: ProjectRow,
  entities: EntityRow[],
  hasAnyCommercialLots: boolean,
): boolean {
  if (hasAnyCommercialLots) return false;

  const revision = project.reference_revision?.trim();
  if (revision?.startsWith('2024')) return true;

  const projectDescription = `${project.name} ${project.description ?? ''}`.toLocaleLowerCase('pt-BR');
  if (projectDescription.includes('2024') && projectDescription.includes('fenasoja') && projectDescription.includes('referência')) {
    return true;
  }

  if (entities.length === 0) return false;
  return entities.every((entity) => {
    const metadata = entity.metadata ?? {};
    const sourceRevision = typeof metadata.sourceRevision === 'string' ? metadata.sourceRevision : '';
    const source = typeof metadata.source === 'string' ? metadata.source.toLocaleLowerCase('pt-BR') : '';
    return sourceRevision.startsWith('2024') || (source.includes('fenasoja') && source.includes('2024'));
  });
}

function mapProject(row: ProjectRow): MapProject {
  return {
    id: row.id,
    orgId: row.org_id,
    name: row.name,
    description: row.description,
    coordinateSystem: row.coordinate_system,
    referenceWidth: Number(row.reference_width),
    referenceHeight: Number(row.reference_height),
    referenceRevision: row.reference_revision ?? null,
    activeVersion: row.active_version,
    isPublished: row.is_published,
  };
}

function mapLayer(row: LayerRow): MapLayer {
  return {
    id: row.id,
    projectId: row.project_id,
    key: row.layer_key,
    name: row.name,
    description: row.description,
    color: row.color,
    opacity: Number(row.opacity),
    isVisible: row.is_visible,
    isLocked: row.is_locked,
    sortOrder: row.sort_order,
  };
}

function mapCalibration(row: CalibrationRow): MapCalibration {
  return {
    id: row.id,
    projectId: row.project_id,
    referenceImagePath: row.reference_image_path,
    opacity: Number(row.opacity),
    isLocked: row.is_locked,
    imageOffsetX: Number(row.image_offset_x),
    imageOffsetY: Number(row.image_offset_y),
    imageScaleX: Number(row.image_scale_x),
    imageScaleY: Number(row.image_scale_y),
    imageRotationDegrees: Number(row.image_rotation_degrees),
    pointA: row.point_a,
    pointB: row.point_b,
    knownDistanceMeters: row.known_distance_meters === null ? null : Number(row.known_distance_meters),
    mapUnitsPerMeter: row.map_units_per_meter === null ? null : Number(row.map_units_per_meter),
    status: row.status,
    version: row.version,
  };
}

function mapEntity(
  row: EntityRow,
  geometryRow: GeometryRow | undefined,
  forcedSegmentId?: CommercialMapSegmentId,
): MapEntity {
  const segment = getCommercialMapSegment(forcedSegmentId);
  return {
    id: row.id,
    projectId: row.project_id,
    layerId: row.layer_id,
    parentEntityId: row.parent_entity_id,
    segmentId: forcedSegmentId ?? null,
    segmentSource: forcedSegmentId ? 'database' : undefined,
    publicIdentifier: row.public_identifier,
    name: row.name,
    description: row.description,
    classification: row.classification,
    verificationStatus: row.verification_status,
    isSellable: row.is_sellable,
    isArchived: row.is_archived,
    geometry: {
      id: geometryRow?.id ?? null,
      type: 'Polygon',
      coordinates: geometryRow?.geometry.coordinates ?? [],
      elevation: Number(geometryRow?.elevation ?? 0),
      extrusionHeight: Number(geometryRow?.extrusion_height ?? 0),
      rotation: Number(geometryRow?.rotation ?? 0),
      geometryVersion: geometryRow?.version ?? 0,
      calibrationVersion: geometryRow?.calibration_version ?? null,
    },
    metadata: segment
      ? {
          ...(row.metadata ?? {}),
          segmentId: segment.id,
          segmentCode: segment.code,
          segmentName: segment.name,
        }
      : row.metadata ?? {},
  };
}

/** Situação + nome de exibição do comprador por lote, revalidado no servidor por map.view. */
export async function fetchLotBuyerSummary(projectId: string, signal?: AbortSignal): Promise<Map<string, LotBuyerSummaryRow>> {
  const request = db.rpc('commercial_map_lot_buyers', { _project_id: projectId });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  // Falha de leitura NÃO significa "sem comprador": o chamador mantém estado próprio.
  if (error) throw error;
  return new Map(((data ?? []) as LotBuyerSummaryRow[]).map((row) => [row.lot_id, row]));
}

function mapLot(row: LotRow, entity?: MapEntity): CommercialLot {
  const price = Array.isArray(row.lot_prices) ? row.lot_prices.find((candidate: PriceRow) => candidate.is_active) : row.lot_prices;
  const activeReservation = Array.isArray(row.lot_reservations)
    ? row.lot_reservations.find((candidate: ReservationRow) => candidate.status === 'ACTIVE')
    : null;
  const activeNegotiation = Array.isArray(row.lot_negotiations)
    ? row.lot_negotiations.find((candidate: NegotiationRow) => candidate.status === 'ACTIVE')
    : null;
  const sale = Array.isArray(row.lot_sales) ? row.lot_sales.find((candidate: SaleRow) => candidate.status === 'CONFIRMED') : null;
  const editableSale = sale ?? (Array.isArray(row.lot_sales) ? row.lot_sales.find((candidate: SaleRow) => candidate.status === 'OPEN') ?? null : null);
  const activeContract = Array.isArray(row.lot_contracts)
    ? row.lot_contracts.find((candidate: ContractRow) => candidate.is_active)
    : null;
  const packageAnchor = entity?.metadata.commercialPackageAnchorEntityId;
  const packageComponentName = entity?.metadata.commercialPackageComponentName;
  return {
    id: row.id,
    entityId: row.entity_id,
    publicIdentifier: row.public_identifier,
    block: row.block,
    lotNumber: row.lot_number,
    levelLabel: row.level_label,
    displayName: row.display_name,
    description: row.description,
    status: row.cession_id ? 'CEDED' : row.status,
    cession: row.cession,
    originalCessionPricing: row.cession_original_pricing,
    officialAreaSqm: row.official_area_sqm === null ? null : Number(row.official_area_sqm),
    calculatedAreaSqm: row.calculated_area_sqm === null ? null : Number(row.calculated_area_sqm),
    areaValidationStatus: row.area_validation_status,
    frontageMeters: row.frontage_meters === null ? null : Number(row.frontage_meters),
    depthMeters: row.depth_meters === null ? null : Number(row.depth_meters),
    pricingMode: price?.pricing_mode ?? 'NEGOTIABLE',
    commercialUnit: row.commercial_unit ?? 'SQUARE_METER',
    commercialPackageRole: row.commercial_package_role ?? null,
    commercialPackagePrincipalLotId: row.commercial_package_principal_lot_id ?? null,
    commercialPackageAnchorEntityId: typeof packageAnchor === 'string' ? packageAnchor : null,
    commercialPackageComponentName: typeof packageComponentName === 'string' ? packageComponentName : null,
    commercialPackageReconciliationPending: row.commercial_package_reconciliation_pending
      ?? (entity?.metadata.commercialPackageReconciliationPending === true),
    unitQuantity: row.unit_quantity ?? null,
    displayOrder: row.display_order ?? null,
    foodType: row.food_type ?? null,
    basePrice: price?.base_price === null || price?.base_price === undefined ? null : Number(price.base_price),
    pricePerSqm: price?.price_per_sqm === null || price?.price_per_sqm === undefined ? null : Number(price.price_per_sqm),
    askingPrice: price?.asking_price === null || price?.asking_price === undefined ? null : Number(price.asking_price),
    minimumPrice: price?.minimum_price === null || price?.minimum_price === undefined ? null : Number(price.minimum_price),
    sales: normalizeLotSales(row.id, row.lot_sales),
    officialPricing2028: normalizeOfficialLotPricing2028(row.id, row.entity_id,
      row.financial_entity && row.financial_entity.id === row.entity_id ? row.financial_entity.pricing : null),
    infrastructure: row.infrastructure ?? [],
    hasElectricity: row.has_electricity,
    hasWater: row.has_water,
    hasInternet: row.has_internet,
    isCorner: row.is_corner,
    isCovered: row.is_covered,
    accessibilityNotes: row.accessibility_notes,
    commercialNotes: row.commercial_notes,
    internalNotes: row.internal_notes,
    currentBuyer: (editableSale ? buyerDisplayName(editableSale.buyer_trade_name, editableSale.buyer_name) : null) ?? activeReservation?.company_name ?? activeNegotiation?.company_name ?? null,
    currentBuyerLegalName: editableSale?.buyer_name ?? null,
    currentBuyerTradeName: editableSale?.buyer_trade_name?.trim() || null,
    currentSaleId: editableSale?.id ?? null,
    currentSaleStatus: editableSale ? (editableSale.status as 'OPEN' | 'CONFIRMED') : null,
    reservationExpiresAt: activeReservation?.expires_at ?? null,
    saleDate: sale?.sale_date ?? null,
    salespersonName: sale?.salesperson_name ?? activeReservation?.responsible_name ?? null,
    activeContractNumber: activeContract?.contract_number ?? sale?.contract_number ?? null,
    archivedAt: row.archived_at,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function signedReferenceUrl(calibration: MapCalibration | null): Promise<MapCalibration | null> {
  if (!calibration?.referenceImagePath || calibration.referenceImagePath.startsWith('/')) return calibration;
  const { data, error } = await supabase.storage.from('map-references').createSignedUrl(calibration.referenceImagePath, 3600);
  if (error) return calibration;
  return { ...calibration, referenceImageUrl: data.signedUrl };
}

/** A view direction is a vector, not a positive-only distance. */
export function isValidCommissionCameraValues(values: readonly number[]): boolean {
  return values.length === 6
    && values.every(Number.isFinite)
    && values.slice(0, 3).some((value) => value !== 0)
    && values.slice(3).every((value) => value > 0);
}

async function fetchCommissionCommercialMap(
  project: MapProject,
  scope: Extract<CommercialMapQueryScope, { mode: 'commission' }>,
  context: MapReadContext,
): Promise<CommercialMapData> {
  const localSegment = getCommercialMapSegment(scope.segmentId as CommercialMapSegmentId);
  if (!localSegment) throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');

  const segmentResult = await mapRequest(db
    .from('map_segments')
    .select('id, project_id, slug, display_name, boundary_data, camera_config, is_active')
    .eq('project_id', project.id)
    .eq('slug', scope.segmentId)
    .eq('is_active', true)
    .maybeSingle(), context);

  if (segmentResult.error) {
    if (isMissingMapSegmentInfrastructure(segmentResult.error)) {
      throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
    }
    throw segmentResult.error;
  }

  const segment = segmentResult.data as SegmentRow | null;
  if (!segment || segment.slug !== localSegment.id) {
    throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
  }
  const baselineEntityCount = Number(segment.boundary_data.expectedEntityCount);
  const baselineLotCount = Number(segment.boundary_data.expectedLotCount);
  const persistedDirection = segment.camera_config.direction;
  const cameraValues = [
    ...(Array.isArray(persistedDirection) ? persistedDirection : []),
    segment.camera_config.padding,
    segment.camera_config.minDistanceRatio,
    segment.camera_config.maxDistanceRatio,
  ].map(Number);
  if (
    segment.boundary_data.resolution !== 'explicit-entity-union'
    || !Number.isInteger(baselineEntityCount)
    || !Number.isInteger(baselineLotCount)
    || baselineLotCount <= 0
    || baselineEntityCount < baselineLotCount
    || !Array.isArray(persistedDirection)
    || persistedDirection.length !== 3
    || cameraValues.length !== 6
    || !isValidCommissionCameraValues(cameraValues)
  ) {
    throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
  }

  const inventoryResult = await mapRequest(db.rpc('get_commission_map_segment_inventory', {
    p_segment_id: segment.id,
  }), context);
  if (inventoryResult.error) {
    if (isMissingMapSegmentInfrastructure(inventoryResult.error)) {
      throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
    }
    throw inventoryResult.error;
  }
  const inventoryRow = (Array.isArray(inventoryResult.data)
    ? inventoryResult.data[0]
    : inventoryResult.data) as {
      expected_entity_count?: number | string;
      expected_lot_count?: number | string;
      lineage_delta?: number | string;
    } | null;
  const expectedEntityCount = Number(inventoryRow?.expected_entity_count);
  const expectedLotCount = Number(inventoryRow?.expected_lot_count);
  const lineageDelta = Number(inventoryRow?.lineage_delta);
  if (
    !inventoryRow
    || !Number.isInteger(expectedEntityCount)
    || !Number.isInteger(expectedLotCount)
    || !Number.isInteger(lineageDelta)
    || expectedLotCount <= 0
    || expectedEntityCount < expectedLotCount
  ) {
    throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
  }

  const maintenanceResult = await mapRequest(db.rpc('expire_commission_segment_reservations', {
    p_segment_id: segment.id,
  }), context);
  if (maintenanceResult.error) {
    if (isMissingMapSegmentInfrastructure(maintenanceResult.error)) {
      throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
    }
    throw maintenanceResult.error;
  }

  const entitiesResult = await fetchAllRows(() => db
    .from('map_entities')
    .select('*')
    .eq('project_id', project.id)
    .eq('segment_id', segment.id)
    .eq('is_archived', false), 'commission-entities', context);

  if (entitiesResult.error) {
    if (isMissingMapSegmentInfrastructure(entitiesResult.error)) {
      throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
    }
    throw entitiesResult.error;
  }

  const entityRows = (entitiesResult.data ?? []) as EntityRow[];
  if (entityRows.length === 0) throw commissionMapError('MAP_SEGMENT_EMPTY');

  const entityIds = entityRows.map((entity) => entity.id);
  const [geometriesResult, lotsResult, parkContextResult] = await Promise.all([
    fetchCommissionRowsByEntity(entityIds, 'commission-geometries', context, (ids) => db.from('map_entity_geometries').select('*').eq('project_id', project.id).eq('is_current', true).in('entity_id', ids)),
    fetchCommissionRowsByEntity(entityIds, 'commission-lots', context, (ids) => db.from('commercial_lots').select(`
      *,cession:commercial_space_cessions!lot_cession_project_fk(id,beneficiary,purpose,marker),
      lot_prices(is_active, pricing_mode, base_price, price_per_sqm, asking_price, minimum_price),
      lot_reservations(status, company_name, expires_at, responsible_name),
      lot_negotiations(status, company_name, contact_name),
      lot_sales(id, lot_id, status, negotiated_value, pix_net_amount, buyer_name, buyer_trade_name, sale_date, salesperson_name, contract_number),
      lot_contracts!lot_contracts_lot_id_fkey(is_active, contract_number),
      ${OFFICIAL_PRICING_EMBED}
    `).limit(1, { referencedTable: 'financial_entity.pricing' }).eq('project_id', project.id).is('archived_at', null).in('entity_id', ids)),
    mapRequest(db.rpc('commission_map_park_context', { p_segment_id: segment.id }), context),
  ]);

  const firstError = [geometriesResult, lotsResult, parkContextResult]
    .find((result) => result.error)?.error;
  if (firstError) throw firstError;

  const geometryByEntity = new Map<string, GeometryRow>(
    (geometriesResult.data ?? []).map((row: GeometryRow) => [row.entity_id, row]),
  );
  const entities = entityRows
    .filter((row) => geometryByEntity.has(row.id) || row.classification === 'FOOD_POINT'
      || row.metadata?.commercialPackageRole === 'PRINCIPAL')
    .map((row) => mapEntity(row, geometryByEntity.get(row.id), localSegment.id));

  if (entities.length !== entityRows.length) {
    throw commissionMapError('MAP_SEGMENT_GEOMETRY_INCOMPLETE');
  }
  const lotRows = (lotsResult.data ?? []) as LotRow[];
  if (!isCommissionInventoryConsistent({
    expectedEntityCount,
    expectedLotCount,
    entityIds,
    lotEntityIds: lotRows.map((lot) => lot.entity_id),
  })) {
    throw commissionMapError('MAP_SEGMENT_INVENTORY_MISMATCH');
  }

  const parkContext = (parkContextResult?.data ?? null) as { layers?: LayerRow[]; entities?: MapEntity[] } | null;
  const contextLayers = (parkContext?.layers ?? []).map(mapLayer);
  const parkContextEntities = (parkContext?.entities ?? []).map((entity) => ({
    ...entity,
    segmentId: null,
    metadata: entity.metadata ?? {},
  })) as MapEntity[];
  if (localSegment.id === 'gastronomia') {
    const anchors = new Set(entities.flatMap((entity) => {
      if (entity.classification === 'FOOD_POINT') return [entity.parentEntityId];
      const packageAnchor = entity.metadata.commercialPackageAnchorEntityId;
      return typeof packageAnchor === 'string' ? [packageAnchor] : [];
    }));
    const existing = new Set(entities.map((entity) => entity.id));
    entities.push(...parkContextEntities.filter((entity) => anchors.has(entity.id) && !existing.has(entity.id)));
    if ([...anchors].some((id) => !id || !entities.some((entity) => entity.id === id && entity.geometry.coordinates.length))) {
      throw commissionMapError('MAP_SEGMENT_GEOMETRY_INCOMPLETE');
    }
  }
  const entitiesById = new Map(entities.map((entity) => [entity.id, entity]));
  return {
    parkContextEntities,
    source: 'database',
    sourceMessage: project.isPublished
      ? null
      : 'O segmento está vinculado a uma versão cartográfica ainda não publicada.',
    project,
    // A calibration may reference the complete park plan. Commission scopes
    // deliberately omit it so the API response cannot reveal off-segment geometry.
    calibration: null,
    layers: contextLayers,
    entities,
    lots: lotRows.map((row) => mapLot(row, entitiesById.get(row.entity_id))),
    scope: {
      mode: 'commission',
      commissionId: scope.commissionId,
      segmentId: localSegment.id,
      boundaryData: segment.boundary_data,
      cameraConfig: segment.camera_config,
    },
  };
}

// Building every reference pavilion cell is only necessary for an actual
// reference fallback or an explicit administrative import.
async function loadReferenceData(signal?: AbortSignal) {
  const { OFFICIAL_REFERENCE_DATA } = await import('../data/officialReference2026');
  throwIfMapRequestAborted(signal);
  return OFFICIAL_REFERENCE_DATA;
}

export async function fetchCommercialMap(
  orgId: string,
  scope: CommercialMapQueryScope = { mode: 'full' },
  options: CommercialMapFetchOptions = {},
): Promise<CommercialMapData> {
  const context: MapReadContext = { signal: options.signal, recordStage: options.recordStage ?? captureCommercialMapStageRecorder() };
  throwIfMapRequestAborted(context.signal);
  // Both promises are observed immediately; business rows still wait for expiry.
  const [maintenance, { data: projectRow, error: projectError }] = await Promise.all([
    scope.mode === 'full'
      ? boundedMaintenance(orgId, context)
      : Promise.resolve({ error: null }),
    measureCommercialMapOperation<{ data: ProjectRow | null; error: { code?: string; message?: string } | null }>(context.recordStage, 'project', () => mapRequest(db
    .from('map_projects')
    .select('*')
    .eq('org_id', orgId)
    .eq('is_archived', false)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle(), context)),
  ]);
  if (maintenance.error && !isMissingReservationMaintenance(maintenance.error)) throw maintenance.error;

  if (projectError) {
    if (isMissingMapInfrastructure(projectError)) {
      if (scope.mode === 'commission') {
        throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
      }
      return {
        ...await loadReferenceData(context.signal),
        sourceMessage: 'A infraestrutura cartográfica aguarda a aplicação da migration. A referência oficial 2026 permanece disponível em modo seguro de leitura.',
      };
    }
    throw projectError;
  }

  if (!projectRow) {
    if (scope.mode === 'commission') {
      throw commissionMapError('MAP_SEGMENT_CONFIGURATION_UNAVAILABLE');
    }
    return loadReferenceData(context.signal);
  }
  const project = mapProject(projectRow);

  if (scope.mode === 'commission') {
    return fetchCommissionCommercialMap(project, scope, context);
  }

  const revisionBefore = await boundedRevision(project.id, context);
  const calibrationPromise = measureCommercialMapOperation(context.recordStage, 'calibration', async () => {
    const result = await mapRequest(db.from('map_calibrations').select('*').eq('project_id', project.id).order('version', { ascending: false }).limit(1).maybeSingle(), context);
    const mapped = result.data ? mapCalibration(result.data) : null;
    return { ...result, calibration: result.error || options.includeReferenceImage === false
      ? mapped : await measureCommercialMapOperation(context.recordStage, 'reference-signing', () => awaitCommercialMapRequest(signedReferenceUrl(mapped), context.signal)) };
  });
  const [
    layersResult,
    entitiesResult,
    geometriesResult,
    calibrationResult,
    lotsResult,
    pricingResult,
    lotPresenceResult,
    segmentsResult,
    revisionResult,
  ] = await Promise.all([
    mapRequest(db.from('map_layers').select('*').eq('project_id', project.id).order('sort_order'), context),
    fetchAllRows(() => db.from('map_entities').select('*').eq('project_id', project.id).eq('is_archived', false), 'entities', context),
    fetchAllRows(() => db.from('map_entity_geometries').select('*').eq('project_id', project.id).eq('is_current', true), 'geometries', context),
    calibrationPromise,
    fetchAllRows(() => db.from('commercial_lots').select(COMMERCIAL_LOT_BASE_SELECT).eq('project_id', project.id).is('archived_at', null), 'lots', context),
    fetchAllRows(() => db.from('commercial_lot_pricing_2028').select(PRICING_2028_COLUMNS).eq('project_id', project.id), 'pricing-2028', context, 'lot_id'),
    mapRequest(db.from('commercial_lots').select('id').eq('project_id', project.id).limit(1), context),
    mapRequest(db.from('map_segments').select('id, slug').eq('project_id', project.id).eq('is_active', true), context),
    Promise.resolve(revisionBefore),
  ]);

  const segmentLookupError = segmentsResult.error
    && !isMissingMapSegmentInfrastructure(segmentsResult.error)
    ? segmentsResult.error
    : null;
  const firstError = [
    layersResult,
    entitiesResult,
    geometriesResult,
    calibrationResult,
    lotsResult,
    pricingResult,
    lotPresenceResult,
  ]
    .find((result) => result.error)?.error;
  if (firstError || segmentLookupError) throw firstError ?? segmentLookupError;
  const revisionAfter = await boundedRevision(project.id, context);
  assertCommercialSnapshotRevision(revisionResult.data, revisionAfter.data);
  const transformationStartedAt = performance.now();
  throwIfMapRequestAborted(context.signal);
  context.recordStage('inventory-transformation:start');
  const segmentSlugById = new Map<string, CommercialMapSegmentId>(
    ((segmentsResult.data ?? []) as SegmentLookupRow[])
      .map((segment) => [segment.id, segment.slug] as const)
      .filter((entry): entry is readonly [string, CommercialMapSegmentId] => (
        Boolean(getCommercialMapSegment(entry[1] as CommercialMapSegmentId))
      )),
  );
  const geometryByEntity = new Map<string, GeometryRow>((geometriesResult.data ?? []).map((row: GeometryRow) => [row.entity_id, row]));
  const entities = (entitiesResult.data ?? [])
    .filter((row: EntityRow) => geometryByEntity.has(row.id) || row.classification === 'FOOD_POINT'
      || row.metadata?.commercialPackageRole === 'PRINCIPAL')
    .map((row: EntityRow) => mapEntity(
      row,
      geometryByEntity.get(row.id),
      row.segment_id ? segmentSlugById.get(row.segment_id) : undefined,
    ));
  const entityRows = (entitiesResult.data ?? []) as EntityRow[];
  const entitiesById = new Map<string, MapEntity>((entities as MapEntity[]).map((entity) => [entity.id, entity]));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pricingByEntity = new Map<string, any>(((pricingResult.data ?? []) as any[]).map((row) => [row.entity_id, row]));
  const lotRows = ((lotsResult.data ?? []) as LotRow[]).map((row) => ({
    ...row,
    financial_entity: { id: row.entity_id, pricing: (() => {
      const pricing = pricingByEntity.get(row.entity_id);
      if (pricing && (pricing.lot_id !== row.id
        || (pricing.public_identifier !== undefined && pricing.public_identifier !== row.public_identifier)
        || (pricing.official_area_sqm !== undefined && Number(pricing.official_area_sqm) !== Number(row.official_area_sqm)))) {
        throw Object.assign(new Error('Cadastro e preço pertencem a revisões diferentes.'), { status: 503 });
      }
      return pricing ? [pricing] : [];
    })() },
  }) as LotRow);

  if (isClearlyLegacy2024Seed(projectRow as ProjectRow, entityRows, (lotPresenceResult.data ?? []).length > 0)) {
    return {
      ...await loadReferenceData(context.signal),
      sourceMessage: 'A base persistida ainda contém somente a referência oficial 2024 e não possui lotes comerciais. A referência 2026 está sendo exibida em modo seguro de leitura; a atualização persistida exige uma ação explícita de um administrador e nenhum dado foi alterado automaticamente.',
    };
  }

  const result = reconcileExporuralReference({
    source: 'database',
    sourceMessage: project.isPublished ? null : 'Projeto cartográfico em rascunho. Alterações ainda não estão publicadas para toda a equipe.',
    project,
    calibration: calibrationResult.calibration,
    layers: (layersResult.data ?? []).map(mapLayer),
    entities,
    lots: lotRows.map((row) => mapLot(row, entitiesById.get(row.entity_id))),
  });
  if (result.source === 'database') {
    (result as CommercialMapData).revision = typeof revisionResult.data === 'string' && !revisionResult.error ? revisionResult.data : null;
  }
  throwIfMapRequestAborted(context.signal);
  context.recordStage('inventory-transformation:end', { duration: performance.now() - transformationStartedAt });
  return result;
}

export async function bootstrapOfficialReference(orgId: string): Promise<string> {
  const { OFFICIAL_REFERENCE_DATA: source, OFFICIAL_REFERENCE_REVISION } = await import('../data/officialReference2026');
  const entityIdentifierById = new Map(source.entities.map((entity) => [entity.id, entity.publicIdentifier]));
  const { data, error } = await db.rpc('sync_commercial_map_reference_2026', {
    p_org_id: orgId,
    p_project: {
      ...source.project,
      referenceRevision: OFFICIAL_REFERENCE_REVISION,
    },
    p_layers: source.layers.map((layer) => ({
      key: layer.key,
      name: layer.name,
      description: layer.description,
      color: layer.color,
      opacity: layer.opacity,
      isVisible: layer.isVisible,
      isLocked: layer.isLocked,
      sortOrder: layer.sortOrder,
    })),
    p_entities: source.entities.map((entity) => ({
      publicIdentifier: entity.publicIdentifier,
      name: entity.name,
      description: entity.description,
      classification: entity.classification,
      layerKey: entity.layerId.replace('reference:', ''),
      parentPublicIdentifier: typeof entity.metadata.parentPublicIdentifier === 'string'
        ? entity.metadata.parentPublicIdentifier
        : null,
      verificationStatus: entity.verificationStatus,
      isSellable: entity.isSellable,
      geometry: entity.geometry,
      metadata: {
        ...entity.metadata,
        seedManaged: true,
        sourceRevision: entity.metadata.sourceRevision,
      },
    })),
    p_lots: source.lots.map((lot) => ({
      publicIdentifier: lot.publicIdentifier,
      entityPublicIdentifier: entityIdentifierById.get(lot.entityId) ?? lot.publicIdentifier,
      block: lot.block,
      lotNumber: lot.lotNumber,
      levelLabel: lot.levelLabel,
      displayName: lot.displayName,
      description: lot.description,
      infrastructure: lot.infrastructure,
      hasElectricity: lot.hasElectricity,
      hasWater: lot.hasWater,
      hasInternet: lot.hasInternet,
      isCorner: lot.isCorner,
      isCovered: lot.isCovered,
      accessibilityNotes: lot.accessibilityNotes,
      officialAreaSqm: lot.officialAreaSqm,
      calculatedAreaSqm: lot.calculatedAreaSqm,
      areaValidationStatus: lot.areaValidationStatus,
    })),
    p_calibration: source.calibration ? {
      referenceImagePath: source.calibration.referenceImagePath,
      opacity: source.calibration.opacity,
      isLocked: source.calibration.isLocked,
      imageOffsetX: source.calibration.imageOffsetX,
      imageOffsetY: source.calibration.imageOffsetY,
      imageScaleX: source.calibration.imageScaleX,
      imageScaleY: source.calibration.imageScaleY,
      imageRotationDegrees: source.calibration.imageRotationDegrees,
      pointA: source.calibration.pointA,
      pointB: source.calibration.pointB,
      knownDistanceMeters: source.calibration.knownDistanceMeters,
      mapUnitsPerMeter: source.calibration.mapUnitsPerMeter,
    } : {},
  });
  if (error) {
    if (isMissingReferenceSync(error)) {
      const migrationError = new Error('A sincronização segura do mapa 2026 ainda não está disponível no banco. Aplique a migration 20260711010000_upgrade_commercial_map_2026 antes de tentar novamente.');
      (migrationError as Error & { cause?: unknown }).cause = error;
      throw migrationError;
    }
    throw error;
  }
  return String(data);
}

export async function applyExporuralReference(orgId: string) {
  const { OFFICIAL_REFERENCE_DATA: source, OFFICIAL_REFERENCE_REVISION } = await import('../data/officialReference2026');
  const entities = source.entities.filter((entity) => entity.metadata.areaCode === 'EXPORURAL');
  const entityIdentifiers = new Set(entities.map((entity) => entity.publicIdentifier));
  const lots = source.lots.filter((lot) => entityIdentifiers.has(lot.publicIdentifier));
  const { data, error } = await db.rpc('apply_exporural_reference_2026', {
    p_org_id: orgId,
    p_source_revision: OFFICIAL_REFERENCE_REVISION,
    p_entities: entities.map((entity) => ({
      publicIdentifier: entity.publicIdentifier,
      name: entity.name,
      description: entity.description,
      classification: entity.classification,
      layerKey: entity.layerId.replace('reference:', ''),
      parentPublicIdentifier: typeof entity.metadata.parentPublicIdentifier === 'string'
        ? entity.metadata.parentPublicIdentifier
        : null,
      verificationStatus: entity.verificationStatus,
      isSellable: entity.isSellable,
      geometry: entity.geometry,
      metadata: {
        ...entity.metadata,
        seedManaged: true,
        sourceRevision: OFFICIAL_REFERENCE_REVISION,
      },
    })),
    p_lots: lots.map((lot) => ({
      publicIdentifier: lot.publicIdentifier,
      block: lot.block,
      lotNumber: lot.lotNumber,
      levelLabel: lot.levelLabel,
      displayName: lot.displayName,
      description: lot.description,
      officialAreaSqm: lot.officialAreaSqm,
      calculatedAreaSqm: lot.calculatedAreaSqm,
      areaValidationStatus: lot.areaValidationStatus,
      infrastructure: lot.infrastructure,
      hasElectricity: lot.hasElectricity,
      hasWater: lot.hasWater,
      hasInternet: lot.hasInternet,
      isCorner: lot.isCorner,
      isCovered: lot.isCovered,
      accessibilityNotes: lot.accessibilityNotes,
    })),
  });
  if (error) throw error;
  return data as {
    projectId: string;
    snapshotId: string;
    referenceRevision: string;
    geometryRevision: string;
    geometriesVersioned: number;
    lotsValidated: number;
  };
}

export async function saveGeometryRevision(params: {
  geometryId: string;
  geometry: PolygonGeometry;
  expectedVersion: number;
  reason: string;
}) {
  const { data, error } = await db.rpc('save_map_geometry', {
    p_geometry_id: params.geometryId,
    p_geometry: { type: 'Polygon', coordinates: params.geometry.coordinates },
    p_elevation: params.geometry.elevation,
    p_extrusion_height: params.geometry.extrusionHeight,
    p_rotation: params.geometry.rotation,
    p_expected_version: params.expectedVersion,
    p_change_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function createCommercialLot(params: {
  projectId: string;
  layerId: string;
  parentEntityId: string | null;
  publicIdentifier: string;
  displayName: string;
  description?: string;
  classification: 'SELLABLE_LOT' | 'INTERNAL_STAND';
  geometry: PolygonGeometry;
  block?: string;
  lotNumber?: string;
  levelLabel?: string;
  officialAreaSqm?: number | null;
  areaValidationStatus: 'UNVALIDATED' | 'VALIDATED';
  frontageMeters?: number | null;
  depthMeters?: number | null;
  pricingMode: CommercialLot['pricingMode'];
  fixedTotal?: number | null;
  pricePerSqm?: number | null;
  askingPrice?: number | null;
  minimumPrice?: number | null;
  reason: string;
}) {
  const { data, error } = await db.rpc('create_commercial_lot', {
    p_project_id: params.projectId,
    p_layer_id: params.layerId,
    p_parent_entity_id: params.parentEntityId,
    p_public_identifier: params.publicIdentifier,
    p_display_name: params.displayName,
    p_description: params.description || null,
    p_classification: params.classification,
    p_geometry: { type: 'Polygon', coordinates: params.geometry.coordinates },
    p_elevation: params.geometry.elevation,
    p_extrusion_height: params.geometry.extrusionHeight,
    p_block: params.block || null,
    p_lot_number: params.lotNumber || null,
    p_level_label: params.levelLabel || null,
    p_official_area_sqm: params.officialAreaSqm ?? null,
    p_area_validation_status: params.areaValidationStatus,
    p_frontage_meters: params.frontageMeters ?? null,
    p_depth_meters: params.depthMeters ?? null,
    p_pricing_mode: params.pricingMode,
    p_fixed_total: params.fixedTotal ?? null,
    p_price_per_sqm: params.pricePerSqm ?? null,
    p_asking_price: params.askingPrice ?? null,
    p_minimum_price: params.minimumPrice ?? null,
    p_calibration_version: params.geometry.calibrationVersion,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function splitCommercialLot(params: {
  sourceLotId: string;
  firstIdentifier: string;
  firstName: string;
  firstGeometry: PolygonGeometry;
  secondIdentifier: string;
  secondName: string;
  secondGeometry: PolygonGeometry;
  reason: string;
}): Promise<{ lotIds: string[]; entityIds: string[] }> {
  const { data, error } = await db.rpc('split_commercial_lot', {
    p_source_lot_id: params.sourceLotId,
    p_first_identifier: params.firstIdentifier,
    p_first_name: params.firstName,
    p_first_geometry: { type: 'Polygon', coordinates: params.firstGeometry.coordinates },
    p_second_identifier: params.secondIdentifier,
    p_second_name: params.secondName,
    p_second_geometry: { type: 'Polygon', coordinates: params.secondGeometry.coordinates },
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function mergeCommercialLots(params: {
  sourceLotIds: [string, string];
  publicIdentifier: string;
  displayName: string;
  geometry: PolygonGeometry;
  reason: string;
}): Promise<{ lotId: string; entityId: string }> {
  const { data, error } = await db.rpc('merge_commercial_lots', {
    p_source_lot_ids: params.sourceLotIds,
    p_public_identifier: params.publicIdentifier,
    p_display_name: params.displayName,
    p_geometry: { type: 'Polygon', coordinates: params.geometry.coordinates },
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function updateCommercialLot(params: {
  lotId: string;
  expectedUpdatedAt: string;
  patch: {
    publicIdentifier: string;
    displayName: string;
    description: string;
    block: string;
    lotNumber: string;
    levelLabel: string;
    officialAreaSqm: number | null;
    areaValidationStatus: 'UNVALIDATED' | 'VALIDATED';
    frontageMeters: number | null;
    depthMeters: number | null;
    pricingMode: CommercialLot['pricingMode'];
    fixedTotal: number | null;
    pricePerSqm: number | null;
    minimumPrice: number | null;
    infrastructure: string[];
    hasElectricity: boolean;
    hasWater: boolean;
    hasInternet: boolean;
    isCorner: boolean;
    isCovered: boolean;
    accessibilityNotes: string;
    commercialNotes: string;
    internalNotes: string;
  };
  reason: string;
}) {
  const { data, error } = await db.rpc('update_commercial_lot', {
    p_lot_id: params.lotId,
    p_expected_updated_at: params.expectedUpdatedAt,
    p_patch: params.patch,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function setCommercialLotAvailability(params: {
  lotId: string;
  status: Extract<CommercialLot['status'], 'AVAILABLE' | 'BLOCKED' | 'UNAVAILABLE'>;
  reason: string;
}) {
  const { data, error } = await db.rpc('set_commercial_lot_availability', {
    p_lot_id: params.lotId,
    p_status: params.status,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function setMapLayerLock(params: { layerId: string; isLocked: boolean; reason: string }) {
  const { data, error } = await db.rpc('set_map_layer_lock', {
    p_layer_id: params.layerId,
    p_is_locked: params.isLocked,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function setMapEntityVerification(params: { entityId: string; status: 'NEEDS_REVIEW' | 'VERIFIED'; reason: string }) {
  const { data, error } = await db.rpc('set_map_entity_verification', {
    p_entity_id: params.entityId,
    p_status: params.status,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function publishCommercialMap(params: { projectId: string; reason: string }) {
  const { data, error } = await db.rpc('publish_commercial_map', {
    p_project_id: params.projectId,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function saveMapCalibration(params: {
  projectId: string;
  referenceImagePath: string | null;
  opacity: number;
  isLocked: boolean;
  imageOffsetX: number;
  imageOffsetY: number;
  imageScaleX: number;
  imageScaleY: number;
  imageRotationDegrees: number;
  pointA: [number, number] | null;
  pointB: [number, number] | null;
  knownDistanceMeters: number | null;
  mapUnitsPerMeter: number | null;
  status: 'UNVALIDATED' | 'VALIDATED' | 'INVALIDATED';
  reason: string;
}) {
  const { data, error } = await db.rpc('save_map_calibration', {
    p_project_id: params.projectId,
    p_reference_image_path: params.referenceImagePath,
    p_opacity: params.opacity,
    p_is_locked: params.isLocked,
    p_image_offset_x: params.imageOffsetX,
    p_image_offset_y: params.imageOffsetY,
    p_image_scale_x: params.imageScaleX,
    p_image_scale_y: params.imageScaleY,
    p_image_rotation_degrees: params.imageRotationDegrees,
    p_point_a: params.pointA,
    p_point_b: params.pointB,
    p_known_distance_meters: params.knownDistanceMeters,
    p_map_units_per_meter: params.mapUnitsPerMeter,
    p_status: params.status,
    p_reason: params.reason,
  });
  if (error) throw error;
  return data;
}

export async function uploadMapReference(params: { orgId: string; projectId: string; file: File }) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(params.file.type)) throw new Error('Envie uma imagem JPEG, PNG ou WebP.');
  if (params.file.size > 25 * 1024 * 1024) throw new Error('A imagem de referência deve ter no máximo 25 MB.');
  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(params.file);
    const tooLarge = bitmap.width > 4096 || bitmap.height > 4096;
    bitmap.close();
    if (tooLarge) throw new Error('A referência de trabalho deve ter no máximo 4096 × 4096 px. Preserve o original fora do renderer.');
  }
  const extension = params.file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const objectPath = `${params.orgId}/${params.projectId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from('map-references').upload(objectPath, params.file, {
    cacheControl: '3600',
    contentType: params.file.type,
    upsert: false,
  });
  if (error) throw error;
  return objectPath;
}

export async function reserveLot(params: {
  lotId: string;
  companyName: string;
  documentNumber?: string;
  contactName: string;
  phone?: string;
  email?: string;
  expiresAt: string;
  notes?: string;
}) {
  const { data, error } = await db.rpc('reserve_commercial_lot', {
    p_lot_id: params.lotId,
    p_company_name: params.companyName,
    p_document_number: params.documentNumber || null,
    p_contact_name: params.contactName,
    p_phone: params.phone || null,
    p_email: params.email || null,
    p_expires_at: params.expiresAt,
    p_notes: params.notes || null,
  });
  if (error) throw error;
  return data;
}

export async function startLotNegotiation(params: {
  lotId: string;
  companyName: string;
  documentNumber?: string;
  contactName?: string;
  proposedValue?: number | null;
  notes?: string;
}) {
  const { data, error } = await db.rpc('start_commercial_negotiation', {
    p_lot_id: params.lotId,
    p_company_name: params.companyName,
    p_document_number: params.documentNumber || null,
    p_contact_name: params.contactName || null,
    p_proposed_value: params.proposedValue ?? null,
    p_notes: params.notes || null,
  });
  if (error) throw error;
  return data;
}

export async function registerLotSale(params: {
  lotId: string;
  buyerName: string;
  buyerTradeName?: string | null;
  documentNumber?: string;
  negotiatedValue: number;
  saleDate: string;
  salespersonName: string;
  contractNumber?: string;
  paymentStatus?: string;
  notes?: string;
}) {
  const { data, error } = await db.rpc('register_commercial_sale', {
    p_lot_id: params.lotId,
    p_buyer_name: params.buyerName,
    p_document_number: params.documentNumber || null,
    p_negotiated_value: params.negotiatedValue,
    p_sale_date: params.saleDate,
    p_salesperson_name: params.salespersonName,
    p_contract_number: params.contractNumber || null,
    p_payment_status: params.paymentStatus || 'PENDING',
    p_notes: params.notes || null,
    p_buyer_trade_name: params.buyerTradeName?.trim() || null,
  });
  if (error) throw error;
  return data;
}

export interface LotContractHistoryDocument extends SaleContract {
  saleId: string | null;
  orderId: string | null;
  isCurrent: boolean;
  coverageCount?: number;
}

export interface LotContractHistory {
  saleId: string | null;
  orderId: string | null;
  canUpload: boolean;
  documentsAccessible: boolean;
  canViewHistory: boolean;
  contracts: LotContractHistoryDocument[];
  history: MapActivity[];
}

export async function fetchLotContractHistory(lotId: string, signal?: AbortSignal): Promise<LotContractHistory> {
  const query = db.rpc('get_lot_contract_history', { p_lot_id: lotId });
  const { data, error } = await (signal ? query.abortSignal(signal) : query);
  if (error) throw error;
  if (!data) throw new Error('Não foi possível consultar os documentos e o histórico.');
  return data;
}

export async function uploadLotContract(params: {
  orgId: string;
  lotId: string;
  file: File;
  contractNumber?: string;
  expectedSaleId?: string;
  document?: LotContractHistoryDocument;
  onProgress?: (phase: 'upload' | 'register') => void;
}) {
  const validationError = validateContractFile(params.file);
  if (validationError) throw new Error(validationError);
  const sharedDocument = params.document?.scope === 'ORDER_ITEMS' ? params.document : null;
  if (sharedDocument && (!sharedDocument.orderId || !params.expectedSaleId)) {
    throw new Error('Não foi possível identificar a venda deste documento.');
  }
  const folder = sharedDocument ? `orders/${sharedDocument.orderId}` : params.lotId;
  return registerPrivateContractUpload({
    dir: `${params.orgId}/${folder}`,
    file: params.file,
    operation: sharedDocument ? 'replace_lot_order_contract' : 'register_lot_contract_version',
    onProgress: params.onProgress,
    args: {
      p_lot_id: params.lotId,
      p_contract_number: params.contractNumber?.trim() || null,
      ...(params.expectedSaleId ? { p_expected_sale_id: params.expectedSaleId } : {}),
      ...(params.document ? { p_contract_id: params.document.contractId, p_expected_version: params.document.activeVersion } : {}),
    },
  });
}

export async function updateLotContractMetadata(params: {
  lotId: string;
  expectedSaleId: string;
  document: LotContractHistoryDocument;
  contractNumber: string;
}) {
  const { error } = await db.rpc('update_commercial_contract_metadata', {
    p_contract_id: params.document.contractId,
    p_contract_number: params.contractNumber.trim() || null,
    p_expected_version: params.document.activeVersion,
    p_lot_id: params.lotId,
    p_expected_sale_id: params.expectedSaleId,
  });
  if (error) throw error;
}

export async function getContractSignedUrl(storagePath: string, download?: string) {
  const { data, error } = await supabase.storage.from('map-contracts').createSignedUrl(storagePath, 300,
    download ? { download } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

export async function fetchLotContractVersions(lotId: string): Promise<LotContractVersion[]> {
  const { data, error } = await db
    .from('lot_contracts')
    .select('contract_number, lot_contract_versions(*)')
    .eq('lot_id', lotId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw error;
  const versions = data?.lot_contract_versions ?? [];
  return Promise.all(versions.map(async (version: {
    id: string; version: number; storage_path: string; original_name: string; mime_type: string;
    file_size: number; uploaded_at: string; superseded_at: string | null;
  }) => ({
    id: version.id,
    contractNumber: data.contract_number,
    version: version.version,
    originalName: version.original_name,
    mimeType: version.mime_type,
    fileSize: Number(version.file_size),
    uploadedAt: version.uploaded_at,
    supersededAt: version.superseded_at,
    signedUrl: await getContractSignedUrl(version.storage_path),
  })));
}

export async function fetchLotActivity(lotId: string): Promise<MapActivity[]> {
  const { data, error } = await db.from('map_activity_logs').select('*').eq('lot_id', lotId).order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  return (data ?? []).map((row: ActivityRow) => ({
    id: row.id,
    entityId: row.entity_id,
    lotId: row.lot_id,
    action: row.action,
    reason: row.reason,
    actorUserId: row.actor_user_id,
    beforeState: row.before_state,
    afterState: row.after_state,
    createdAt: row.created_at,
  }));
}

export async function fetchLotSaleHistory(lotId: string): Promise<LotSaleHistory | null> {
  const { data: sale, error: saleError } = await db
    .from('lot_sales')
    .select('id,sale_date,salesperson_name,contract_number,status,created_at')
    .eq('lot_id', lotId)
    .eq('status', 'CONFIRMED')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (saleError) throw saleError;
  if (!sale) return null;

  const { data: item, error: itemError } = await db
    .from('lot_sale_order_items')
    .select('order_id,sale_id,public_identifier,official_area_snapshot,item_total')
    .eq('sale_id', sale.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (itemError) throw itemError;
  if (!item) return null;

  const [{ data: order, error: orderError }, { data: installments, error: installmentsError }] = await Promise.all([
    db.from('lot_sale_orders').select('id,buyer_name,buyer_trade_name,stage,payment_type,payment_method,created_at,spaces_subtotal,fees_total,fee_admin,fee_ppci,fee_cleaning_license,negotiated_total,pix_discount_rate,pix_discount_amount').eq('id', item.order_id).maybeSingle(),
    db.from('lot_sale_installments').select('installment_number,due_date,amount,payment_status').eq('order_id', item.order_id).order('installment_number'),
  ]);
  if (orderError) throw orderError;
  if (installmentsError) throw installmentsError;
  if (!order) return null;
  return {
    orderId: order.id,
    publicIdentifierSnapshot: item.public_identifier,
    buyerName: buyerDisplayName(order.buyer_trade_name, order.buyer_name) ?? order.buyer_name,
    buyerLegalName: order.buyer_name,
    buyerTradeName: order.buyer_trade_name?.trim() || null,
    stage: order.stage,
    paymentType: order.payment_type,
    paymentMethod: order.payment_method,
    officialArea: Number(item.official_area_snapshot),
    itemTotal: Number(item.item_total),
    spacesSubtotal: Number(order.spaces_subtotal ?? order.negotiated_total ?? 0),
    feesTotal: Number(order.fees_total ?? 0),
    fees: { admin: Number(order.fee_admin ?? 0), ppci: Number(order.fee_ppci ?? 0), cleaning: Number(order.fee_cleaning_license ?? 0) },
    orderTotal: Number(order.negotiated_total ?? 0),
    ...(Number(order.pix_discount_rate) === 10 ? {
      pixDiscount: { gross: Number(order.spaces_subtotal) + Number(order.fees_total), amount: Number(order.pix_discount_amount) },
    } : {}),
    createdAt: order.created_at,
    saleDate: sale?.sale_date ?? null,
    salespersonName: sale?.salesperson_name ?? null,
    contractNumber: sale?.contract_number ?? null,
    installments: (installments ?? []).map((row: { installment_number: number; due_date: string; amount: number | string; payment_status: string }) => ({
      number: row.installment_number,
      dueDate: row.due_date,
      amount: Number(row.amount),
      status: row.payment_status,
    })),
  };
}
