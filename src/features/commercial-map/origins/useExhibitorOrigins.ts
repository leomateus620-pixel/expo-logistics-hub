import { useQuery } from '@tanstack/react-query';
import {
  fetchExhibitorOriginRoadRoutes,
  fetchExhibitorOriginsSummary,
  fetchMunicipalityExhibitorDetail,
  isOriginsPermissionOrAuthError,
  ORIGINS_DETAIL_PAGE_SIZE,
  resolveCommercialOriginsProject,
} from './originsService';

/**
 * Every query in this module explicitly sets `meta: { persist: false }` so no CNPJ
 * or commercial origin payload is ever serialized to browser storage.
 */

export function useResolvedOriginsProject(orgId: string | null | undefined, requestedProjectId?: string | null) {
  return useQuery({
    queryKey: ['commercial-origins', 'project', orgId ?? null, requestedProjectId ?? null] as const,
    queryFn: async () => {
      if (requestedProjectId) {
        return {
          projectId: requestedProjectId,
          orgId: orgId ?? '',
          projectName: 'Fenasoja 2028',
          capabilities: {
            canViewSummary: true,
            canViewDetails: true,
            canOpenSaleLinks: true,
          },
        };
      }
      return resolveCommercialOriginsProject(orgId);
    },
    enabled: Boolean(requestedProjectId || orgId !== undefined),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    meta: { persist: false },
    retry: (count, error) => !isOriginsPermissionOrAuthError(error) && count < 1,
  });
}

export function useExhibitorOriginsSummary(projectId: string | null | undefined) {
  return useQuery({
    queryKey: ['commercial-origins', 'summary', projectId ?? null] as const,
    queryFn: () => fetchExhibitorOriginsSummary(projectId!),
    enabled: Boolean(projectId),
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    meta: { persist: false },
    retry: (count, error) => !isOriginsPermissionOrAuthError(error) && count < 2,
  });
}

export function useMunicipalityExhibitorDetail(params: {
  projectId: string | null | undefined;
  ibgeCode: string | null;
  search: string;
  page: number;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: [
      'commercial-origins',
      'municipality-detail',
      params.projectId ?? null,
      params.ibgeCode ?? null,
      params.search.trim().toLowerCase(),
      params.page,
    ] as const,
    queryFn: () =>
      fetchMunicipalityExhibitorDetail({
        projectId: params.projectId!,
        ibgeCode: params.ibgeCode!,
        search: params.search,
        page: params.page,
        limit: ORIGINS_DETAIL_PAGE_SIZE,
      }),
    enabled: Boolean(params.enabled && params.projectId && params.ibgeCode),
    staleTime: 30_000,
    gcTime: 3 * 60_000,
    placeholderData: (previous) =>
      previous?.municipality.ibgeCode === params.ibgeCode ? previous : undefined,
    meta: { persist: false },
    retry: (count, error) => !isOriginsPermissionOrAuthError(error) && count < 1,
  });
}

export function useExhibitorOriginRoadRoutes(
  projectId: string | null | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['commercial-origins', 'road-routes', projectId ?? null] as const,
    queryFn: () => fetchExhibitorOriginRoadRoutes(projectId!),
    enabled: Boolean(enabled && projectId),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    meta: { persist: false },
    retry: (count, error) => !isOriginsPermissionOrAuthError(error) && count < 1,
  });
}
