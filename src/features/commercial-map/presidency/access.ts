import { isAccessRejection, isTemporaryAccessFailure } from '@/features/portal-auth/accessFailure';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentOrg } from '@/hooks/useCurrentOrg';

const scopeSchema = z.object({
  project_id: z.string(), commission_id: z.string(),
  slug: z.enum(['exporural', 'industria-comercio-servicos', 'espaco-automovel', 'gastronomia']),
});
export const polygon = z.object({
  type: z.literal('Polygon'), coordinates: z.array(z.array(z.tuple([z.number(), z.number()]).transform(([x, y]): [number, number] => [x, y]))),
}).nullable();
const detailFields = z.object({
  id: z.string(), number: z.string().nullable(), label: z.string(), area: z.number().nullable(),
  status: z.enum(['AVAILABLE', 'RESERVED', 'IN_NEGOTIATION', 'SALE_OPEN', 'SOLD', 'BLOCKED', 'CEDED', 'UNAVAILABLE']),
});
const contextSchema = z.object({
  id: z.string(), label: z.string(), identifier: z.string(), kind: z.enum(['block', 'pavilion', 'structure']), geometry: polygon,
  footprint_sqm: z.number().positive().nullable().optional(),
});
const lotSchema = detailFields.extend({
  entity_id: z.string(), identifier: z.string(), block: z.string().nullable(), group_id: z.string().nullable(),
  marker: z.tuple([z.number(), z.number()]).nullable().optional(),
  unit: z.enum(['SQUARE_METER', 'FOOD_POINT', 'FIXED_PACKAGE']), module_key: z.string().nullable(), geometry: polygon,
});
const detailSchema = detailFields.extend({ renewal: z.number().nullable(), second: z.number().nullable() });
const inventorySchema = z.object({ revision: z.string(), contexts: z.array(contextSchema), lots: z.array(lotSchema) });
const unchangedSchema = z.object({ revision: z.string(), contexts: z.null(), lots: z.null() });
export type PresidentScope = z.infer<typeof scopeSchema>;
export type ScopedContext = z.infer<typeof contextSchema>;
export type ScopedLot = z.infer<typeof lotSchema>;
export type ScopedInventory = z.infer<typeof inventorySchema>;
export type ScopedDetail = z.infer<typeof detailSchema>;
export const presidentPath = (slug: string, surface: 'consulta' | 'dashboard') =>
  `/comissoes/${slug}/mapa-comercial/${surface}`;

interface ScopeArgs { p_org_id: string; p_project_id: string; p_slug: string }
interface Calls {
  president_map_scopes: [Pick<ScopeArgs, 'p_org_id'>, PresidentScope[]];
  president_map_inventory: [ScopeArgs & { p_known_revision: string | null }, ScopedInventory | { revision: string; lots: null; contexts: null }];
  president_map_detail: [ScopeArgs & { p_lot_id: string }, ScopedDetail];
}
const responseSchemas: { [K in keyof Calls]: z.ZodType<Calls[K][1], z.ZodTypeDef, unknown> } = {
  president_map_scopes: z.array(scopeSchema),
  president_map_inventory: z.union([unchangedSchema, inventorySchema]),
  president_map_detail: detailSchema,
};
export async function presidentRpc<K extends keyof Calls>(name: K, args: Calls[K][0], signal?: AbortSignal): Promise<Calls[K][1]> {
  const request = supabase.rpc(name, args);
  const { data, error, status } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw Object.assign(error, { status });
  return responseSchemas[name].parse(data);
}
export function usePresidentScopes() {
  const { user } = useAuth();
  const { orgId } = useCurrentOrg();
  const query = useQuery({
    queryKey: ['president-scopes', user?.id, orgId],
    enabled: Boolean(user && orgId),
    queryFn: async ({ signal }) => {
      try { return await presidentRpc('president_map_scopes', { p_org_id: orgId! }, signal); }
      catch (error) {
        if (isAccessRejection(error)) return [];
        throw error;
      }
    },
    gcTime: 60_000, staleTime: 0, retry: false, refetchInterval: 60_000,
    meta: { persist: false },
  });
  return { ...query, data: query.isError && !isTemporaryAccessFailure(query.error) ? undefined : query.data, userId: user?.id, orgId };
}

/** Compatibility links retain the selected lot and dashboard filters on the native map. */
export function standardPresidentMap(slug: string, surface: 'consulta' | 'dashboard', search = '') {
  const params = new URLSearchParams(search);
  params.set('presidencia', slug);
  if (surface === 'dashboard') params.set('painel', 'dashboard');
  else {
    params.delete('painel');
    const selected = params.get('ficha') ?? params.get('localizar') ?? params.get('espaco');
    if (selected) params.set('lote', selected);
    params.delete('ficha');
    params.delete('localizar');
  }
  return '/mapa-comercial?' + params.toString();
}
