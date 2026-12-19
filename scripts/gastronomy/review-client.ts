import octoberLots from '@/features/commercial-map/data/exporural2028October/lots.json';
import { OFFICIAL_REFERENCE_DATA } from '@/features/commercial-map/data/officialReference2026';

const project = '0538d132-34dd-4347-a33c-526edac7339c';
const org = '00000000-0000-4000-a000-000000000001';
const restricted = new URLSearchParams(location.search).get('perfil') === 'sem-contratos';
const user = { id: `00000000-0000-4000-a000-00000000001${restricted ? '4' : '0'}`, email: 'qa@fenasoja.invalid' };
// Browser coordination in AuthProvider needs a session identifier even for
// this local-only mock. The test server still chooses the role independently.
const session = { user, access_token: ['fixture', btoa(JSON.stringify({ session_id: 'review-' + user.id })), 'local'].join('.') };
const ok = (data: unknown) => ({ data, error: null });
const reference = OFFICIAL_REFERENCE_DATA;
const officialById = new Map(reference.entities.map((entity) => [entity.id, entity]));
const officialCodes = new Set(reference.entities.map((entity) => entity.publicIdentifier));
const referenceLayerIds = new Map(reference.layers.map((layer) => [layer.key, layer.id]));
const qaIdentity = { 'x-gastronomy-qa-user': restricted ? 'sem-contratos' : 'vendas' };
let pendingInventory: Promise<any> | null = null;

function inventory() {
  if (!pendingInventory) {
    pendingInventory = fetch('/__gastronomy/inventory', { headers: qaIdentity }).then((result) => result.json()).then((result) => {
      if (result.error) throw new Error(result.error.message);
      return result.data;
    }).finally(() => { pendingInventory = null; });
  }
  return pendingInventory;
}

async function tableRows(table: string): Promise<Record<string, any>[]> {
  if (table === 'org_members') return [{ org_id: org, role: restricted ? 'operador' : 'admin', organizations: { id: org, nome: 'Fenasoja QA' } }];
  if (table === 'user_roles') return [{ role: restricted ? 'operador' : 'admin' }];
  if (table === 'user_capabilities') return (restricted
    ? ['restricted_scope', 'map.view', 'map.manage_sales']
    : ['map.view', 'map.manage_sales', 'map.manage_contracts']).map((capability) => ({ capability }));
  if (table === 'map_projects') return [{
    id: project, org_id: org, name: 'Parque Fenasoja', description: null, coordinate_system: 'LOCAL_NORMALIZED',
    reference_width: reference.project.referenceWidth, reference_height: reference.project.referenceHeight,
    active_version: 1, reference_revision: reference.project.referenceRevision, is_archived: false, is_published: true,
  }];
  if (table === 'map_calibrations') return [];
  if (table === 'map_layers') return reference.layers.map((l) => ({
    id: l.id, project_id: project, layer_key: l.key, name: l.name, description: l.description,
    color: l.color, opacity: l.opacity, is_visible: l.isVisible, is_locked: l.isLocked, sort_order: l.sortOrder,
  }));
  const snapshot = await inventory();
  const liveByCode = new Map<string, any>(snapshot.entities.map((entity: any) => [entity.public_identifier, entity]));
  const foodPoints = snapshot.entities.filter((row: any) => row.classification === 'FOOD_POINT');
  const foodAnchorIds = new Set(foodPoints.map((row: any) => row.parent_entity_id));
  const currentGeometryById = new Map<string, any>(snapshot.geometries.map((row: any) => [row.entity_id, row]));
  // Fixture geometry for the existing park stays in the reference. New food
  // anchors are rendered from their real, persisted geometry in the test DB.
  const persistedAnchors = snapshot.entities.filter((row: any) => foodAnchorIds.has(row.id)
    && !officialCodes.has(row.public_identifier) && currentGeometryById.has(row.id));
  const toEntityId = (id: string | null) => id ? liveByCode.get(officialById.get(id)?.publicIdentifier ?? '')?.id ?? id : null;
  const cessionIds = new Set(snapshot.lots.filter((l: any) => l.cession_id || (snapshot.cessions?.length && l.block === 'S')).map((l: any) => l.entity_id));
  const cadastralRows = reference.entities.map((entity) => {
    const persisted = liveByCode.get(entity.publicIdentifier);
    return {
      id: persisted?.id ?? entity.id, project_id: project, layer_id: entity.layerId,
      parent_entity_id: toEntityId(entity.parentEntityId), segment_id: persisted?.segment_id ?? null,
      public_identifier: entity.publicIdentifier, name: entity.name, description: entity.description,
      classification: entity.classification, verification_status: entity.verificationStatus, is_sellable: persisted?.is_sellable ?? entity.isSellable, is_archived: false,
      metadata: { ...entity.metadata, ...persisted?.metadata },
    };
  });
  if (table === 'map_entities') {
    const structures = [...cadastralRows, ...persistedAnchors.map((row: any) => ({
      ...row, layer_id: referenceLayerIds.get(row.layer_key),
    }))];
    const byId = new Map(structures.map((entity) => [entity.id, entity]));
    return [...structures, ...snapshot.entities.filter((row: any) => cessionIds.has(row.id) && !officialCodes.has(row.public_identifier)).map((row: any) => ({ ...row, layer_id: referenceLayerIds.get(row.layer_key) })), ...foodPoints
      .map((row: any) => ({ ...row, layer_id: byId.get(row.parent_entity_id)?.layer_id }))];
  }
  // The disposable DB contains the 2028 cessions but only a subset of the
  // surrounding lots. Project the same October revision on the remaining
  // reference polygons. In particular, the 2026 R59 overlaps the new R72.
  const surroundingLots = snapshot.cessions?.length
    ? new Map(octoberLots.filter(lot => lot.kind === 'lot').map(lot => [lot.code, lot.geometry]))
    : null;
  const reviewGeometry = (entity: typeof reference.entities[number]) => {
    const id = toEntityId(entity.id);
    if (cessionIds.has(id) && currentGeometryById.has(id)) return currentGeometryById.get(id).geometry;
    return surroundingLots?.get(entity.publicIdentifier) ?? entity.geometry;
  };
  if (table === 'map_entity_geometries') return [...reference.entities.map((entity) => ({
    id: entity.geometry.id ?? entity.id, project_id: project, entity_id: toEntityId(entity.id), geometry: reviewGeometry(entity),
    elevation: entity.geometry.elevation, extrusion_height: entity.geometry.extrusionHeight, rotation: entity.geometry.rotation,
    version: 1, is_current: true, calibration_version: entity.geometry.calibrationVersion,
  })), ...snapshot.entities.filter((row: any) => cessionIds.has(row.id) && !officialCodes.has(row.public_identifier)).map((row: any) => currentGeometryById.get(row.id)), ...persistedAnchors.map((row: any) => currentGeometryById.get(row.id))];
  if (table === 'commercial_lots') return snapshot.lots.map((row: any) => ({ ...row, cession: snapshot.cessions?.find((op: any) => op.id === row.cession_id) }));
  if (table === 'map_segments') return snapshot.segments;
  if (table === 'commercial_lot_pricing_2028') return snapshot.pricing;
  if (table === 'commercial_sale_eligibility') return snapshot.eligibility;
  if (table === 'commercial_exhibitors') return snapshot.exhibitors;
  if (table === 'lot_sales') return snapshot.lots.flatMap((lot: any) => lot.lot_sales ?? []);
  if (table === 'lot_contracts') return snapshot.contracts;
  if (table === 'lot_sale_installments') return snapshot.installments;
  if (table === 'map_activity_logs') return snapshot.activity;
  if (table === 'lot_sale_orders') return snapshot.orders;
  if (table === 'lot_sale_order_items') return snapshot.items.map((item: any) => ({
    ...item, lot_sale_orders: snapshot.orders.find((order: any) => order.id === item.order_id),
  }));
  return [];
}

function query(table: string) {
  const filters: ((row: Record<string, any>) => boolean)[] = [];
  let limit = Infinity, from = 0, one = false;
  const sorters: ((a: Record<string, any>, b: Record<string, any>) => number)[] = [];
  const lookup = (row: Record<string, any>, key: string) => key.split('.').reduce((value, field) => value?.[field], row);
  const builder = {
    select: () => builder,
    eq: (key: string, value: unknown) => {
      filters.push((row) => lookup(row,key) === undefined || lookup(row,key) === value);
      return builder;
    },
    in: (key: string, values: unknown[]) => { filters.push((row) => values.includes(lookup(row,key))); return builder; },
    is: (key: string, value: unknown) => { filters.push((row) => (lookup(row,key) ?? null) === value); return builder; },
    neq: (key: string, value: unknown) => { filters.push((row) => lookup(row,key) !== value); return builder; },
    order: (key: string) => { sorters.push((a,b) => String(a[key]).localeCompare(String(b[key]))); return builder; },
    limit: (n: number) => { limit = n; return builder; },
    range: (a: number, b: number) => { from = a; limit = b-a+1; return builder; },
    maybeSingle: () => { one = true; return builder; },
    single: () => { one = true; return builder; },
    abortSignal: () => builder,
    ilike: () => builder,
    or: () => builder,
    then: async (resolve: (data: unknown) => void) => {
      try {
        const rows = (await tableRows(table)).filter((row) => filters.every((f) => f(row)));
        sorters.forEach((sort) => rows.sort(sort));
        const selected = rows.slice(from, from + limit);
        resolve(ok(one ? selected[0] ?? null : selected));
      } catch (error) { resolve({ data: null, error }); }
    },
  };
  return builder;
}
function rpc(name: string, args: unknown) {
  const request = (signal?: AbortSignal) => name === 'fenasoja_session_status'
    ? Promise.resolve(ok({ remaining_ms: 3_600_000 }))
    : fetch('/__gastronomy/rpc', {
    method: 'POST', headers: { ...qaIdentity, 'content-type': 'application/json' }, body: JSON.stringify({ name, args }), signal,
  }).then((response) => response.json());
  return { abortSignal: request, then: (resolve: any, reject: any) => request().then(resolve, reject) };
}

function storage(bucket: string) {
  const send = (operation: string, headers: Record<string, string>, body: BodyInit) => bucket === 'map-contracts'
    ? fetch(`/__gastronomy/storage/${operation}`, { method: 'POST', headers: { ...qaIdentity, ...headers }, body }).then(response => response.json())
    : Promise.resolve(ok(null));
  const byName = (operation: string, name: string, download?: string) => send(operation, { 'content-type': 'application/json' }, JSON.stringify({ name, download }));
  return {
    upload: (name: string, file: File) => send('upload', { 'content-type': file.type, 'x-gastronomy-qa-path': name }, file),
    remove: async (names: string[]) => {
      const results = await Promise.all(names.map(name => byName('remove', name)));
      return results.find(result => result.error) ?? ok(null);
    },
    createSignedUrl: (name: string, _ttl: number, options?: { download?: string }) => byName('sign', name, options?.download),
  };
}
export const supabase = {
  auth: {
    onAuthStateChange(callback: (event: string, value: typeof session) => void) {
      queueMicrotask(() => callback('INITIAL_SESSION', session));
      return { data: { subscription: { unsubscribe() {} } } };
    },
    getSession: async () => ok({ session }),
    refreshSession: async () => ok({ session }),
    getUser: async () => ok({ user }),
  },
  from: query,
  rpc,
  functions: { invoke: async () => ok({}) },
  storage: { from: storage },
};

// saleLogo imports both clients. Public previews in this local review fixture
// never use its synthetic seller session, private storage or management RPCs.
export const publicSupabase = { functions: { invoke: async () => ok({ logos: {} }) } };
