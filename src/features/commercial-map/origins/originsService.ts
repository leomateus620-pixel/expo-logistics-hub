import { supabase } from '@/integrations/supabase/client';
import type {
  ExhibitorOriginsSummaryPayload,
  MunicipalityDetailPayload,
  OriginRoadRoutesPayload,
  ResolvedOriginsProject,
} from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IBGE_RE = /^[0-9]{7}$/;

export type OriginsAccessErrorKind =
  | 'auth_required'
  | 'permission_denied'
  | 'not_found'
  | 'unavailable';

export function classifyOriginsError(error: unknown): {
  kind: OriginsAccessErrorKind;
  message: string;
} {
  const err = error as { code?: string; status?: number; message?: string } | null;
  const raw = err?.message ?? (error instanceof Error ? error.message : '');

  if (raw.includes('AUTH_REQUIRED') || err?.status === 401 || err?.code === 'PGRST301') {
    return {
      kind: 'auth_required',
      message: 'É necessário iniciar sessão para consultar a origem dos expositores.',
    };
  }
  if (
    raw.includes('MAP_PERMISSION_DENIED') ||
    raw.includes('row-level security') ||
    err?.status === 403 ||
    err?.code === '42501'
  ) {
    return {
      kind: 'permission_denied',
      message: 'Seu perfil não possui autorização comercial para acessar a origem dos expositores.',
    };
  }
  if (raw.includes('PROJECT_NOT_FOUND') || raw.includes('MUNICIPALITY_NOT_FOUND')) {
    return {
      kind: 'not_found',
      message: 'O projeto ou município solicitado não foi encontrado neste recorte.',
    };
  }
  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return {
      kind: 'unavailable',
      message: 'Falha de conexão ao consultar a origem dos expositores. Tente novamente.',
    };
  }
  return {
    kind: 'unavailable',
    message: 'Consulta de origem dos expositores temporariamente indisponível.',
  };
}

export function isOriginsPermissionOrAuthError(error: unknown): boolean {
  const { kind } = classifyOriginsError(error);
  return kind === 'auth_required' || kind === 'permission_denied';
}

export async function resolveCommercialOriginsProject(
  orgId?: string | null,
): Promise<ResolvedOriginsProject> {
  if (orgId && !UUID_RE.test(orgId)) {
    throw new Error('INVALID_ORG_ID');
  }
  const { data, error } = await db.rpc('resolve_commercial_origins_project', {
    p_org_id: orgId ?? null,
  });
  if (error) throw error;
  if (!data?.projectId) {
    throw new Error('PROJECT_NOT_FOUND');
  }
  return data as ResolvedOriginsProject;
}

export async function fetchExhibitorOriginsSummary(
  projectId: string,
): Promise<ExhibitorOriginsSummaryPayload> {
  if (!UUID_RE.test(projectId)) {
    throw new Error('PROJECT_NOT_FOUND');
  }
  const { data, error } = await db.rpc('get_commercial_exhibitor_origins_summary', {
    p_project_id: projectId,
  });
  if (error) throw error;
  if (!data || !Array.isArray(data.municipalities)) {
    throw new Error('INVALID_ORIGINS_SUMMARY');
  }
  return data as ExhibitorOriginsSummaryPayload;
}

export const ORIGINS_DETAIL_PAGE_SIZE = 20;

export async function fetchMunicipalityExhibitorDetail(params: {
  projectId: string;
  ibgeCode: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<MunicipalityDetailPayload> {
  if (!UUID_RE.test(params.projectId)) {
    throw new Error('PROJECT_NOT_FOUND');
  }
  if (!IBGE_RE.test(params.ibgeCode)) {
    throw new Error('INVALID_IBGE_CODE');
  }
  const limit = Math.max(1, Math.min(params.limit ?? ORIGINS_DETAIL_PAGE_SIZE, 50));
  const offset = Math.max(0, (params.page ?? 0) * limit);
  const search = params.search?.trim() || null;

  const { data, error } = await db.rpc('get_commercial_exhibitor_origins_municipality_detail', {
    p_project_id: params.projectId,
    p_ibge_code: params.ibgeCode,
    p_search: search,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  if (!data || !Array.isArray(data.rows)) {
    throw new Error('INVALID_ORIGINS_DETAIL');
  }
  return data as MunicipalityDetailPayload;
}

export async function fetchExhibitorOriginRoadRoutes(
  projectId: string,
): Promise<OriginRoadRoutesPayload> {
  if (!UUID_RE.test(projectId)) {
    throw new Error('PROJECT_NOT_FOUND');
  }
  const { data, error } = await db.rpc('get_commercial_exhibitor_origins_road_routes', {
    p_project_id: projectId,
  });
  if (error) throw error;
  if (!data || !Array.isArray(data.routes)) {
    throw new Error('INVALID_ROAD_ROUTES');
  }
  return data as OriginRoadRoutesPayload;
}
